// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Upload content policy for the Storage API (finding S-04).
//
// Tenant files are served from cloudcdn.pro, the same origin as the
// dashboard, the session-cookie APIs and the passkey relying party. A
// stored HTML page, script or scripted SVG would therefore run with that
// origin's authority. Uploads are limited to passive media by extension
// (anything not listed is refused), the declared Content-Type must agree
// with the extension, and SVG text is refused outright when it carries
// active content. Nothing is rewritten: a refused file stays refused.

/** CSP stamped on every tenant response: no script, no plugins, sandboxed. */
export const TENANT_CSP = "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox";

// Extension -> accepted declared media types. application/octet-stream
// and an absent Content-Type are always accepted; Pages derives the
// served type from the extension, never from the upload.
const ALLOWED_TYPES = new Map([
  ['png', ['image/png', 'image/apng']],
  ['jpg', ['image/jpeg', 'image/pjpeg']],
  ['jpeg', ['image/jpeg', 'image/pjpeg']],
  ['gif', ['image/gif']],
  ['webp', ['image/webp']],
  ['avif', ['image/avif']],
  ['ico', ['image/x-icon', 'image/vnd.microsoft.icon']],
  ['icns', ['image/icns', 'image/x-icns']],
  ['bmp', ['image/bmp', 'image/x-ms-bmp']],
  ['tif', ['image/tiff']],
  ['tiff', ['image/tiff']],
  ['jxl', ['image/jxl']],
  ['heic', ['image/heic', 'image/heic-sequence']],
  ['heif', ['image/heif', 'image/heif-sequence']],
  ['svg', ['image/svg+xml']],
  ['woff', ['font/woff', 'application/font-woff']],
  ['woff2', ['font/woff2', 'application/font-woff2']],
  ['ttf', ['font/ttf', 'font/sfnt', 'application/x-font-ttf']],
  ['otf', ['font/otf', 'font/sfnt', 'application/x-font-opentype']],
  ['mp4', ['video/mp4']],
  ['m3u8', ['application/vnd.apple.mpegurl', 'application/x-mpegurl', 'audio/mpegurl']],
  ['md', ['text/markdown', 'text/plain']],
]);

/** Extensions accepted by the Storage API, for documentation and errors. */
export const ALLOWED_EXTENSIONS = Object.freeze([...ALLOWED_TYPES.keys()]);

const NEUTRAL_TYPES = new Set(['', 'application/octet-stream']);

// Active-content rules, matched against the decoded SVG text. Each rule
// is deliberately broader than the browser's own parser so that
// namespace prefixes, odd casing and whitespace cannot slip past it.
const SVG_RULES = [
  [/<\s*(?:[\w.-]+:)?(?:script|foreignobject|iframe|embed|object|handler|listener)\b/i, 'a script, foreignObject, iframe, embed, object or handler element'],
  [/[\s"'/](?:[\w.-]+:)?on[a-z]+\s*=/i, 'an on* event-handler attribute'],
  [/<!ENTITY/i, 'an XML entity declaration'],
  [/<\?xml-stylesheet/i, 'an xml-stylesheet processing instruction'],
  [/attributeName\s*=\s*["']?\s*(?:[\w.-]+:)?href/i, 'an animation that rewrites href'],
];

// Script-bearing URL schemes, matched after stripping whitespace and
// control characters, which browsers drop from URLs before parsing.
const SCRIPT_URL = /javascript:|vbscript:|data:text\/html/i;
// eslint-disable-next-line no-control-regex -- strips control characters
const URL_NOISE = /[\s\u0000-\u001f]+/g;
const HREF_ATTR = /(?:^|[\s"'/])(?:[\w.-]+:)?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
const SAFE_HREF = /^(?:#|data:image\/)/i;

/**
 * Lowercased extension of the last path segment, or '' when it has none.
 * @param {string} path
 * @returns {string}
 */
export function uploadExtension(path) {
  const name = String(path).split('/').pop();
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

function mediaType(contentType) {
  return String(contentType || '').split(';')[0].trim().toLowerCase();
}

/**
 * Refusal reason for a path and declared Content-Type, or null.
 * @param {string} path
 * @param {string|null} [contentType]
 * @returns {string|null}
 */
export function refuseUploadType(path, contentType) {
  const ext = uploadExtension(path);
  const accepted = ALLOWED_TYPES.get(ext);
  if (!accepted) return ext ? `.${ext} files are not accepted` : 'files without an extension are not accepted';
  const declared = mediaType(contentType);
  if (NEUTRAL_TYPES.has(declared) || accepted.includes(declared)) return null;
  return `the declared Content-Type ${declared} does not match .${ext}`;
}

function decodeSvg(bytes) {
  if (typeof bytes === 'string') return bytes;
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (view.includes(0)) return null;
  return new TextDecoder('utf-8').decode(view);
}

function unsafeHref(text) {
  for (const match of text.matchAll(HREF_ATTR)) {
    const value = (match[1] ?? match[2] ?? match[3]).trim();
    if (!SAFE_HREF.test(value)) return `an external href (${value.slice(0, 60)})`;
  }
  return null;
}

/**
 * Describe the first active-content construct in an SVG, or null when it
 * is passive. Binary or UTF-16 input is refused as undecodable.
 * @param {Uint8Array|ArrayBuffer|string} bytes
 * @returns {string|null}
 */
export function svgActiveContent(bytes) {
  const text = decodeSvg(bytes);
  if (text === null) return 'content that is not UTF-8 text';
  const rule = SVG_RULES.find(([pattern]) => pattern.test(text));
  if (rule) return rule[1];
  if (SCRIPT_URL.test(text.replace(URL_NOISE, ''))) return 'a javascript:, vbscript: or data:text/html URL';
  return unsafeHref(text);
}

/**
 * Full upload check: extension, declared type, then SVG content.
 * @param {string} path
 * @param {{ contentType?: string|null, bytes: Uint8Array|ArrayBuffer|string }} upload
 * @returns {string|null} refusal reason, or null when accepted
 */
export function refuseUpload(path, { contentType, bytes }) {
  const typeReason = refuseUploadType(path, contentType);
  if (typeReason) return typeReason;
  if (uploadExtension(path) !== 'svg') return null;
  const reason = svgActiveContent(bytes);
  return reason ? `SVG contains ${reason}` : null;
}

/**
 * Human-readable 415 message shared by the single and batch endpoints.
 * @param {string} reason
 * @returns {string}
 */
export function unsupportedMediaMessage(reason) {
  return `Upload refused: ${reason}. Tenant assets are served from the cloudcdn.pro origin, so only passive media is accepted (${ALLOWED_EXTENSIONS.join(', ')}). HTML, scripts, XML, PDF and SVGs with scripts, event handlers, foreignObject or external links are refused.`;
}

/**
 * Stamp the tenant sandbox headers on a mutable Headers object.
 * @param {Headers} headers
 * @returns {Headers}
 */
export function applyTenantHeaders(headers) {
  headers.delete('Content-Security-Policy');
  headers.set('Content-Security-Policy', TENANT_CSP);
  headers.set('X-Content-Type-Options', 'nosniff');
  return headers;
}
