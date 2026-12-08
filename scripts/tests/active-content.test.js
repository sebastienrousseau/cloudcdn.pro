// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Finding S-04: tenant uploads are served from the same origin as the
// dashboard, the session-cookie APIs and the passkey RP. Storage must
// refuse active content (HTML, scripts, scripted SVG) and every tenant
// response must carry a sandboxing CSP plus nosniff.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

vi.mock('../../functions/api/analytics.js', () => ({
  trackRequest: vi.fn().mockResolvedValue(undefined),
}));

const { onRequestPut, onRequestGet } = await import('../../functions/api/storage/[[path]].js');
const { onRequestPost } = await import('../../functions/api/storage/batch.js');
const { onRequest } = await import('../../functions/_middleware.js');
const policy = await import('../../functions/api/storage/_content-policy.js');

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TENANT_CSP = "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox";
const KEY = 'test-key-123';
const GH_ENV = { STORAGE_KEY: KEY, GITHUB_TOKEN: 'ghp_test', GITHUB_REPO: 'user/repo' };

const CLEAN_SVG = '﻿<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' +
  '<defs><path id="p" d="M0 0h1v1z"/></defs><use xlink:href="#p"/>' +
  '<image href="data:image/png;base64,iVBORw0KGgo="/><text>Click on the button</text></svg>';
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const WOFF2 = new TextEncoder().encode('wOF2\u0000\u0001\u0000\u0000');

// SVGs carrying active content, one per rule in the checker.
const HOSTILE_SVGS = {
  script: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
  prefixedScript: '<svg:svg xmlns:svg="http://www.w3.org/2000/svg"><svg:script>alert(1)</svg:script></svg:svg>',
  onload: '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>',
  onclickSlash: '<svg xmlns="http://www.w3.org/2000/svg"><rect/onclick="alert(1)"/></svg>',
  javascriptHref: '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><text>x</text></a></svg>',
  splitJavascript: '<svg xmlns="http://www.w3.org/2000/svg"><a href="#x"/><set to="java\tscript:alert(1)"/></svg>',
  dataHtml: '<svg xmlns="http://www.w3.org/2000/svg"><a href="#a"/><x y="data:text/html,<b>"/></svg>',
  foreignObject: '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div/></foreignObject></svg>',
  iframe: '<svg xmlns="http://www.w3.org/2000/svg"><iframe src="/"/></svg>',
  embed: '<svg xmlns="http://www.w3.org/2000/svg"><embed src="/"/></svg>',
  object: '<svg xmlns="http://www.w3.org/2000/svg"><object data="/"/></svg>',
  externalHref: '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/x.svg"/></svg>',
  externalXlink: "<svg xmlns='http://www.w3.org/2000/svg'><use xlink:href='other.svg#a'/></svg>",
  entityEncodedHref: '<svg xmlns="http://www.w3.org/2000/svg"><a href="&#106;avascript:alert(1)"/></svg>',
  animateHref: '<svg xmlns="http://www.w3.org/2000/svg"><a><animate attributeName="href" values="#a"/></a></svg>',
  entity: '<!DOCTYPE svg [<!ENTITY x "y">]><svg xmlns="http://www.w3.org/2000/svg">&x;</svg>',
  stylesheet: '<?xml-stylesheet type="text/xsl" href="#x"?><svg xmlns="http://www.w3.org/2000/svg"/>',
  utf16: Uint8Array.from(Buffer.from('﻿<svg xmlns="http://www.w3.org/2000/svg"/>', 'utf16le')),
};

// Tracked SVGs the checker refuses today. Tenant files are not modified
// by this finding; this list makes any drift visible in review.
const EXPECTED_REFUSED_SVGS = [];

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

function mockGitHubSuccess() {
  globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({
    sha: 'sha1', object: { sha: 'head' }, tree: { sha: 'tree' },
  }), { status: 200 }));
}

