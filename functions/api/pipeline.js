// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Asset ingestion pipeline — single SVG upload generates a full asset scaffold.
 *
 * POST /api/pipeline
 * Auth: AccountKey or account-scoped Bearer token (control-plane operation)
 *
 * Accepts JSON body with mode, name, svg (base64), and optional generation flags.
 * Creates logos, icons, and directory scaffolding via the GitHub Git Database API.
 */

import { authenticateAccount, errorResponse, fetchWithTimeout, log, cdnOrigin } from './_shared.js';
import { authenticateWithScope } from './tokens.js';
import { accountOwnsStoragePath } from './storage/_auth.js';
import { svgActiveContent } from './storage/_content-policy.js';


const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'AccountKey, Authorization, Content-Type',
  'Content-Type': 'application/json',
};

const NAME_RE = /^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$/;

function ghHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'CloudCDN-Pipeline',
  };
}

// ── SVG sanitizer ──
//
// Defending against the regex-sanitizer bypass classes CodeQL warns
// about (`js/incomplete-multi-character-sanitization`, `js/bad-tag-filter`)
// means we don't write `.replace(/<script.../)` at all. Instead we walk
// the input string with indexOf + slice, drop boundaries we recognize as
// unsafe, and keep everything else verbatim. Three independent passes,
// each one a focused string-walk:
//
//   1. stripDisallowedTags  — removes <script>, <iframe>, <foreignObject>,
//      <object>, <embed>, <link> and their matching closers, tolerating
//      whitespace inside the closing tag (per HTML spec) and nested-tag
//      bypass payloads like `<scr<script>ipt>`.
//   2. stripEventHandlers   — removes `on*` attributes from every tag,
//      whatever whitespace/quoting they use.
//   3. stripUnsafeUriValues — neutralizes javascript: / data:text/html
//      URI values inside href / xlink:href / src / action / formaction
//      attributes, replacing the value with an empty string.
//
// The full sanitizer iterates the three passes until the input is stable
// (cap at 8 iterations to bound pathological deeply-nested payloads).
// Tests live in scripts/tests/pipeline.test.js.

const DISALLOWED_TAGS = new Set([
  'script', 'iframe', 'foreignobject', 'object', 'embed', 'link',
]);

const URI_ATTRS = new Set(['href', 'xlink:href', 'src', 'action', 'formaction']);

// data: URIs we DO allow inside SVG attribute values. Restricted to
// binary raster image types — these can't be reparsed by the browser
// as HTML/SVG/script, so they're inert. Everything else (data:text/*,
// data:application/*, data:image/svg+xml, etc.) gets stripped.
const SAFE_DATA_PREFIXES = [
  'data:image/png',
  'data:image/jpeg',
  'data:image/jpg',
  'data:image/webp',
  'data:image/gif',
  'data:image/avif',
];

/**
 * Decide whether a URI attribute value is unsafe to keep. The check
 * covers every executable scheme CodeQL flags in
 * `js/incomplete-url-scheme-check` (javascript:, vbscript:) plus the
 * data: family, with a narrow allowlist of inert image subtypes.
 */
function isUnsafeUriValue(value) {
  const v = String(value || '').trim().toLowerCase();
  if (v.startsWith('javascript:')) return true;
  if (v.startsWith('vbscript:')) return true;
  if (v.startsWith('data:')) {
    for (const safe of SAFE_DATA_PREFIXES) {
      if (v.startsWith(safe)) return false;
    }
    return true; // any other data: (text/html, image/svg+xml, application/*, etc.)
  }
  return false;
}

/**
 * Find the next `<` that opens a tag whose lowercased name is in `names`.
 * Returns `{ start, nameEnd, name }` or `null`.
 */
function findTagOpening(s, names, from = 0) {
  let i = from;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt === -1) return null;
    // Skip "</tag" closers in this walk — handled by findTagClose.
    if (s[lt + 1] === '/') { i = lt + 1; continue; }
    let j = lt + 1;
    while (j < s.length && /[a-zA-Z0-9]/.test(s[j])) j++;
    const name = s.slice(lt + 1, j).toLowerCase();
    if (name && names.has(name)) return { start: lt, nameEnd: j, name };
    i = lt + 1;
  }
}

