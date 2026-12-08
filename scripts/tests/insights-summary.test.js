// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AE_ENV, stubAnalytics } from './support/fake-analytics.js';

const { onRequestGet, onRequestOptions, summarise } = await import('../../functions/api/insights/summary.js');

const COUNTRY_ROWS = [
  { country: 'US', requests: '100', bytes: '4194304' },
  { country: 'GB', requests: '50', bytes: '1048576' },
  { country: '', requests: '5', bytes: '0' },
];
let ae;
beforeEach(() => { ae = stubAnalytics(() => COUNTRY_ROWS); });
afterEach(() => vi.unstubAllGlobals());

function makeKV(data = {}) {
  return {
    get: vi.fn().mockImplementation(key => {
      for (const [pattern, val] of Object.entries(data)) {
        if (key.includes(pattern)) return Promise.resolve(typeof val === 'string' ? val : JSON.stringify(val));
      }
      return Promise.resolve(null);
    }),
    put: vi.fn().mockResolvedValue(undefined),
  };
}

function makeCtx(query = '', options = {}) {
  const h = new Headers();
  if (options.key) h.set('AccountKey', options.key);
  if (options.accessKey) h.set('AccessKey', options.accessKey);
  return {
    request: { url: `https://cloudcdn.pro/api/insights/summary${query}`, headers: h },
    env: {
      ...(options.noAnalytics ? {} : AE_ENV),
      ACCOUNT_KEY: options.accountKey ?? 'acct-123',
      STORAGE_KEY: options.storageKey,
      RATE_KV: options.kv ?? makeKV(),
    },
  };
}

describe('Insights — Summary', () => {
  it('returns 401 without auth when configured', async () => {
    const ctx = makeCtx('', { accountKey: 'real', storageKey: 'stor-key' });
    const res = await onRequestGet(ctx);
    expect(res.status).toBe(401);
  });

  it('returns summary stats with all fields', async () => {
    const ctx = makeCtx('?days=3', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.Period.Days).toBe(3);
    expect(json.TotalRequests).toBeGreaterThanOrEqual(0);
    expect(json.TotalBandwidth).toBeDefined();
    expect(json.TotalBandwidthBytes).toBeGreaterThanOrEqual(0);
    expect(json.UniqueCountries).toBeGreaterThanOrEqual(0);
    expect(json.DateFetched).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('filters by zone when specified', async () => {
    const ctx = makeCtx('?days=1&zone=akande', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.Period.Zone).toBe('akande');
    expect(ae.calls[0].sql).toContain("index1 IN ('akande')");
  });

  it('sums the Analytics Engine rows, weighted, for the window', async () => {
    const res = await onRequestGet(makeCtx('?days=3', { key: 'acct-123' }));
    const json = await res.json();
    expect(json).toMatchObject({ TotalRequests: 155, TotalBandwidthBytes: 5242880, TotalBandwidth: '5.0 MB', UniqueCountries: 2, CacheHitRate: 'N/A' });
    const { sql, url, headers } = ae.calls[0];
    expect(url).toBe('https://api.cloudflare.com/client/v4/accounts/cf-account/analytics_engine/sql');
    expect(headers.Authorization).toBe('Bearer ae-token');
    expect(sql).toContain("blob6 = 'request'");
    expect(sql).toContain("INTERVAL '3' DAY");
    expect(sql).toContain('SUM(_sample_interval)');
    expect(sql).not.toContain('index1 IN');
  });

  it('rejects a zone that is not a slug before querying', async () => {
    const res = await onRequestGet(makeCtx("?zone=a'b", { key: 'acct-123' }));
    expect(res.status).toBe(400);
    expect(ae.calls).toHaveLength(0);
  });

  it('summarise counts only named countries', () => {
    expect(summarise([{ country: '', requests: 2, bytes: 1 }, { country: 'FR', requests: '3', bytes: 'x' }])).toEqual({ requests: 5, bytes: 1, countries: 1 });
  });

  it('returns "all" zone when no filter', async () => {
    const ctx = makeCtx('?days=1', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.Period.Zone).toBe('all');
  });

  it('formats bandwidth as human-readable string', async () => {
    const ctx = makeCtx('?days=1', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(typeof json.TotalBandwidth).toBe('string');
  });

  it('reports N/A for the cache hit rate, which the edge cannot see', async () => {
    const res = await onRequestGet(makeCtx('?days=1', { key: 'acct-123' }));
    expect((await res.json()).CacheHitRate).toBe('N/A');
  });

  it('clamps days=0 to at least 1', async () => {
    const ctx = makeCtx('?days=0', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.Period.Days).toBeGreaterThanOrEqual(1);
  });

  it('clamps days=100 to at most 90', async () => {
    const ctx = makeCtx('?days=100', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.Period.Days).toBeLessThanOrEqual(90);
  });

  it('returns 503 when Analytics Engine SQL is not configured', async () => {
    const res = await onRequestGet(makeCtx('', { key: 'acct-123', noAnalytics: true }));
    expect(res.status).toBe(503);
    expect((await res.json()).error.code).toBe('AnalyticsUnavailable');
    expect(ae.calls).toHaveLength(0);
  });

  it('returns 502 when the query fails', async () => {
    ae = stubAnalytics(() => new Response('boom', { status: 500 }));
    const res = await onRequestGet(makeCtx('', { key: 'acct-123' }));
    expect(res.status).toBe(502);
    expect((await res.json()).error.code).toBe('AnalyticsQueryFailed');
  });

  it('accepts AccessKey for auth', async () => {
    const ctx = makeCtx('?days=1', { accessKey: 'stor-key', storageKey: 'stor-key' });
    const res = await onRequestGet(ctx);
    expect(res.status).toBe(200);
  });

  it('OPTIONS returns 204', async () => {
    const res = await onRequestOptions();
    expect(res.status).toBe(204);
  });

  it('OPTIONS has CORS headers', async () => {
    const res = await onRequestOptions();
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('GET has Content-Type JSON', async () => {
    const ctx = makeCtx('?days=1', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    expect(res.headers.get('Content-Type')).toContain('application/json');
  });

  it('GET has CORS header', async () => {
    const ctx = makeCtx('?days=1', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('includes DateFetched in response', async () => {
    const ctx = makeCtx('?days=1', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.DateFetched).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('includes TotalBandwidth field', async () => {
    const ctx = makeCtx('?days=1', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json).toHaveProperty('TotalBandwidth');
  });

  it('includes CacheHitRate field', async () => {
    const ctx = makeCtx('?days=1', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json).toHaveProperty('CacheHitRate');
  });

  it('401 response has CORS', async () => {
    const ctx = makeCtx('?days=1', { accountKey: 'needed', storageKey: 'also' });
    const res = await onRequestGet(ctx);
    expect(res.status).toBe(401);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('defaults to 7 days when no param', async () => {
    const ctx = makeCtx('', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.Period.Days).toBe(7);
  });

  it('returns 429 when the insights rate limit is exhausted', async () => {
    const kv = makeKV({ 'rl:insights': '9999' });
    const ctx = makeCtx('?days=1', { key: 'acct-123', kv });
    const res = await onRequestGet(ctx);
    expect(res.status).toBe(429);
  });
});
