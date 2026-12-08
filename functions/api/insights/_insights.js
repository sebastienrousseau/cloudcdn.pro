// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * What every /api/insights/* read shares: who is asking and which
 * tenants they may see, the per-IP limit, the `days` window, and turning
 * an Analytics Engine failure into a 502 or 503 problem.
 *
 * AccountKey, AccessKey and legacy admin tokens see every tenant (or the
 * one `zone` names). An account API key with `insights:read` sees only
 * its own zones; naming a zone it does not own is a 404, so the answer
 * reveals nothing about other accounts.
 */
import { authenticateAny, checkRateLimit, errorResponse, rateLimitHeaders, CORS_JSON } from '../_shared.js';
import { authenticateWithScope } from '../tokens.js';
import { accountStorageSlugs } from '../storage/_auth.js';
import { AnalyticsError, isTenantSlug } from '../_analytics_sql.js';

const UNAUTHORIZED = 'Authentication required. Provide a valid API key in the request header. Use "AccessKey" for storage and asset operations, or "AccountKey" for zone management and analytics, or an account API key with the insights:read scope.';

function unauthorized() {
  return new Response(JSON.stringify({ HttpCode: 401, Message: UNAUTHORIZED }), { status: 401, headers: CORS_JSON });
}

async function accountTenants(env, principal, zone) {
  const owned = await accountStorageSlugs(env, principal);
  if (zone && !owned.has(zone)) {
    return { error: errorResponse(404, 'ZoneNotFound', `No zone "${zone}" on this account.`, { target: 'zone' }) };
  }
  return { tenants: zone ? [zone] : [...owned].sort() };
}

/**
 * The tenants this caller may read: { tenants: string[] | null } (null
 * means all), or { error: Response }.
 */
export async function insightsTenants(request, env, zone) {
  const principal = await authenticateWithScope(request, env, 'insights:read', () => authenticateAny(request, env));
  if (!principal) return { error: unauthorized() };
  if (zone && !isTenantSlug(zone)) {
    return { error: errorResponse(400, 'InvalidZone', 'zone must be a zone slug: lowercase letters, digits and hyphens.', { target: 'zone' }) };
  }
  if (principal.kind === 'account') return accountTenants(env, principal, zone);
  return { tenants: zone ? [zone] : null };
}

/** `days` from the query, clamped to 1..max (default 7). */
export function readDays(url, max = 90) {
  const n = parseInt(url.searchParams.get('days') || '7', 10);
  return Math.min(Math.max(Number.isFinite(n) ? n : 7, 1), max);
}

function analyticsProblem(err) {
  if (err instanceof AnalyticsError) return errorResponse(err.status, err.code, err.message);
  throw err;
}

/**
 * Run an insights read. `build({ env, url, scope })` returns the body;
 * scope is { days, tenants, zone }.
 */
export async function insightsResponse(context, { cacheHeaders, maxDays = 90, build }) {
  const { request, env } = context;
  const url = new URL(request.url);
  const zone = url.searchParams.get('zone') || '';
  const access = await insightsTenants(request, env, zone);
  if (access.error) return access.error;

  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const rl = await checkRateLimit(env, `rl:insights:${ip}`, 200, 60);
  if (!rl.allowed) {
    return errorResponse(429, 'TooManyRequests', 'Rate limit exceeded. Maximum 200 requests per minute.', { retryAfter: '60', limit: rl.limit });
  }

  const scope = { days: readDays(url, maxDays), tenants: access.tenants, zone };
  try {
    const body = await build({ env, url, scope });
    if (body instanceof Response) return body;
    return new Response(JSON.stringify(body), { headers: { ...cacheHeaders, ...rateLimitHeaders(rl) } });
  } catch (err) {
    return analyticsProblem(err);
  }
}

export async function insightsOptions() {
  return new Response(null, {
    status: 204,
    headers: { ...CORS_JSON, 'Access-Control-Allow-Headers': 'AccountKey, AccessKey, Authorization', 'Access-Control-Max-Age': '86400' },
  });
}
