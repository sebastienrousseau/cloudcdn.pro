// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Core API — Edge Statistics.
 *
 * GET /api/core/statistics?days=7&zone=akande
 *
 * Requests, bandwidth, top assets and countries from Analytics Engine,
 * optionally for one zone. The edge does not see Cloudflare's cache
 * result for these requests, so the cache fields stay 0 and "N/A".
 *
 * Auth: AccountKey header (env.ACCOUNT_KEY).
 */

import { checkRateLimit, errorResponse, rateLimitHeaders, formatBytes, authenticateAccount as authenticate } from '../_shared.js';
import {
  AnalyticsError, isTenantSlug, runAnalyticsSql, countriesSql, topPathsSql, dailySql, num, utcDates,
} from '../_analytics_sql.js';
import { readDays } from '../insights/_insights.js';
import { summarise } from '../insights/summary.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'AccountKey',
  'Content-Type': 'application/json',
};

export function shapeDaily(rows, dates) {
  const byDay = new Map(rows.map((r) => [String(r.day).slice(0, 10), r]));
  return dates.map((date) => {
    const row = byDay.get(date);
    const bytes = num(row?.bytes);
    return { Date: date, TotalRequests: num(row?.requests), Bandwidth: bytes, BandwidthHuman: formatBytes(bytes), CacheHit: 0, CacheMiss: 0 };
  }).reverse();
}

async function statistics(env, scope) {
  const [daily, countries, top] = await Promise.all([
    runAnalyticsSql(env, dailySql(scope)),
    runAnalyticsSql(env, countriesSql(scope)),
    runAnalyticsSql(env, topPathsSql(scope, 50)),
  ]);
  const totals = summarise(countries);
  return {
    Period: { Days: scope.days, Zone: scope.zone || 'all' },
    Summary: {
      TotalRequests: totals.requests,
      TotalBandwidth: totals.bytes,
      TotalBandwidthHuman: formatBytes(totals.bytes),
      CacheHitRate: 'N/A',
      UniqueCountries: totals.countries,
    },
    Daily: shapeDaily(daily, utcDates(scope.days)),
    TopAssets: top.map((r) => ({ Path: r.path, Requests: num(r.requests) })),
    GeoDistribution: countries.filter((r) => r.country).map((r) => ({ CountryCode: r.country, Requests: num(r.requests) })),
  };
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!authenticate(request, env)) {
    return new Response(JSON.stringify({ HttpCode: 401, Message: 'Authentication required. Provide a valid API key in the request header. Use "AccessKey" for storage and asset operations, or "AccountKey" for zone management and analytics.' }), { status: 401, headers: CORS });
  }

  // Rate limit: 60 req/minute per IP
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const rl = await checkRateLimit(env, `rl:stats:${ip}`, 60, 60);
  if (!rl.allowed) {
    return errorResponse(429, 'TooManyRequests', 'Rate limit exceeded for statistics endpoint. Maximum 60 requests per minute per IP address. Wait before retrying.', { retryAfter: '60', limit: rl.limit });
  }

  const url = new URL(request.url);
  const zone = url.searchParams.get('zone') || '';
  if (zone && !isTenantSlug(zone)) {
    return errorResponse(400, 'InvalidZone', 'zone must be a zone slug: lowercase letters, digits and hyphens.', { target: 'zone' });
  }
  const scope = { days: readDays(url), tenants: zone ? [zone] : null, zone };
  try {
    const body = await statistics(env, scope);
    return new Response(JSON.stringify(body, null, 2), { headers: { ...CORS, ...rateLimitHeaders(rl) } });
  } catch (err) {
    if (err instanceof AnalyticsError) return errorResponse(err.status, err.code, err.message);
    throw err;
  }
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { ...CORS, 'Access-Control-Max-Age': '86400' } });
}
