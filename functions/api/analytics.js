// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Edge analytics tracking and reporting endpoint.
 *
 * GET /api/analytics?days=7  — reporting (AccountKey or ANALYTICS_KEY)
 *
 * Per-request counting happens in Analytics Engine (recordMetric in the
 * root middleware); this report reads it back through the SQL API. The
 * edge does not see Cloudflare's cache result, so `cache` stays empty.
 */

import { legacyErrorJson, checkRateLimit, authenticateAccount } from './_shared.js';
import { safeEqual } from './_secrets.js';
import { withDeprecation } from './_deprecation.js';
import {
  AnalyticsError, DATASET, requestWhere, dailySql, runAnalyticsSql, num, utcDates,
} from './_analytics_sql.js';

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Content-Type": "application/json",
};


function formatBytes(bytes) {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${units[i]}`;
}

/**
 * ANALYTICS_KEY in x-api-key, or the AccountKey. A configured
 * ANALYTICS_KEY is a gate of its own: without an ACCOUNT_KEY to check,
 * the development-mode allowance in authenticateAccount does not apply.
 */
function analyticsAuthorized(request, env) {
  if (safeEqual(request.headers.get("x-api-key"), env.ANALYTICS_KEY)) return true;
  if (env.ANALYTICS_KEY && !env.ACCOUNT_KEY) return false;
  return authenticateAccount(request, env);
}

const DAY = "toStartOfInterval(timestamp, INTERVAL '1' DAY)";

export function reportSql(scope) {
  return {
    daily: dailySql(scope),
    geo: `SELECT ${DAY} AS day, blob5 AS country, SUM(_sample_interval) AS requests FROM ${DATASET} ${requestWhere(scope)} GROUP BY day, country`,
    top: `SELECT ${DAY} AS day, blob1 AS path, SUM(_sample_interval) AS requests FROM ${DATASET} ${requestWhere(scope, ["index1 NOT IN ('api', 'site')"])} GROUP BY day, path ORDER BY requests DESC LIMIT 500`,
  };
}

function bucket(rows, key) {
  const out = new Map();
  for (const row of rows) {
    const day = String(row.day).slice(0, 10);
    const map = out.get(day) || {};
    if (row[key]) map[row[key]] = num(row.requests);
    out.set(day, map);
  }
  return out;
}

/** One entry per day, newest first, in the long-standing report shape. */
export function shapeReport({ daily, geo, top }, dates) {
  const byDay = new Map(daily.map((r) => [String(r.day).slice(0, 10), r]));
  const geoByDay = bucket(geo, "country");
  const topByDay = bucket(top, "path");
  return dates.map((date) => {
    const bytes = num(byDay.get(date)?.bytes);
    return {
      date,
      hits: num(byDay.get(date)?.requests),
      bandwidth: { bytes, human: formatBytes(bytes) },
      top_assets: topByDay.get(date) || {},
      geo: geoByDay.get(date) || {},
      cache: { hit: 0, miss: 0, ratio: "N/A" },
    };
  });
}

async function report(env, days) {
  const scope = { days, tenants: null };
  const sql = reportSql(scope);
  const [daily, geo, top] = await Promise.all([
    runAnalyticsSql(env, sql.daily), runAnalyticsSql(env, sql.geo), runAnalyticsSql(env, sql.top),
  ]);
  return shapeReport({ daily, geo, top }, utcDates(days));
}

/**
 * GET /api/analytics?days=7
 */
export async function onRequestGet(context) {
  const { env, request } = context;

  // Rate limit: 100 req/min per IP. Dispatched through checkRateLimit
  // which prefers RateLimiterDO (atomic + free of the KV write quota)
  // and falls back to the legacy KV path when the DO is unavailable.
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const rl = await checkRateLimit(env, `rl:analytics:${ip}`, 100, 60);
  if (!rl.allowed) {
    return legacyErrorJson(429, "Rate limit exceeded", { limit: 100, retryAfter: 60 });
  }
  const rlHeaders = rl.limit !== undefined ? {
    "X-RateLimit-Limit": String(rl.limit),
    "X-RateLimit-Remaining": String(rl.remaining ?? 0),
  } : {};

  if (!analyticsAuthorized(request, env)) {
    return legacyErrorJson(401, "Unauthorized");
  }

  const url = new URL(request.url);
  const days = Math.min(Math.max(parseInt(url.searchParams.get("days") || "7", 10), 1), 30);
  try {
    const data = await report(env, days);
    return new Response(JSON.stringify({ days, data }, null, 2), {
      headers: { ...CORS_HEADERS, ...rlHeaders },
    });
  } catch (err) {
    if (err instanceof AnalyticsError) return legacyErrorJson(err.status, err.message);
    throw err;
  }
}

/**
 * POST /api/analytics — deprecated, accepted and discarded.
 *
 * It took unauthenticated writes into KV, sharing the daily write quota
 * with login and token state. Per-request counting now happens in
 * Analytics Engine, so the body is ignored. The response is unchanged
 * for the 90-day notice docs/POLICIES.md requires, announced with RFC
 * 9745 Deprecation and RFC 8594 Sunset headers.
 */
export const ANALYTICS_POST_NOTICE = Object.freeze({
  deprecatedAt: '2026-12-08T00:00:00Z',
  sunset: '2027-03-08T00:00:00Z',
});

export async function onRequestPost() {
  const res = new Response(JSON.stringify({ ok: true, deprecated: true }), { headers: CORS_HEADERS });
  return withDeprecation(res, ANALYTICS_POST_NOTICE);
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS_HEADERS,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, x-api-key",
      "Access-Control-Max-Age": "86400",
    },
  });
}
