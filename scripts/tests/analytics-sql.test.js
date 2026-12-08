// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// The Analytics Engine read path (D-13): the SQL client, the per-account
// scope of /api/insights/*, the tenant each request is counted under,
// and the month-to-date spend read.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AE_ENV, stubAnalytics } from './support/fake-analytics.js';

const principal = { value: null };
const owned = { value: new Set() };
vi.mock('../../functions/api/tokens.js', async (orig) => ({
  ...(await orig()),
  authenticateWithScope: vi.fn(async (_req, _env, scope, fallback) => {
    if (principal.value) return { ...principal.value, scope };
    return (await fallback()) ? { kind: 'admin' } : null;
  }),
}));
vi.mock('../../functions/api/storage/_auth.js', async (orig) => ({
  ...(await orig()),
  accountStorageSlugs: vi.fn(async () => owned.value),
}));

const sql = await import('../../functions/api/_analytics_sql.js');
const { insightsTenants, insightsResponse, readDays } = await import('../../functions/api/insights/_insights.js');
const summary = await import('../../functions/api/insights/summary.js');
const errors = await import('../../functions/api/insights/errors.js');
const { requestTenant } = await import('../../functions/_middleware.js');
const { currentMonthUsageUsd } = await import('../../functions/api/account/_quota.js');
const statistics = await import('../../functions/api/core/statistics.js');
const analytics = await import('../../functions/api/analytics.js');

let ae;
beforeEach(() => { ae = stubAnalytics(); principal.value = null; owned.value = new Set(); });
afterEach(() => vi.unstubAllGlobals());

const kv = () => ({ get: vi.fn().mockResolvedValue(null), put: vi.fn().mockResolvedValue(undefined) });
const ctx = (query, headers = {}, env = {}) => ({
  request: new Request(`https://cloudcdn.pro/api/insights/summary${query}`, { headers }),
  env: { ...AE_ENV, ACCOUNT_KEY: 'acct', RATE_KV: kv(), ...env },
});

describe('runAnalyticsSql', () => {
  it('posts the query with FORMAT JSON and the bearer token, and returns data', async () => {
    ae = stubAnalytics(() => [{ n: '1' }]);
    expect(await sql.runAnalyticsSql(AE_ENV, 'SELECT 1')).toEqual([{ n: '1' }]);
    expect(ae.calls[0]).toMatchObject({ method: 'POST', sql: 'SELECT 1 FORMAT JSON', headers: { Authorization: 'Bearer ae-token' } });
  });

  it('falls back to CLOUDFLARE_API_TOKEN, and is unconfigured without an account id', async () => {
    await sql.runAnalyticsSql({ CLOUDFLARE_ACCOUNT_ID: 'a', CLOUDFLARE_API_TOKEN: 'cf' }, 'SELECT 1');
    expect(ae.calls[0].headers.Authorization).toBe('Bearer cf');
    expect(sql.analyticsConfigured({ ANALYTICS_API_TOKEN: 't' })).toBe(false);
    await expect(sql.runAnalyticsSql({}, 'SELECT 1')).rejects.toMatchObject({ status: 503, code: 'AnalyticsUnavailable' });
  });

  it('turns a failed, unreachable or malformed answer into a 502', async () => {
    stubAnalytics(() => new Response('denied', { status: 403 }));
    await expect(sql.runAnalyticsSql(AE_ENV, 'Q')).rejects.toMatchObject({ status: 502, message: expect.stringContaining('403: denied') });
    stubAnalytics(() => new Response('', { status: 500 }));
    await expect(sql.runAnalyticsSql(AE_ENV, 'Q')).rejects.toMatchObject({ message: 'Analytics Engine answered 500' });
    stubAnalytics(() => new Response('not json', { status: 200 }));
    await expect(sql.runAnalyticsSql(AE_ENV, 'Q')).rejects.toMatchObject({ status: 502, code: 'AnalyticsQueryFailed' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('timeout')));
    await expect(sql.runAnalyticsSql(AE_ENV, 'Q')).rejects.toMatchObject({ status: 502, message: expect.stringContaining('timeout') });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue('down'));
    await expect(sql.runAnalyticsSql(AE_ENV, 'Q')).rejects.toMatchObject({ message: expect.stringContaining('down') });
  });

  it('skips the query for an account with no tenants', async () => {
    expect(await sql.queryScoped(AE_ENV, { days: 1, tenants: [] }, 'Q')).toEqual([]);
    expect(ae.calls).toHaveLength(0);
  });
});

