// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * A stand-in for the Analytics Engine SQL API: stubs global fetch,
 * records each query, and answers with the rows `answer(sql)` returns
 * (or the Response it returns, for failure cases). Call
 * vi.unstubAllGlobals() after each test.
 */
import { vi } from 'vitest';

export const AE_ENV = Object.freeze({ CLOUDFLARE_ACCOUNT_ID: 'cf-account', ANALYTICS_API_TOKEN: 'ae-token' });

export function stubAnalytics(answer = () => []) {
  const calls = [];
  const fetchMock = vi.fn(async (url, init = {}) => {
    const sql = String(init.body);
    calls.push({ url: String(url), sql, headers: init.headers, method: init.method });
    const out = await answer(sql);
    if (out instanceof Response) return out;
    return new Response(JSON.stringify({ meta: [], data: out, rows: out.length }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

/** Pick rows by the first matching SQL fragment: [[fragment, rows], ...]. */
export function bySql(table) {
  return (sql) => {
    for (const [fragment, rows] of table) if (sql.includes(fragment)) return rows;
    return [];
  };
}

const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v || {});
const desc = (rows) => rows.sort((a, b) => b.requests - a.requests);
const limitOf = (sql) => Number(/LIMIT (\d+)/.exec(sql)?.[1] ?? Infinity);
const today = () => new Date().toISOString().slice(0, 10) + ' 00:00:00';

function errorRows(seed, withPaths) {
  const rows = [];
  for (const [status, info] of Object.entries(parse(seed.errors))) {
    if (!withPaths) rows.push({ status, requests: info.count || 0 });
    else for (const [path, n] of Object.entries(info.paths || {})) rows.push({ status, path, requests: n });
  }
  return desc(rows);
}

function countryRows(seed) {
  const rows = desc(Object.entries(parse(seed.geo)).map(([country, requests]) => ({ country, requests, bytes: 0 })));
  const bandwidth = Number(seed.bandwidth || 0);
  if (rows.length) rows[0].bytes = bandwidth;
  else if (seed.hits || bandwidth) rows.push({ country: '', requests: Number(seed.hits || 0), bytes: bandwidth });
  return rows;
}

/**
 * Answer queries from the KV-shaped seeds the older tests use ({ hits,
 * bandwidth, top, geo, errors }), as if those totals were in Analytics
 * Engine: so a test keeps its data and asserts the same outcome.
 */
const SEED_QUERIES = [
  ['GROUP BY status, path', (seed, sql) => errorRows(seed, true).slice(0, limitOf(sql))],
  ['GROUP BY status', (seed) => errorRows(seed, false)],
  ['GROUP BY day, country', (seed) => Object.entries(parse(seed.geo)).map(([country, requests]) => ({ day: today(), country, requests }))],
  ['GROUP BY day, path', (seed) => Object.entries(parse(seed.top)).map(([path, requests]) => ({ day: today(), path, requests }))],
  ['GROUP BY path', (seed, sql) => desc(Object.entries(parse(seed.top)).map(([path, requests]) => ({ path, requests }))).slice(0, limitOf(sql))],
  ['GROUP BY country', (seed) => countryRows(seed)],
  ['GROUP BY day', (seed) => (seed.hits || seed.bandwidth ? [{ day: today(), requests: Number(seed.hits || 0), bytes: Number(seed.bandwidth || 0) }] : [])],
];

export function fromKvSeed(seed = {}) {
  return (sql) => {
    const match = SEED_QUERIES.find(([fragment]) => sql.includes(fragment));
    return match ? match[1](seed, sql) : [];
  };
}