function putContext(path, bytes, contentType) {
  const headers = new Headers({ AccessKey: KEY });
  if (contentType) headers.set('Content-Type', contentType);
  const body = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  return {
    request: {
      url: `https://cloudcdn.pro/api/storage/${path}`,
      method: 'PUT',
      headers,
      arrayBuffer: vi.fn().mockResolvedValue(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength)),
    },
    params: { path: path.split('/') },
    env: { ...GH_ENV },
    waitUntil: vi.fn(),
  };
}

function toBase64(bytes) {
  const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  return Buffer.from(data).toString('base64');
}

function batchContext(files) {
  return {
    request: {
      url: 'https://cloudcdn.pro/api/storage/batch',
      method: 'POST',
      headers: new Headers({ AccessKey: KEY, 'Content-Type': 'application/json' }),
      json: vi.fn().mockResolvedValue({ files }),
    },
    env: { ...GH_ENV },
    waitUntil: vi.fn(),
  };
}

async function put(path, bytes, contentType) {
  mockGitHubSuccess();
  return onRequestPut(putContext(path, bytes, contentType));
}

async function batch(path, bytes, encoding = 'base64') {
  mockGitHubSuccess();
  const content = encoding === 'base64' ? toBase64(bytes) : bytes;
  return onRequestPost(batchContext([{ path, content, encoding }]));
}

describe('S-04 single PUT upload policy', () => {
  for (const name of ['x.html', 'x.htm', 'x.xhtml', 'x.js', 'x.mjs', 'x.cjs', 'x.xml',
    'x.xsl', 'x.xslt', 'x.pdf', 'x.svgz', 'x.swf', 'x.wasm', 'x.unknown', 'X.HTML', 'x.png.html']) {
    it(`refuses ${name} with 415`, async () => {
      const res = await put(`clients/acme/v1/${name}`, '<script>alert(1)</script>');
      expect(res.status).toBe(415);
      const json = await res.json();
      expect(json.HttpCode).toBe(415);
      expect(json.Message).toMatch(/not accepted|refused/i);
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });
  }

  for (const [name, svg] of Object.entries(HOSTILE_SVGS)) {
    it(`refuses an SVG with active content (${name})`, async () => {
      const res = await put('clients/acme/v1/logos/x.svg', svg);
      expect(res.status).toBe(415);
      expect((await res.json()).HttpCode).toBe(415);
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });
  }

  it('refuses a declared Content-Type that contradicts the extension', async () => {
    const res = await put('clients/acme/v1/x.png', PNG, 'text/html');
    expect(res.status).toBe(415);
  });

  it.each([
    ['clients/acme/v1/logos/x.svg', CLEAN_SVG, 'image/svg+xml'],
    ['clients/acme/v1/x.png', PNG, 'image/png'],
    ['clients/acme/v1/x.png', PNG, 'application/octet-stream'],
    ['clients/acme/v1/x.PNG', PNG, undefined],
    ['clients/acme/v1/fonts/x.woff2', WOFF2, 'font/woff2'],
    ['stocks/images/x.webp', PNG, 'image/webp; charset=binary'],
  ])('accepts %s (%s)', async (path, bytes, type) => {
    const res = await put(path, bytes, type);
    expect(res.status).toBe(201);
  });
});