/**
 * Find a closing tag `</NAME...>` starting at or after `from`. Tolerates
 * arbitrary whitespace and attribute-like cruft between the name and `>`,
 * which HTML5 permits in closing tags.
 */
function findTagClose(s, name, from) {
  let i = from;
  const lowerName = name.toLowerCase();
  while (i < s.length) {
    const lt = s.indexOf('</', i);
    if (lt === -1) return null;
    let j = lt + 2;
    while (j < s.length && /[a-zA-Z0-9]/.test(s[j])) j++;
    const found = s.slice(lt + 2, j).toLowerCase();
    if (found === lowerName) {
      const gt = s.indexOf('>', j);
      if (gt === -1) return null;
      return { start: lt, end: gt + 1 };
    }
    i = lt + 1;
  }
}

/**
 * Find the `>` that ends a tag opened at `from`. Returns the index
 * just past the `>` (or s.length if unterminated).
 */
function findTagEnd(s, from) {
  let i = from;
  let quote = null;
  while (i < s.length) {
    const c = s[i];
    if (quote) {
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '>') {
      return i + 1;
    }
    i++;
  }
  return s.length;
}

function stripDisallowedTags(s) {
  let out = '';
  let i = 0;
  while (i < s.length) {
    const hit = findTagOpening(s, DISALLOWED_TAGS, i);
    if (!hit) { out += s.slice(i); break; }
    out += s.slice(i, hit.start);
    const openEnd = findTagEnd(s, hit.nameEnd);
    // Self-closing? Look for `/>` at the open-tag's end.
    const selfClose = openEnd >= 2 && s[openEnd - 2] === '/';
    if (selfClose) { i = openEnd; continue; }
    // Find matching closer; if none, drop to EOF (defensive — an
    // unbalanced <script> with no closer is itself an attack signal).
    const closer = findTagClose(s, hit.name, openEnd);
    if (!closer) { i = s.length; continue; }
    i = closer.end;
  }
  // Sweep orphan closers (`</script ...>` with no opener left over).
  return stripOrphanClosers(out);
}

function stripOrphanClosers(s) {
  let out = '';
  let i = 0;
  while (i < s.length) {
    const lt = s.indexOf('</', i);
    if (lt === -1) { out += s.slice(i); break; }
    let j = lt + 2;
    while (j < s.length && /[a-zA-Z0-9]/.test(s[j])) j++;
    const name = s.slice(lt + 2, j).toLowerCase();
    if (DISALLOWED_TAGS.has(name)) {
      out += s.slice(i, lt);
      const gt = s.indexOf('>', j);
      if (gt === -1) break;
      i = gt + 1;
    } else {
      out += s.slice(i, lt + 1);
      i = lt + 1;
    }
  }
  return out;
}

/**
 * Strip every attribute whose name starts with `on` (case-insensitive)
 * from each tag's attribute list.
 */
function stripEventHandlers(s) {
  let out = '';
  let i = 0;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt === -1) { out += s.slice(i); break; }
    out += s.slice(i, lt);
    // Find tag name end
    const tagStart = lt + (s[lt + 1] === '/' ? 2 : 1);
    let j = tagStart;
    while (j < s.length && /[a-zA-Z0-9:-]/.test(s[j])) j++;
    out += s.slice(lt, j);
    // Walk attributes inside the tag
    while (j < s.length && s[j] !== '>') {
      if (/\s/.test(s[j])) { out += s[j]; j++; continue; }
      // Read attribute name
      const nameStart = j;
      while (j < s.length && /[a-zA-Z0-9:_-]/.test(s[j])) j++;
      // Guarantee forward progress on chars that aren't whitespace,
      // attr-name, or `>` (stray `!`, `=` with no preceding name, etc.).
      // Without this guard, the outer while loop would spin forever.
      if (j === nameStart) { out += s[j]; j++; continue; }
      const attrName = s.slice(nameStart, j).toLowerCase();
      // Optional whitespace + '=' + quoted/unquoted value
      let valEnd = j;
      let k = j;
      while (k < s.length && /\s/.test(s[k])) k++;
      if (s[k] === '=') {
        k++;
        while (k < s.length && /\s/.test(s[k])) k++;
        if (s[k] === '"' || s[k] === "'") {
          const q = s[k]; k++;
          while (k < s.length && s[k] !== q) k++;
          if (k < s.length) k++; // consume closer
        } else {
          while (k < s.length && !/[\s>]/.test(s[k])) k++;
        }
        valEnd = k;
      }
      // Drop if this is an event handler attribute. We treat any 2+ char
      // attribute starting with "on" as an event handler, matching the
      // browser's own dispatch table (onclick, onmouseover, etc.).
      if (attrName.length >= 2 && attrName.charAt(0) === 'o' && attrName.charAt(1) === 'n') {
        // Trim a single leading whitespace we already appended for spacing,
        // since the attribute is being removed entirely.
        if (out.length > 0 && /\s/.test(out[out.length - 1])) out = out.slice(0, -1);
        j = valEnd;
      } else {
        out += s.slice(nameStart, valEnd);
        j = valEnd;
      }
    }
    if (j < s.length) { out += s[j]; j++; }
    i = j;
  }
  return out;
}

