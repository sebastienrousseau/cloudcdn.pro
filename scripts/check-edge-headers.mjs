#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Live edge-header check for cloudcdn.pro.
 *
 * Several headers are set (or overridden) by Cloudflare zone rules that
 * live outside this repo (see docs/CLOUDFLARE.md). This script requests
 * real assets the way a browser on another site would and fails when the
 * edge stops serving them cross-site: wrong Cross-Origin-Resource-Policy,
 * missing CORS, hotlink protection returning 403, or a missing security
 * header on HTML.
 *
 * Usage: node scripts/check-edge-headers.mjs [--base https://cloudcdn.pro]
 * Exit code 0 when every check passes, 1 otherwise.
 */

const CROSS_SITE_REQUEST = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
  Referer: 'https://edge-header-check.example/',
  Origin: 'https://edge-header-check.example',
  'Sec-Fetch-Site': 'cross-site',
  'Sec-Fetch-Mode': 'no-cors',
};

const ASSET_HEADERS = {
  'cross-origin-resource-policy': 'cross-origin',
  'access-control-allow-origin': '*',
};

// One asset per extension that Cloudflare Hotlink Protection covers
// (ico, png) plus the formats it does not (webp, svg, css), on both the
// Functions-routed and the static-only paths.
export const CHECKS = [
  { path: '/clients/sebastienrousseau/favicon.ico', type: 'image/', headers: ASSET_HEADERS },
  { path: '/clients/sebastienrousseau/v1/icons/192x192.png', type: 'image/', headers: ASSET_HEADERS },
  { path: '/stocks/images/sebastienrousseau-320.webp', type: 'image/', headers: ASSET_HEADERS },
  {
    path: '/clients/common/images/buttons/x-black.svg',
    type: 'image/',
    headers: ASSET_HEADERS,
    contains: { 'content-security-policy': 'sandbox' },
  },
  { path: '/cdn/shared/theme.css', type: 'text/css', headers: ASSET_HEADERS },
  {
    path: '/',
    type: 'text/html',
    headers: { 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff' },
    present: ['content-security-policy', 'strict-transport-security'],
  },
  {
    path: '/api/passkeys/auth/begin',
    method: 'POST',
    type: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
  },
  // A repository file must stay absent, asked without a query string:
  // Pages' asset layer once kept serving them for exactly that key (F1).
  { path: '/wrangler.toml', status: 404, cacheBust: false, type: '', headers: {} },
  // The Pages default host is a duplicate of the site; it must redirect.
  {
    url: 'https://cloudcdn-pro.pages.dev/',
    status: 301,
    cacheBust: false,
    type: '',
    headers: { location: 'https://cloudcdn.pro/' },
  },
];

function headerProblems(check, headers) {
  const problems = [];
  for (const [name, want] of Object.entries(check.headers)) {
    const got = headers.get(name);
    if (got !== want) problems.push(`${name}: "${got}", expected "${want}"`);
  }
  for (const name of check.present ?? []) {
    if (!headers.get(name)) problems.push(`${name} missing`);
  }
  for (const [name, part] of Object.entries(check.contains ?? {})) {
    const got = headers.get(name) ?? '';
    if (!got.includes(part)) problems.push(`${name}: "${got}", expected to contain "${part}"`);
  }
  return problems;
}

/** Returns a list of human-readable problems for one response. */
export function evaluate(check, status, headers) {
  const problems = [];
  const wantStatus = check.status ?? 200;
  if (status !== wantStatus) problems.push(`status ${status}, expected ${wantStatus}`);
  const type = headers.get('content-type') ?? '';
  if (!type.startsWith(check.type)) problems.push(`content-type "${type}", expected ${check.type}*`);
  return [...problems, ...headerProblems(check, headers)];
}

export async function runChecks(base, fetchImpl = fetch) {
  const results = [];
  for (const check of CHECKS) {
    const method = check.method ?? 'GET';
    const target = check.url ?? `${base}${check.path}`;
    const url = check.cacheBust === false ? target : `${target}?edge-check=${Date.now()}`;
    const res = await fetchImpl(url, { method, headers: CROSS_SITE_REQUEST, redirect: 'manual' });
    const where = check.url ?? check.path;
    const label = check.method ? `${check.method} ${where}` : where;
    results.push({ path: label, problems: evaluate(check, res.status, res.headers) });
  }
  return results;
}

async function main(argv) {
  const i = argv.indexOf('--base');
  const base = (i >= 0 ? argv[i + 1] : 'https://cloudcdn.pro').replace(/\/$/, '');
  const results = await runChecks(base);
  for (const { path, problems } of results) {
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${path}`);
    for (const p of problems) console.log(`       ${p}`);
  }
  return results.every((r) => r.problems.length === 0) ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = await main(process.argv.slice(2));
}