describe('SQL building', () => {
  it('escapes string literals', () => {
    expect(sql.sqlString("a'b\\c")).toBe("'a\\'b\\\\c'");
  });

  it('scopes request rows by kind, window and tenant', () => {
    expect(sql.requestWhere({ days: 7.9, tenants: null })).toBe("WHERE blob6 = 'request' AND timestamp > NOW() - INTERVAL '7' DAY");
    expect(sql.requestWhere({ days: 1, tenants: ['a', 'b'] }, ['x = 1'])).toBe("WHERE blob6 = 'request' AND timestamp > NOW() - INTERVAL '1' DAY AND index1 IN ('a', 'b') AND x = 1");
  });

  it('leaves the API and site pages out of top assets only when unscoped', () => {
    expect(sql.topPathsSql({ days: 1, tenants: null }, 5)).toContain("index1 NOT IN ('api', 'site')");
    expect(sql.topPathsSql({ days: 1, tenants: ['a'] }, 5)).not.toContain('NOT IN');
  });

  it('reads numbers and dates', () => {
    expect([sql.num('12'), sql.num(undefined), sql.num('x')]).toEqual([12, 0, 0]);
    expect(sql.utcDates(3, new Date('2026-03-01T12:00:00Z'))).toEqual(['2026-03-01', '2026-02-28', '2026-02-27']);
    expect(sql.isTenantSlug('akande')).toBe(true);
    expect(sql.isTenantSlug('Akande')).toBe(false);
    expect(sql.isTenantSlug(7)).toBe(false);
  });
});

describe('insights scope', () => {
  const req = (headers = {}) => new Request('https://cloudcdn.pro/api/insights/summary', { headers });

  it('gives an admin key every tenant, or the named zone', async () => {
    const env = { ACCOUNT_KEY: 'acct' };
    expect(await insightsTenants(req({ AccountKey: 'acct' }), env, '')).toEqual({ tenants: null });
    expect(await insightsTenants(req({ AccountKey: 'acct' }), env, 'akande')).toEqual({ tenants: ['akande'] });
  });

  it('limits an account key to its own zones, sorted', async () => {
    principal.value = { kind: 'account', accountId: 'acc_1' };
    owned.value = new Set(['zeta', 'alpha']);
    expect(await insightsTenants(req(), {}, '')).toEqual({ tenants: ['alpha', 'zeta'] });
    expect(await insightsTenants(req(), {}, 'zeta')).toEqual({ tenants: ['zeta'] });
  });

  it("answers 404 for another account's zone, and 400 for a malformed one", async () => {
    principal.value = { kind: 'account', accountId: 'acc_1' };
    owned.value = new Set(['mine']);
    const other = await insightsTenants(req(), {}, 'theirs');
    expect(other.error.status).toBe(404);
    expect((await other.error.json()).error.code).toBe('ZoneNotFound');
    expect((await insightsTenants(req(), {}, 'NOT_A_SLUG')).error.status).toBe(400);
  });

  it('refuses a caller with no credentials', async () => {
    const res = (await insightsTenants(req(), { ACCOUNT_KEY: 'acct', STRICT_AUTH: '1' }, '')).error;
    expect(res.status).toBe(401);
    expect((await res.json()).Message).toContain('insights:read');
  });

  it('queries only the account tenants, and nothing for an account with none', async () => {
    principal.value = { kind: 'account', accountId: 'acc_1' };
    owned.value = new Set(['mine']);
    await summary.onRequestGet(ctx('?days=2'));
    expect(ae.calls[0].sql).toContain("index1 IN ('mine')");
    owned.value = new Set();
    const json = await (await summary.onRequestGet(ctx(''))).json();
    expect(json.TotalRequests).toBe(0);
    expect(ae.calls).toHaveLength(1);
  });

  it('passes a handler Response through and rethrows non-analytics errors', async () => {
    const env = { ACCOUNT_KEY: 'acct', RATE_KV: kv() };
    const request = new Request('https://cloudcdn.pro/api/insights/x', { headers: { AccountKey: 'acct' } });
    const own = new Response('x', { status: 418 });
    expect(await insightsResponse({ request, env }, { build: async () => own })).toBe(own);
    await expect(insightsResponse({ request, env }, { build: async () => { throw new TypeError('bug'); } })).rejects.toThrow('bug');
    expect(readDays(new URL('https://x/?days=abc'))).toBe(7);
  });
});

