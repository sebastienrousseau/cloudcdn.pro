// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect } from 'vitest';
import { CHECKS, evaluate, runChecks } from '../check-edge-headers.mjs';

const image = CHECKS.find((c) => c.path.endsWith('.ico'));
const html = CHECKS.find((c) => c.path === '/');
const passkeyBegin = CHECKS.find((c) => c.path === '/api/passkeys/auth/begin');

const good = {
  'content-type': 'image/vnd.microsoft.icon',
  'cross-origin-resource-policy': 'cross-origin',
  'access-control-allow-origin': '*',
};

describe('evaluate', () => {
  it('passes a correctly served cross-site asset', () => {
    expect(evaluate(image, 200, new Headers(good))).toEqual([]);
  });

  it('flags CORP same-site (the 2026-11-01 zone-rule regression)', () => {
    const headers = new Headers({ ...good, 'cross-origin-resource-policy': 'same-site' });
    expect(evaluate(image, 200, headers)).toEqual([
      'cross-origin-resource-policy: "same-site", expected "cross-origin"',
    ]);
  });

  it('flags the Hotlink Protection 403 page', () => {
    const headers = new Headers({ 'content-type': 'text/html; charset=UTF-8' });
    const problems = evaluate(image, 403, headers);
    expect(problems).toContain('status 403, expected 200');
    expect(problems).toContain('content-type "text/html; charset=UTF-8", expected image/*');
  });

  it('requires security headers on HTML', () => {
    const headers = new Headers({
      'content-type': 'text/html; charset=utf-8',
      'x-frame-options': 'DENY',
      'x-content-type-options': 'nosniff',
      'strict-transport-security': 'max-age=31536000',
    });
    expect(evaluate(html, 200, headers)).toEqual(['content-security-policy missing']);
  });

  it('flags Cloudflare WAF 403 blocking POST /api/passkeys/auth/begin', () => {
    const wafHeaders = new Headers({ 'content-type': 'text/html; charset=UTF-8' });
    const problems = evaluate(passkeyBegin, 403, wafHeaders);
    expect(problems).toContain('status 403, expected 200');
    expect(problems).toContain(
      'content-type "text/html; charset=UTF-8", expected application/json*'
    );
  });
});

describe('runChecks', () => {
  it('requests every path cross-site without following redirects and preserves POST method', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, init });
      return { status: 200, headers: new Headers(good) };
    };
    const results = await runChecks('https://cdn.test', fetchImpl);
    expect(results).toHaveLength(CHECKS.length);
    expect(calls[0].url).toMatch(/^https:\/\/cdn\.test\/clients\/sebastienrousseau\/favicon\.ico\?edge-check=\d+$/);
    expect(calls[0].init.method).toBe('GET');
    expect(calls[0].init.redirect).toBe('manual');
    expect(calls[0].init.headers['Sec-Fetch-Site']).toBe('cross-site');
    const postCall = calls.find((c) => c.url.includes('/api/passkeys/auth/begin'));
    expect(postCall.init.method).toBe('POST');
    expect(results.some((r) => r.path === 'POST /api/passkeys/auth/begin')).toBe(true);
  });
});

describe('deployment-tree probes (WP-103, WP-202)', () => {
  const repoFile = CHECKS.find((c) => c.path === '/wrangler.toml');
  const pagesHost = CHECKS.find((c) => c.url === 'https://cloudcdn-pro.pages.dev/');
  const tenantSvg = CHECKS.find((c) => c.path === '/clients/common/images/buttons/x-black.svg');

  it('expects a repository file to be absent', () => {
    expect(evaluate(repoFile, 404, new Headers())).toEqual([]);
    expect(evaluate(repoFile, 200, new Headers({ 'content-type': 'application/toml' })))
      .toEqual(['status 200, expected 404']);
  });

  it('expects the Pages default host to redirect to the canonical origin', () => {
    expect(evaluate(pagesHost, 301, new Headers({ location: 'https://cloudcdn.pro/' }))).toEqual([]);
    expect(evaluate(pagesHost, 200, new Headers({ 'content-type': 'text/html' })))
      .toContain('status 200, expected 301');
  });

  it('expects the sandbox in a tenant SVG policy', () => {
    const headers = (csp) => new Headers({ ...good, 'content-type': 'image/svg+xml', 'content-security-policy': csp });
    expect(evaluate(tenantSvg, 200, headers("default-src 'none'; sandbox"))).toEqual([]);
    expect(evaluate(tenantSvg, 200, headers("default-src 'none'")))
      .toEqual(['content-security-policy: "default-src \'none\'", expected to contain "sandbox"']);
  });

  it('asks for the repository file and the Pages host without a cache-busting query', async () => {
    const urls = [];
    await runChecks('https://cdn.test', async (url) => {
      urls.push(url);
      return { status: 200, headers: new Headers(good) };
    });
    expect(urls).toContain('https://cdn.test/wrangler.toml');
    expect(urls).toContain('https://cloudcdn-pro.pages.dev/');
  });
});