// Sticky scanners for stripUnsafeUriValues. Each is used with an explicit
// lastIndex, so the shared state never leaks between calls.
const TAG_OPEN = /<\/?[a-zA-Z0-9:-]*/y;
const ATTR_HEAD = /([a-zA-Z0-9:_-]+)(\s*)(=\s*)?/y;
const ATTR_VALUE = /"([^"]*)"?|'([^']*)'?|([^\s>]*?)(?=\/>|[\s>]|$)/y;

function stickyExec(re, s, at) {
  re.lastIndex = at;
  const match = re.exec(s);
  return { match, end: re.lastIndex };
}

/**
 * Rewrite one attribute (or one whitespace character) at `start`.
 * Quoted and unquoted values get the same URI check. Returns
 * { text, next }.
 */
function rewriteAttr(s, start) {
  const head = stickyExec(ATTR_HEAD, s, start);
  // Forward-progress guard — same rationale as in stripEventHandlers.
  if (!head.match) return { text: s[start], next: start + 1 };
  if (!head.match[3]) return { text: head.match[0], next: head.end };
  const val = stickyExec(ATTR_VALUE, s, head.end);
  const value = val.match[1] ?? val.match[2] ?? val.match[3];
  const name = head.match[1];
  // Normalize a cleared value to double-quoted "" — the canonical
  // empty-attribute form, whatever quoting the payload used.
  const unsafe = URI_ATTRS.has(name.toLowerCase()) && isUnsafeUriValue(value);
  return { text: unsafe ? `${name}=""` : s.slice(start, val.end), next: val.end };
}

/** Rewrite the attributes of a tag from `at` up to (not including) `>`. */
function rewriteTagAttrs(s, at) {
  let text = '';
  let j = at;
  while (j < s.length && s[j] !== '>') {
    const attr = rewriteAttr(s, j);
    text += attr.text;
    j = attr.next;
  }
  return { text, next: j };
}

/**
 * Replace javascript: and data:text/html URI values inside any URI-bearing
 * attribute with an empty string, whether the value is quoted or not.
 * Operates per-tag so we don't false-match values in arbitrary text
 * content.
 */
function stripUnsafeUriValues(s) {
  let out = '';
  let i = 0;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt === -1) return out + s.slice(i);
    const tag = stickyExec(TAG_OPEN, s, lt);
    const attrs = rewriteTagAttrs(s, tag.end);
    const close = Math.min(attrs.next + 1, s.length);
    out += s.slice(i, tag.end) + attrs.text + s.slice(attrs.next, close);
    i = close;
  }
  return out;
}

/**
 * Sanitize SVG content. Iterates the three string-walking passes until
 * the output stabilizes (cap at 8 iterations to bound pathological
 * deeply-nested payloads). Exported for testing.
 */
export function sanitizeSvg(svgContent) {
  let svg = String(svgContent || '');
  let prev;
  for (let i = 0; i < 8; i++) {
    prev = svg;
    svg = stripDisallowedTags(svg);
    svg = stripEventHandlers(svg);
    svg = stripUnsafeUriValues(svg);
    if (svg === prev) break;
  }
  return svg;
}

