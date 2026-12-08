// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// S-18: one Content-Security-Policy baseline with default-src 'self',
// route overrides set in code (the _headers rules for Function-served
// pages never applied), and violation reports counted, not stored.

import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { BASELINE_CSP, routeCsp, REPORTING_ENDPOINTS } from '../../functions/_csp.js';
import { onRequest } from '../../functions/_middleware.js';
import * as report from '../../functions/api/csp-report.js';

const directives = (csp) => Object.fromEntries(csp.split(';').map((d) => d.trim()).filter(Boolean)
  .map((d) => { const [k, ...v] = d.split(/\s+/); return [k, v.join(' ')]; }));

function ctx(path) {
  return {
    request: { url: `https://cloudcdn.pro${path}`, headers: new Headers(), cf: {} },
    env: { RATE_KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn() },
      ASSETS: { fetch: vi.fn().mockResolvedValue(new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } })) } },
    next: vi.fn().mockResolvedValue(new Response('ok')),
    waitUntil: vi.fn(),
  };
}

describe('CSP baseline', () => {
  it('starts from default-src self and keeps the strict directives', () => {
    const d = directives(BASELINE_CSP);
    expect(d['default-src']).toBe("'self'");
    expect(d['script-src']).toBe("'self'");
    expect(d['object-src']).toBe("'none'");
    expect(d['frame-ancestors']).toBe("'none'");
    expect(d['base-uri']).toBe("'self'");
    expect(d['form-action']).toBe("'self'");
    expect(d['report-to']).toBe('csp-endpoint');
    expect(REPORTING_ENDPOINTS).toBe('csp-endpoint="/api/csp-report"');
  });

  it('_headers sends the same baseline on static paths, and no page CSPs that never applied', () => {
    const rules = readFileSync('_headers', 'utf8');
    const star = rules.split(/\n(?=\S)/).find((r) => r.startsWith('/*\n'));
    expect(star).toContain(`Content-Security-Policy: ${BASELINE_CSP}\n`);
    expect(star).toContain(`Reporting-Endpoints: ${REPORTING_ENDPOINTS}`);
    for (const dead of ['/dashboard/*', '/dist/*', '/api-reference/*', '/sign-up', '/onboarding']) {
      const rule = rules.split(/\n(?=\S)/).find((r) => r.startsWith(`${dead}\n`)) || '';
      expect(rule).not.toContain('Content-Security-Policy');
    }
  });

  it('lets only the sign-up and onboarding pages load Turnstile', () => {
    for (const p of ['/sign-up', '/sign-up/', '/onboarding', '/onboarding/']) {
      const d = directives(routeCsp(p));
      expect(d['default-src']).toBe("'self'");
      expect(d['script-src']).toContain('https://challenges.cloudflare.com');
      expect(d['frame-src']).toContain('https://challenges.cloudflare.com');
    }
    expect(routeCsp('/')).toBeNull();
    expect(routeCsp('/sign-upx')).toBeNull();
  });

  it('the middleware sends the baseline and the reporting endpoint on pages', async () => {
    const res = await onRequest(ctx('/'));
    expect(res.headers.get('Content-Security-Policy')).toBe(BASELINE_CSP);
    expect(res.headers.get('Reporting-Endpoints')).toBe(REPORTING_ENDPOINTS);
  });

  it('the middleware sends the Turnstile policy on /sign-up', async () => {
    const res = await onRequest(ctx('/sign-up'));
    expect(res.headers.get('Content-Security-Policy')).toBe(routeCsp('/sign-up'));
  });
});

describe('POST /api/csp-report', () => {
  const metrics = () => ({ writeDataPoint: vi.fn() });
  const post = (body, type = 'application/reports+json') => new Request('https://cloudcdn.pro/api/csp-report', {
    method: 'POST', headers: { 'Content-Type': type, 'cf-connecting-ip': '203.0.113.9' }, body,
  });
  const reportsBody = JSON.stringify([{ type: 'csp-violation', body: {
    effectiveDirective: 'script-src-elem', blockedURL: 'https://evil.example/x.js?token=secret',
    documentURL: 'https://cloudcdn.pro/?q=private',
  } }]);

  it('counts a violation by directive and blocked origin only (no paths or queries)', async () => {
    const env = { METRICS: metrics() };
    const res = await report.onRequestPost({ request: post(reportsBody), env });
    expect(res.status).toBe(204);
    const [[point]] = env.METRICS.writeDataPoint.mock.calls;
    const blobs = point.blobs.join(' ');
    expect(blobs).toContain('script-src-elem');
    expect(blobs).toContain('https://evil.example');
    expect(blobs).not.toContain('secret');
    expect(blobs).not.toContain('private');
  });

  it('accepts the legacy application/csp-report shape', async () => {
    const env = { METRICS: metrics() };
    const legacy = JSON.stringify({ 'csp-report': { 'violated-directive': 'img-src', 'blocked-uri': 'data' } });
    expect((await report.onRequestPost({ request: post(legacy, 'application/csp-report'), env })).status).toBe(204);
    expect(env.METRICS.writeDataPoint).toHaveBeenCalledTimes(1);
  });

  it('refuses other content types, oversized and malformed bodies', async () => {
    const env = { METRICS: metrics() };
    expect((await report.onRequestPost({ request: post(reportsBody, 'text/plain'), env })).status).toBe(415);
    expect((await report.onRequestPost({ request: post('x'.repeat(20_000)), env })).status).toBe(413);
    expect((await report.onRequestPost({ request: post('{not json'), env })).status).toBe(400);
    expect(env.METRICS.writeDataPoint).not.toHaveBeenCalled();
  });

  it('records at most 20 reports per request', async () => {
    const env = { METRICS: metrics() };
    const many = JSON.stringify(Array.from({ length: 50 }, () => JSON.parse(reportsBody)[0]));
    expect((await report.onRequestPost({ request: post(many), env })).status).toBe(204);
    expect(env.METRICS.writeDataPoint).toHaveBeenCalledTimes(20);
  });

  it('reduces a blocked URL to its origin, scheme or keyword', () => {
    expect(report.blockedOrigin('https://cdn.example:8443/a.js?k=1')).toBe('https://cdn.example:8443');
    expect(report.blockedOrigin('wss://socket.example/x')).toBe('wss');
    expect(report.blockedOrigin('blob:https://cloudcdn.pro/uuid')).toBe('blob');
    expect(report.blockedOrigin('inline')).toBe('inline');
    expect(report.blockedOrigin('not a url at all')).toBe('other');
    expect(report.blockedOrigin(undefined)).toBe('other');
  });

  it('ignores report types other than csp-violation and unknown shapes', () => {
    expect(report.violations([{ type: 'deprecation', body: {} }, { type: 'csp-violation' }])).toEqual([]);
    expect(report.violations({ other: 1 })).toEqual([]);
    expect(report.violations(null)).toEqual([]);
  });

  it('rate-limits per address', async () => {
    const store = new Map();
    const RATE_KV = { get: vi.fn(async (k) => store.get(k) ?? null), put: vi.fn(async (k, v) => { store.set(k, v); }) };
    const env = { METRICS: metrics(), RATE_KV };
    const codes = [];
    for (let i = 0; i < 61; i++) codes.push((await report.onRequestPost({ request: post(reportsBody), env })).status);
    expect(codes.slice(0, 60).every((c) => c === 204)).toBe(true);
    expect(codes[60]).toBe(429);
  });
});
