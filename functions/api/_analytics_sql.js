// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Reads the Workers Analytics Engine dataset through the SQL API
 * (POST /accounts/{id}/analytics_engine/sql), the read side of the one
 * data point the middleware writes per request.
 *
 * Request rows (blob6 = 'request'):
 *   index1  tenant: the project slug of a served asset, 'api' or 'site'
 *   blob1   pathname        blob2  status (string)
 *   blob3   x-mode source   blob4  trace id
 *   blob5   country         blob6  'request'
 *   double1 duration ms     double2 response bytes
 *
 * Every aggregate is weighted by _sample_interval, so totals stay right
 * when Analytics Engine samples. Only validated values reach the SQL:
 * tenants match the slug pattern and paths are quoted with escaping.
 *
 * Needs CLOUDFLARE_ACCOUNT_ID and a token with Account Analytics: Read,
 * ANALYTICS_API_TOKEN (CLOUDFLARE_API_TOKEN is used when it is unset).
 */

export const DATASET = 'cloudcdn_analytics';
export const REQUEST_ROW = 'request';
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
const TIMEOUT_MS = 10_000;

/** A query that could not run: not configured (503) or failed (502). */
export class AnalyticsError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function analyticsToken(env) {
  return env?.ANALYTICS_API_TOKEN || env?.CLOUDFLARE_API_TOKEN || '';
}

export function analyticsConfigured(env) {
  return Boolean(env?.CLOUDFLARE_ACCOUNT_ID && analyticsToken(env));
}

export function isTenantSlug(value) {
  return typeof value === 'string' && SLUG_RE.test(value);
}

/** A SQL string literal; backslashes and quotes are escaped. */
export function sqlString(value) {
  return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function tenantClause(tenants) {
  if (tenants === null) return null;
  return `index1 IN (${tenants.map(sqlString).join(', ')})`;
}

/**
 * WHERE clause for request rows in the last `days` days, limited to
 * `tenants` (an array of slugs; null means every tenant).
 */
export function requestWhere({ days, tenants }, extra = []) {
  const parts = [`blob6 = '${REQUEST_ROW}'`, `timestamp > NOW() - INTERVAL '${Math.trunc(days)}' DAY`];
  const scope = tenantClause(tenants);
  if (scope) parts.push(scope);
  return `WHERE ${[...parts, ...extra].join(' AND ')}`;
}

async function readRows(res) {
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 200);
    throw new AnalyticsError(502, 'AnalyticsQueryFailed', `Analytics Engine answered ${res.status}${detail ? `: ${detail}` : ''}`);
  }
  const body = await res.json().catch(() => null);
  if (!body || !Array.isArray(body.data)) {
    throw new AnalyticsError(502, 'AnalyticsQueryFailed', 'Analytics Engine returned no rows array.');
  }
  return body.data;
}

/** Run one query; resolves to its rows. Throws AnalyticsError. */
export async function runAnalyticsSql(env, sql) {
  if (!analyticsConfigured(env)) {
    throw new AnalyticsError(503, 'AnalyticsUnavailable',
      'Analytics are not configured: set CLOUDFLARE_ACCOUNT_ID and ANALYTICS_API_TOKEN (Account Analytics: Read).');
  }
  let res;
  try {
    res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/analytics_engine/sql`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${analyticsToken(env)}` },
      body: `${sql} FORMAT JSON`,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new AnalyticsError(502, 'AnalyticsQueryFailed', `Analytics Engine unreachable: ${err?.message || err}`);
  }
  return readRows(res);
}

/** Rows for a scope; an account with no tenants gets [] without a query. */
export async function queryScoped(env, scope, sql) {
  if (Array.isArray(scope.tenants) && scope.tenants.length === 0) return [];
  return runAnalyticsSql(env, sql);
}

/** Numbers come back as strings for 64-bit columns; read them as numbers. */
export function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Requests and bytes per country, the shape summary and geography share. */
export function countriesSql(scope) {
  return `SELECT blob5 AS country, SUM(_sample_interval) AS requests, SUM(_sample_interval * double2) AS bytes FROM ${DATASET} ${requestWhere(scope)} GROUP BY country ORDER BY requests DESC`;
}

/** The most requested asset paths (API and site pages left out). */
export function topPathsSql(scope, limit) {
  const assetsOnly = scope.tenants === null ? ["index1 NOT IN ('api', 'site')"] : [];
  return `SELECT blob1 AS path, SUM(_sample_interval) AS requests FROM ${DATASET} ${requestWhere(scope, assetsOnly)} GROUP BY path ORDER BY requests DESC LIMIT ${Math.trunc(limit)}`;
}

/** Requests and bytes per UTC day. */
export function dailySql(scope) {
  return `SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, SUM(_sample_interval) AS requests, SUM(_sample_interval * double2) AS bytes FROM ${DATASET} ${requestWhere(scope)} GROUP BY day ORDER BY day`;
}

/** The last `days` UTC dates, newest first, as YYYY-MM-DD. */
export function utcDates(days, now = new Date()) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}