export async function onRequestPost(context) {
  const { request, env } = context;

  // Auth: AccountKey OR a scoped Bearer token with "pipeline:write"
  const principal = await authenticateWithScope(request, env, 'pipeline:write', () => authenticateAccount(request, env));
  if (!principal) {
    return errorResponse(401, 'Unauthorized', 'AccountKey header or a scoped Bearer token with "pipeline:write" is required for pipeline operations. This is a control-plane endpoint that creates infrastructure assets.');
  }

  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) {
    return errorResponse(501, 'NotConfigured', 'Pipeline requires GITHUB_TOKEN and GITHUB_REPO environment variables. Configure these in your Cloudflare Pages project settings.');
  }

  // Parse body
  let body;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, 'InvalidBody', 'Request body must be valid JSON with fields: mode, name, svg. Optional: generateFavicon, generateIcons, generateBanners.');
  }

  const { mode, name, svg, generateFavicon = true, generateIcons = true, generateBanners = true } = body;

  // Validate mode
  if (!mode || (mode !== 'client' && mode !== 'stock')) {
    return errorResponse(400, 'InvalidMode', 'The "mode" field must be either "client" or "stock". Client mode scaffolds a full zone directory; stock mode uploads to the shared image library.');
  }

  // Validate name (required for client, optional for stock)
  if (mode === 'client') {
    if (!name || typeof name !== 'string') {
      return errorResponse(400, 'MissingName', 'The "name" field is required for client mode. Provide a slugified zone name (2-64 characters, lowercase alphanumeric and hyphens).');
    }
    if (!NAME_RE.test(name)) {
      return errorResponse(400, 'InvalidName', `Name "${name}" is invalid. Must be 2-64 characters, lowercase alphanumeric and hyphens only, starting and ending with an alphanumeric character.`);
    }
  }

  // Account API keys can scaffold only zones registered to their account.
  // Stock ingestion remains an administrator-only operation.
  if (principal.kind === 'account') {
    const targetPath = mode === 'client' ? `clients/${name}` : 'stocks';
    if (!await accountOwnsStoragePath(env, principal, targetPath)) {
      return errorResponse(403, 'Forbidden', 'This API key does not have access to the requested pipeline destination.');
    }
  }

  // Validate SVG data
  if (!svg || typeof svg !== 'string') {
    return errorResponse(400, 'MissingSvg', 'The "svg" field is required and must contain the SVG data as a base64-encoded string.');
  }

  // Decode and sanitize SVG
  let svgContent;
  try {
    svgContent = atob(svg);
  } catch {
    return errorResponse(400, 'InvalidBase64', 'The "svg" field contains invalid base64 data. Encode your SVG file content as a standard base64 string.');
  }

  if (!svgContent.includes('<svg')) {
    return errorResponse(400, 'InvalidSvg', 'The decoded content does not appear to be a valid SVG. Ensure the base64 data represents an SVG file containing an <svg> element.');
  }

  const sanitized = sanitizeSvg(svgContent);
  // The sanitizer rewrites; the storage policy refuses. Run both so the
  // pipeline can never commit an SVG that a direct upload would refuse.
  const active = svgActiveContent(new TextEncoder().encode(sanitized));
  if (active) {
    return errorResponse(415, 'UnsupportedMediaType', `The SVG still contains ${active} after sanitizing. Remove it and retry.`);
  }
  const sanitizedB64 = btoa(sanitized);

  // Build path prefix
  const prefix = mode === 'client' ? `clients/${name}/v1/` : 'stocks/images/';
  const assetName = mode === 'client' ? name : (body.stockName || 'asset');

  // Build file list
  const files = [];

  // 1. Source SVG
  files.push({
    path: `${prefix}logos/${assetName}.svg`,
    content: sanitizedB64,
    encoding: 'base64',
  });

  // 2. Vector icon variants. Raster output requires a real image encoder;
  // keep the SVG media type and extension aligned instead of mislabelling bytes.
  if (generateIcons !== false) {
    files.push({
      path: `${prefix}icons/180x180.svg`,
      content: sanitizedB64,
      encoding: 'base64',
    });
    files.push({
      path: `${prefix}icons/192x192.svg`,
      content: sanitizedB64,
      encoding: 'base64',
    });
    files.push({
      path: `${prefix}icons/512x512.svg`,
      content: sanitizedB64,
      encoding: 'base64',
    });
  }

  // 3. SVG favicon (at project root, not inside v1/)
  if (generateFavicon !== false) {
    const faviconPath = mode === 'client' ? `clients/${name}/favicon.svg` : 'stocks/favicon.svg';
    files.push({
      path: faviconPath,
      content: sanitizedB64,
      encoding: 'base64',
    });
  }

  // 4. Client-mode directory scaffolding
  if (mode === 'client' && generateBanners !== false) {
    const gitkeep = btoa('');
    for (const dir of ['banners', 'github', 'titles']) {
      files.push({
        path: `${prefix}${dir}/.gitkeep`,
        content: gitkeep,
        encoding: 'base64',
      });
    }
  }

  // Execute: GitHub Git Database API (same pattern as batch.js)
  const repo = env.GITHUB_REPO;
  const headers = ghHeaders(env.GITHUB_TOKEN);
  const branch = 'main';

  try {
    // 1. Get current HEAD
    const refRes = await fetchWithTimeout(`https://api.github.com/repos/${repo}/git/ref/heads/${branch}`, { headers });
    if (!refRes.ok) throw new Error('Failed to get branch ref');
    const headSha = (await refRes.json()).object.sha;

    // 2. Get base tree
    const commitRes = await fetchWithTimeout(`https://api.github.com/repos/${repo}/git/commits/${headSha}`, { headers });
    if (!commitRes.ok) throw new Error('Failed to get commit');
    const baseTree = (await commitRes.json()).tree.sha;

    // 3. Create blobs
    const treeEntries = [];
    for (const file of files) {
      const blobRes = await fetchWithTimeout(`https://api.github.com/repos/${repo}/git/blobs`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ content: file.content, encoding: file.encoding }),
      });
      if (!blobRes.ok) throw new Error('Failed to create blob');
      const blob = await blobRes.json();
      treeEntries.push({
        path: file.path,
        mode: '100644',
        type: 'blob',
        sha: blob.sha,
      });
    }

    // 4. Create tree
    const treeRes = await fetchWithTimeout(`https://api.github.com/repos/${repo}/git/trees`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ base_tree: baseTree, tree: treeEntries }),
    });
    if (!treeRes.ok) throw new Error('Failed to create tree');
    const treeSha = (await treeRes.json()).sha;

    // 5. Create commit
    const commitMsg = mode === 'client'
      ? `feat: scaffold ${name} zone with ${files.length} assets via Pipeline [skip ci]`
      : `feat: ingest stock asset via Pipeline [skip ci]`;

    const newCommitRes = await fetchWithTimeout(`https://api.github.com/repos/${repo}/git/commits`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ message: commitMsg, parents: [headSha], tree: treeSha }),
    });
    if (!newCommitRes.ok) throw new Error('Failed to create commit');
    const commitSha = (await newCommitRes.json()).sha;

    // 6. Update branch ref
    const updateRes = await fetchWithTimeout(`https://api.github.com/repos/${repo}/git/refs/heads/${branch}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ sha: commitSha }),
    });
    if (!updateRes.ok) throw new Error('Failed to update branch');

    // 7. Async cache purge
    if (env.CLOUDFLARE_ZONE_ID && env.CLOUDFLARE_API_TOKEN) {
      const origin = cdnOrigin(request.url);
      const urls = files.map(f => {
        const publicPath = f.path.startsWith('clients/') ? f.path.slice('clients/'.length) : f.path;
        return `${origin}/${publicPath}`;
      });
      context.waitUntil(
        fetch(`https://api.cloudflare.com/client/v4/zones/${env.CLOUDFLARE_ZONE_ID}/purge_cache`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ files: urls }),
        }).catch(() => {})
      );
    }

    return new Response(JSON.stringify({
      HttpCode: 201,
      Message: `Pipeline completed: ${files.length} files created for ${mode} mode${mode === 'client' ? ` (zone: ${name})` : ''}.`,
      Commit: commitSha,
      Mode: mode,
      Name: mode === 'client' ? name : assetName,
      Files: files.map(f => f.path),
      EdgeStatus: 'pending',
      EdgeNote: 'Files committed. Available at the edge after CI/CD deploy (~60-90 seconds).',
      DateCreated: new Date().toISOString(),
    }, null, 2), { status: 201, headers: CORS_HEADERS });

  } catch (err) {
    log.error('PIPELINE_ERROR', err.message);
    return errorResponse(500, 'PipelineError', 'Pipeline failed due to an unexpected error. Verify your credentials and try again.');
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: { ...CORS_HEADERS, 'Access-Control-Max-Age': '86400' },
  });
}
