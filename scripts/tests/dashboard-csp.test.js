// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// The dashboard holds a signed-in session, so its policy is the site
// baseline plus Trusted Types: the browser refuses every string written
// to an HTML or script sink except through the one named policy, so a
// DOM XSS has nowhere to land.

import { describe, it, expect, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const { onRequest } = await import('../../functions/dashboard/_middleware.js');
const { DASHBOARD_CSP } = await import('../../functions/_csp.js');

const DIR = new URL('../../cdn/en/dashboard/', import.meta.url);
const scripts = readdirSync(DIR).filter((f) => f.endsWith('.js'));
const source = (f) => readFileSync(new URL(f, DIR), 'utf8');
const directives = (csp) => new Map(csp.split('; ').map((d) => [d.split(' ')[0], d]));

describe('dashboard CSP', () => {
  it('starts from the default-src baseline and reports violations', () => {
    const d = directives(DASHBOARD_CSP);
    expect(d.get('default-src')).toBe("default-src 'self'");
    expect(d.get('script-src')).toBe("script-src 'self'");
    expect(d.get('connect-src')).toBe("connect-src 'self'");
    expect(d.get('img-src')).toBe("img-src 'self' data: blob:");
    for (const k of ['object-src', 'base-uri', 'form-action', 'frame-ancestors', 'report-to']) expect(d.has(k)).toBe(true);
  });

  it('enforces Trusted Types with only the dashboard-html policy', () => {
    const d = directives(DASHBOARD_CSP);
    expect(d.get('require-trusted-types-for')).toBe("require-trusted-types-for 'script'");
    expect(d.get('trusted-types')).toBe('trusted-types dashboard-html');
  });

  it('is what /dashboard/* responses carry', async () => {
    const request = new Request('https://cloudcdn.pro/dashboard/login', { headers: { host: 'cloudcdn.pro' } });
    const env = { DASHBOARD_PASSWORD: 'p', DASHBOARD_SECRET: 's'.repeat(32), ASSETS: { fetch: vi.fn() } };
    const res = await onRequest({ request, env, next: vi.fn() });
    expect(res.headers.get('Content-Security-Policy')).toBe(DASHBOARD_CSP);
  });
});

describe('dashboard scripts under Trusted Types', () => {
  const SINK = /\.(?:innerHTML|outerHTML)\s*\+?=|insertAdjacentHTML|document\.write|\.srcdoc\s*=|new Function\b|\beval\(/g;

  it('write HTML only through setHtml in app.js, which uses the named policy', () => {
    for (const f of scripts) {
      const hits = source(f).match(SINK) || [];
      if (f === 'app.js') expect(hits, f).toHaveLength(1);
      else expect(hits, f).toEqual([]);
    }
    const app = source('app.js');
    expect(app).toMatch(/trustedTypes\.createPolicy\('dashboard-html'/);
    expect(app).toMatch(/function setHtml\(el, markup\) \{\s*el\.innerHTML = htmlPolicy\.createHTML\(markup\);/);
  });
});