describe('errors insight', () => {
  it('keeps exact totals and at most ten top paths per status', () => {
    const paths = Array.from({ length: 12 }, (_, i) => ({ status: '404', path: `/p${i}`, requests: 12 - i }));
    const [e] = errors.shapeErrors([{ status: '404', requests: '500' }, { status: '410', requests: 1 }], paths);
    expect(e).toMatchObject({ StatusCode: 404, Count: 500 });
    expect(e.TopPaths).toHaveLength(10);
    const sqls = errors.errorsSql({ days: 1, tenants: null });
    expect(sqls.totals).toContain("blob2 >= '400'");
    expect(sqls.paths).toContain('LIMIT 500');
  });
});

describe('requestTenant', () => {
  const res = (tag) => new Response('', { headers: tag ? { 'Cache-Tag': tag } : {} });

  it('counts an asset under its project, from the Cache-Tag', () => {
    expect(requestTenant('/akande/v1/logo.svg', res('project-akande, type-logos, format-svg, all-assets'))).toBe('akande');
    expect(requestTenant('/x.svg', res('type-logos, project-shokunin'))).toBe('shokunin');
  });

  it('counts everything else as api or site, never the raw path', () => {
    expect(requestTenant('/api/health', res())).toBe('api');
    expect(requestTenant('/random-1234/x', res())).toBe('site');
    expect(requestTenant('/x', res('project-Bad_Slug'))).toBe('site');
  });
});

describe('month-to-date spend', () => {
  it('reads weighted usage rows for the account and caches the result', async () => {
    ae = stubAnalytics(() => [{ usd: '1.25' }]);
    const RATE_KV = kv();
    expect(await currentMonthUsageUsd({ ...AE_ENV, RATE_KV }, "acc_1'x")).toBe(1.25);
    expect(ae.calls[0].sql).toContain("index1 = 'acc_1\\'x'");
    expect(ae.calls[0].sql).toContain('SUM(_sample_interval * double1)');
    expect(ae.calls[0].sql).toContain("blob6 != 'request'");
    expect(RATE_KV.put).toHaveBeenCalledWith(expect.stringMatching(/^usage:acc_1'x:/), '1.25', expect.any(Object));
  });

  it('still answers when caching the usage fails', async () => {
    stubAnalytics(() => [{ usd: 2 }]);
    const RATE_KV = { get: vi.fn().mockResolvedValue(null), put: vi.fn().mockRejectedValue(new Error('quota')) };
    expect(await currentMonthUsageUsd({ ...AE_ENV, RATE_KV }, 'acc_1')).toBe(2);
  });

  it('counts no usage when the query fails or nothing is configured', async () => {
    stubAnalytics(() => new Response('', { status: 500 }));
    expect(await currentMonthUsageUsd({ ...AE_ENV }, 'acc_1')).toBe(0);
    expect(await currentMonthUsageUsd({}, 'acc_1')).toBe(0);
  });
});

describe('a bug is not reported as an analytics outage', () => {
  // A row the shaping code cannot read is a programming error: it must
  // surface, not turn into a 502 that blames Analytics Engine.
  beforeEach(() => { ae = stubAnalytics(() => [null]); });

  it('statistics rethrows', async () => {
    const request = new Request('https://cloudcdn.pro/api/core/statistics', { headers: { AccountKey: 'acct' } });
    await expect(statistics.onRequestGet({ request, env: { ...AE_ENV, ACCOUNT_KEY: 'acct', RATE_KV: kv() } })).rejects.toThrow(TypeError);
  });

  it('the analytics report rethrows', async () => {
    const request = new Request('https://cloudcdn.pro/api/analytics', { headers: { 'x-api-key': 'k' } });
    await expect(analytics.onRequestGet({ request, env: { ...AE_ENV, ANALYTICS_KEY: 'k', RATE_KV: kv() } })).rejects.toThrow(TypeError);
  });
});
