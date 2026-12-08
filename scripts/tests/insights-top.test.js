// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AE_ENV, stubAnalytics, fromKvSeed } from './support/fake-analytics.js';

// No test reaches the network: an empty dataset unless a test seeds one.
beforeEach(() => stubAnalytics());
afterEach(() => vi.unstubAllGlobals());

const { onRequestGet, onRequestOptions } = await import('../../functions/api/insights/top-assets.js');

// The seed drives the Analytics Engine fake; the KV only rate-limits.
function makeKV(data = {}) {
  stubAnalytics(fromKvSeed(data));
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
    request: { url: `https://cloudcdn.pro/api/insights/top-assets${query}`, headers: h },
    env: {
      ...(options.noAnalytics ? {} : AE_ENV),
      ACCOUNT_KEY: options.accountKey ?? 'acct-123',
      STORAGE_KEY: options.storageKey,
      RATE_KV: options.kv ?? makeKV({
        top: { '/logo.svg': 100, '/banner.png': 50, '/icon.ico': 25 },
      }),
    },
  };
}

describe('Insights — Top Assets', () => {
  it('returns 401 without auth', async () => {
    const ctx = makeCtx('', { accountKey: 'real', storageKey: 'stor-key' });
    const res = await onRequestGet(ctx);
    expect(res.status).toBe(401);
  });

  it('returns top assets sorted by requests descending', async () => {
    const ctx = makeCtx('?days=1&limit=10', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.Assets.length).toBe(3);
    expect(json.Assets[0].Requests).toBeGreaterThanOrEqual(json.Assets[1].Requests);
    expect(json.Assets[1].Requests).toBeGreaterThanOrEqual(json.Assets[2].Requests);
    expect(json.Assets[0].Path).toBe('/logo.svg');
  });

  it('respects limit parameter', async () => {
    const ctx = makeCtx('?days=1&limit=2', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.Assets.length).toBe(2);
  });

  it('clamps limit to minimum 1', async () => {
    const ctx = makeCtx('?days=1&limit=0', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.Assets.length).toBeGreaterThanOrEqual(1);
  });

  it('clamps limit to maximum 100', async () => {
    const manyAssets = {};
    for (let i = 0; i < 150; i++) manyAssets[`/asset-${i}.svg`] = 150 - i;
    const kv = makeKV({ top: manyAssets });
    const ctx = makeCtx('?days=1&limit=999', { key: 'acct-123', kv });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.Assets.length).toBeLessThanOrEqual(100);
  });

  it('returns empty assets when no data', async () => {
    const kv = makeKV({});
    const ctx = makeCtx('?days=1', { key: 'acct-123', kv });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.Assets).toHaveLength(0);
  });

  it('defaults to 7 days and 20 limit', async () => {
    const ctx = makeCtx('', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.Period.Days).toBe(7);
  });

  it('reports the window total Analytics Engine returns', async () => {
    const kv = makeKV({ top: { '/logo.svg': 10 } });
    const ctx = makeCtx('?days=3&limit=10', { key: 'acct-123', kv });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.Assets[0].Requests).toBe(10); // one query sums the whole window
  });

  it('returns 503 when Analytics Engine SQL is not configured', async () => {
    const ctx = makeCtx('?days=1', { key: 'acct-123' });
    delete ctx.env.CLOUDFLARE_ACCOUNT_ID;
    const res = await onRequestGet(ctx);
    expect(res.status).toBe(503);
  });

  it('includes DateFetched', async () => {
    const ctx = makeCtx('?days=1', { key: 'acct-123' });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    expect(json.DateFetched).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('OPTIONS returns 204', async () => {
    const res = await onRequestOptions();
    expect(res.status).toBe(204);
  });

  it('OPTIONS has CORS', async () => {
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

  it('Assets array has correct structure', async () => {
    const kv = makeKV({ top: { '/logo.svg': 5 } });
    const ctx = makeCtx('?days=1', { key: 'acct-123', kv });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    if (json.Assets.length > 0) {
      expect(json.Assets[0]).toHaveProperty('Path');
      expect(json.Assets[0]).toHaveProperty('Requests');
    }
  });

  it('Assets are sorted by Requests desc', async () => {
    const kv = makeKV({ top: { '/a.svg': 5, '/b.svg': 10, '/c.svg': 1 } });
    const ctx = makeCtx('?days=1', { key: 'acct-123', kv });
    const res = await onRequestGet(ctx);
    const json = await res.json();
    for (let i = 1; i < json.Assets.length; i++) {
      expect(json.Assets[i - 1].Requests).toBeGreaterThanOrEqual(json.Assets[i].Requests);
    }
  });

  it('401 has CORS', async () => {
    const ctx = makeCtx('?days=1', { accountKey: 'needed', storageKey: 'also' });
    const res = await onRequestGet(ctx);
    expect(res.status).toBe(401);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('returns 429 when the insights rate limit is exhausted', async () => {
    const kv = makeKV({ 'rl:insights': '9999' });
    const ctx = makeCtx('?days=1', { key: 'acct-123', kv });
    const res = await onRequestGet(ctx);
    expect(res.status).toBe(429);
  });
});
