// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Edge analytics tracking and reporting endpoint.
 *
 * GET /api/analytics?days=7  — reporting (AccountKey or ANALYTICS_KEY)
 *
 * Per-request counting moved to Analytics Engine (recordMetric in the
 * root middleware); the KV counters read here are no longer written and
 * will be replaced by an Analytics Engine query.
 */

import { legacyErrorJson, checkRateLimit, authenticateAccount } from './_shared.js';
import { safeEqual } from './_secrets.js';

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
 * Increment a numeric counter stored in KV.
 * KV doesn't have atomic increment, so we read-then-write.
 */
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

/**
 * GET /api/analytics?days=7
 */
export async function onRequestGet(context) {
  const { env, request } = context;

  // Rate limit: 100 req/min per IP. Dispatched through checkRateLimit
  // which prefers RateLimiterDO (atomic + free of the KV write quota)
  // and falls back to the legacy KV path when the DO is unavailable.
  // The fail-open default in checkRateLimit (returns { allowed: true }
  // when neither store is wired) preserves the previous behaviour for
  // local dev.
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
  const kv = env.RATE_KV;

  const results = [];

  for (let i = 0; i < days; i++) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    const date = d.toISOString().slice(0, 10);

    const [hits, bandwidth, topRaw, geoRaw, cacheRaw] = await Promise.all([
      kv.get(`analytics:hits:${date}`),
      kv.get(`analytics:bandwidth:${date}`),
      kv.get(`analytics:top:${date}`),
      kv.get(`analytics:geo:${date}`),
      kv.get(`analytics:cache:${date}`),
    ]);

    const bandwidthBytes = parseInt(bandwidth || "0", 10);
    const cache = cacheRaw ? JSON.parse(cacheRaw) : { hit: 0, miss: 0 };
    const cacheTotal = (cache.hit || 0) + (cache.miss || 0);

    results.push({
      date,
      hits: parseInt(hits || "0", 10),
      bandwidth: {
        bytes: bandwidthBytes,
        human: formatBytes(bandwidthBytes),
      },
      top_assets: topRaw ? JSON.parse(topRaw) : {},
      geo: geoRaw ? JSON.parse(geoRaw) : {},
      cache: {
        ...cache,
        ratio: cacheTotal > 0 ? `${((cache.hit || 0) / cacheTotal * 100).toFixed(1)}%` : "N/A",
      },
    });
  }

  return new Response(JSON.stringify({ days, data: results }, null, 2), {
    headers: { ...CORS_HEADERS, ...rlHeaders },
  });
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
export const ANALYTICS_POST_DEPRECATED_AT = '2026-12-08T00:00:00Z';
export const ANALYTICS_POST_SUNSET = 'Mon, 08 Mar 2027 00:00:00 GMT';

export async function onRequestPost() {
  return new Response(JSON.stringify({ ok: true, deprecated: true }), {
    headers: {
      ...CORS_HEADERS,
      Deprecation: `@${Date.parse(ANALYTICS_POST_DEPRECATED_AT) / 1000}`,
      Sunset: ANALYTICS_POST_SUNSET,
    },
  });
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