describe('S-04 batch upload policy', () => {
  it.each(['x.html', 'x.js', 'x.xml', 'x.pdf', 'noextension'])('refuses %s with 415', async (name) => {
    const res = await batch(`clients/acme/v1/${name}`, '<p>x</p>');
    expect(res.status).toBe(415);
    const json = await res.json();
    expect(json.HttpCode).toBe(415);
    expect(json.Message).toContain(`clients/acme/v1/${name}`);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it.each(Object.entries(HOSTILE_SVGS))('refuses an SVG with active content (%s)', async (_name, svg) => {
    const res = await batch('clients/acme/v1/logos/x.svg', svg);
    expect(res.status).toBe(415);
  });

  it('refuses a hostile SVG sent with utf-8 encoding', async () => {
    const res = await batch('clients/acme/v1/logos/x.svg', HOSTILE_SVGS.onload, 'utf-8');
    expect(res.status).toBe(415);
  });

  it('refuses an SVG whose base64 cannot be decoded', async () => {
    mockGitHubSuccess();
    const res = await onRequestPost(batchContext([{ path: 'clients/acme/v1/x.svg', content: '!!!not base64!!!' }]));
    expect(res.status).toBe(415);
  });

  it('refuses the whole batch when one file is refused', async () => {
    mockGitHubSuccess();
    const res = await onRequestPost(batchContext([
      { path: 'clients/acme/v1/x.png', content: toBase64(PNG) },
      { path: 'clients/acme/v1/x.html', content: toBase64('<p>') },
    ]));
    expect(res.status).toBe(415);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['clients/acme/v1/logos/x.svg', CLEAN_SVG],
    ['clients/acme/v1/x.png', PNG],
    ['clients/acme/v1/fonts/x.woff2', WOFF2],
  ])('accepts %s', async (path, bytes) => {
    const res = await batch(path, bytes);
    expect(res.status).toBe(201);
  });

  it('accepts a clean SVG sent with utf-8 encoding', async () => {
    const res = await batch('clients/acme/v1/x.svg', CLEAN_SVG, 'utf-8');
    expect(res.status).toBe(201);
  });
});

function middlewareContext(path, { assetStatus = 200, nextStatus = 200 } = {}) {
  return {
    request: { url: `https://cloudcdn.pro${path}`, headers: new Headers(), cf: {} },
    env: {
      ASSETS: { fetch: vi.fn(async () => new Response('asset', { status: assetStatus, headers: { 'Content-Type': 'image/svg+xml' } })) },
    },
    next: vi.fn(async () => new Response('next', { status: nextStatus })),
    waitUntil: vi.fn(),
  };
}

function expectTenantHeaders(res) {
  expect(res.headers.get('Content-Security-Policy')).toBe(TENANT_CSP);
  expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
  expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');
}

describe('S-04 tenant response headers (middleware)', () => {
  it.each([
    '/acme/v1/logos/logo.svg',
    '/acme/v1/README.md',
    '/stocks/images/photo.webp',
    '/stocks/videos/nature/master.m3u8',
    '/stocks/documents/2026-banking-architecture-whitepaper.pdf',
  ])('sandboxes %s', async (path) => {
    expectTenantHeaders(await onRequest(middlewareContext(path)));
  });

  it('keeps the Cache-Tag on tenant assets', async () => {
    const res = await onRequest(middlewareContext('/acme/v1/logos/logo.svg'));
    expect(res.headers.get('Cache-Tag')).toContain('project-acme');
    expect(res.headers.get('Cache-Tag')).toContain('format-svg');
    expectTenantHeaders(res);
  });

  it('sandboxes direct /clients/ paths served by the static fallthrough', async () => {
    const res = await onRequest(middlewareContext('/clients/acme/v1/logos/logo.svg', { assetStatus: 404 }));
    expectTenantHeaders(res);
  });

  it('leaves non-tenant fallthrough responses on the site CSP', async () => {
    const res = await onRequest(middlewareContext('/llms.txt', { assetStatus: 404 }));
    expect(res.headers.get('Content-Security-Policy')).not.toBe(TENANT_CSP);
    expect(res.headers.get('Content-Security-Policy')).toContain("script-src 'self'");
  });

  it('leaves the homepage on the site CSP', async () => {
    const res = await onRequest(middlewareContext('/'));
    expect(res.headers.get('Content-Security-Policy')).toContain("script-src 'self'");
  });
});

describe('S-04 tenant response headers (storage download)', () => {
  it('sandboxes files downloaded through GET /api/storage', async () => {
    const ctx = putContext('clients/acme/v1/logos/logo.svg', '');
    ctx.request.method = 'GET';
    ctx.env.ASSETS = { fetch: vi.fn(async () => new Response('<svg/>', { status: 200, headers: { 'Content-Type': 'image/svg+xml' } })) };
    const res = await onRequestGet(ctx);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Security-Policy')).toBe(TENANT_CSP);
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });
});

function headerRules() {
  const rules = new Map();
  let current = null;
  for (const line of readFileSync(`${ROOT}_headers`, 'utf8').split('\n')) {
    if (/^\S/.test(line)) {
      current = new Map();
      rules.set(line.trim(), current);
    } else if (current && line.trim()) {
      const idx = line.indexOf(':');
      current.set(line.slice(0, idx).trim().toLowerCase(), line.slice(idx + 1).trim());
    }
  }
  return rules;
}

describe('S-04 _headers rules', () => {
  // nosniff comes from the /* rule; repeating it here would make Pages
  // send "nosniff, nosniff".
  it.each(['/clients/*', '/stocks/*'])('%s carries the tenant CSP and inherits nosniff', (pattern) => {
    const rules = headerRules();
    const rule = rules.get(pattern);
    expect(rule).toBeDefined();
    expect(rule.get('content-security-policy')).toBe(TENANT_CSP);
    expect(rule.has('x-content-type-options')).toBe(false);
    expect(rules.get('/*').get('x-content-type-options')).toBe('nosniff');
    expect(rule.has('cross-origin-resource-policy')).toBe(false);
  });
});

describe('S-04 content policy module', () => {
  it('reads the extension of the last segment only', () => {
    expect(policy.uploadExtension('a.b/c.SVG')).toBe('svg');
    expect(policy.uploadExtension('dir.png/noext')).toBe('');
    expect(policy.uploadExtension('clients/a/.htaccess')).toBe('');
  });

  it('names the reason for extensionless and unknown files', () => {
    expect(policy.refuseUploadType('clients/a/README')).toMatch(/without an extension/);
    expect(policy.refuseUploadType('clients/a/x.php', null)).toMatch(/\.php files are not accepted/);
    expect(policy.refuseUploadType('clients/a/x.md', 'text/markdown; charset=utf-8')).toBeNull();
  });

  it('checks unquoted href values and every input form', () => {
    expect(policy.svgActiveContent('<svg><use href=#a /></svg>')).toBeNull();
    expect(policy.svgActiveContent('<svg><use href=//evil.example/x /></svg>')).toMatch(/external href/);
    const bytes = new TextEncoder().encode('<svg onload="x()"/>');
    expect(policy.svgActiveContent(bytes)).toMatch(/event-handler/);
    expect(policy.svgActiveContent(bytes.buffer)).toMatch(/event-handler/);
  });

  it('does not inspect non-SVG bodies', () => {
    expect(policy.refuseUpload('clients/a/x.png', { bytes: '<script>' })).toBeNull();
  });

  it('lists every allowed extension in the 415 message', () => {
    const message = policy.unsupportedMediaMessage('x');
    for (const ext of policy.ALLOWED_EXTENSIONS) expect(message).toContain(ext);
  });
});

describe('S-04 tracked SVG sweep', () => {
  it('refuses exactly the documented tracked SVGs', () => {
    const { svgActiveContent } = policy;
    const files = execFileSync('git', ['ls-files', '-z', '--', '*.svg'], { cwd: ROOT, encoding: 'utf8' })
      .split('\0').filter(Boolean);
    expect(files.length).toBeGreaterThan(300);
    const refused = files
      .filter((file) => svgActiveContent(readFileSync(`${ROOT}${file}`)) !== null)
      .sort();
    expect(refused).toEqual(EXPECTED_REFUSED_SVGS);
  // About 1.3 s alone over 446 files; under the full parallel suite it
  // can pass the 5 s default.
  }, 30_000);
});
