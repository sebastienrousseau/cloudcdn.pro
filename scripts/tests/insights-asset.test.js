// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AE_ENV, stubAnalytics } from './support/fake-analytics.js';

const { onRequestGet, onRequestOptions, shapeAsset } = await import('../../functions/api/insights/asset.js');

let ae;
beforeEach(() => { ae = stubAnalytics(); });
afterEach(() => vi.unstubAllGlobals());

function makeKV(store = {}) {
  return {
    get: vi.fn(async (k) => store[k] ?? null),
    put: vi.fn(async () => undefined),
  };
}

function makeCtx({ query = '', accountKey, ip = '203.0.113.1', kv } = {}) {
  const h = new Headers();
  if (accountKey) h.set('AccountKey', accountKey);
  h.set('cf-connecting-ip', ip);
  return {
    request: new Request(`https://cloudcdn.pro/api/insights/asset${query}`, { headers: h }),
    env: {
      ...AE_ENV,
      ACCOUNT_KEY: 'acct-secret',
      STORAGE_KEY: 'storage-secret', // forces fail-closed auth when no key sent
      RATE_KV: kv ?? makeKV(),
    },
  };
}

function dateNDaysAgo(n) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

describe('GET /api/insights/asset', () => {
  describe('auth and validation', () => {
    it('returns 401 without an auth key', async () => {
      const res = await onRequestGet(makeCtx({ query: '?path=/x' }));
      expect(res.status).toBe(401);
    });

    it('returns 400 when path is missing', async () => {
      const res = await onRequestGet(makeCtx({ query: '', accountKey: 'acct-secret' }));
      expect(res.status).toBe(400);
      expect((await res.json()).Message).toContain('path');
    });

    it('returns 400 for an empty path parameter', async () => {
      const res = await onRequestGet(makeCtx({ query: '?path=', accountKey: 'acct-secret' }));
      expect(res.status).toBe(400);
    });

    it('returns 400 for a path > 2048 chars', async () => {
      const big = 'a'.repeat(2100);
      const res = await onRequestGet(makeCtx({ query: `?path=${big}`, accountKey: 'acct-secret' }));
      expect(res.status).toBe(400);
    });

    it('returns 400 for a path containing ..', async () => {
      const res = await onRequestGet(makeCtx({ query: '?path=/etc/..', accountKey: 'acct-secret' }));
      expect(res.status).toBe(400);
    });

    it('returns 400 for a path containing a null byte', async () => {
      const res = await onRequestGet(makeCtx({ query: '?path=/foo' + encodeURIComponent('\0') + 'bar', accountKey: 'acct-secret' }));
      expect(res.status).toBe(400);
    });

    it('returns 400 for a path containing //', async () => {
      const res = await onRequestGet(makeCtx({ query: '?path=//etc', accountKey: 'acct-secret' }));
      expect(res.status).toBe(400);
    });

    it('returns 400 for a path with a quote or backslash, before any query', async () => {
      for (const bad of ["/a'b.svg", '/a%5Cb.svg']) {
        const res = await onRequestGet(makeCtx({ query: `?path=${bad}`, accountKey: 'acct-secret' }));
        expect(res.status).toBe(400);
      }
      expect(ae.calls).toHaveLength(0);
    });

    it('returns 503 when Analytics Engine SQL is not configured', async () => {
      const ctx = makeCtx({ query: '?path=/x', accountKey: 'acct-secret' });
      delete ctx.env.CLOUDFLARE_ACCOUNT_ID;
      const res = await onRequestGet(ctx);
      expect(res.status).toBe(503);
    });

    it('returns 429 when rate limit exhausted', async () => {
      const kv = makeKV({ [`rl:insights:203.0.113.1`]: '9999' });
      const res = await onRequestGet(makeCtx({ query: '?path=/x', accountKey: 'acct-secret', kv }));
      expect(res.status).toBe(429);
    });
  });

  describe('happy path', () => {
    const day = (n) => `${dateNDaysAgo(n)} 00:00:00`;

    it('returns daily totals and errors for a known path', async () => {
      const path = 'clients/akande/v1/logos/logo.svg';
      ae = stubAnalytics(() => [
        { day: day(0), status: '200', requests: '12' },
        { day: day(1), status: '200', requests: '30' },
        { day: day(1), status: '404', requests: '2' },
        { day: day(0), status: '500', requests: 1 },
      ]);
      const res = await onRequestGet(makeCtx({ query: `?path=${path}&days=3`, accountKey: 'acct-secret' }));
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json).toMatchObject({ Path: path, Period: { Days: 3 }, TotalRequests: 45, Errors: { 404: 2, 500: 1 } });
      expect(json.Daily.map((d) => d.Date)).toEqual([dateNDaysAgo(0), dateNDaysAgo(1), dateNDaysAgo(2)]);
      expect(json.Daily[0]).toEqual({ Date: dateNDaysAgo(0), Requests: 13, Errors: { 500: 1 } });
      expect(json.Daily[2]).toEqual({ Date: dateNDaysAgo(2), Requests: 0, Errors: {} });
      expect(json.DateFetched).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });

    it('matches the path with and without a leading slash', async () => {
      await onRequestGet(makeCtx({ query: '?path=clients/a/x.svg', accountKey: 'acct-secret' }));
      await onRequestGet(makeCtx({ query: '?path=/clients/a/x.svg', accountKey: 'acct-secret' }));
      for (const call of ae.calls) expect(call.sql).toContain("blob1 IN ('/clients/a/x.svg', 'clients/a/x.svg')");
    });

    it('returns zeros for a path with no traffic, one day per window day', async () => {
      const json = await (await onRequestGet(makeCtx({ query: '?path=/none&days=2', accountKey: 'acct-secret' }))).json();
      expect(json.TotalRequests).toBe(0);
      expect(json.Errors).toEqual({});
      expect(json.Daily).toHaveLength(2);
    });

    it('clamps days to [1, 90]', async () => {
      const hi = await (await onRequestGet(makeCtx({ query: '?path=/x&days=500', accountKey: 'acct-secret' }))).json();
      const lo = await (await onRequestGet(makeCtx({ query: '?path=/x&days=0', accountKey: 'acct-secret' }))).json();
      const nan = await (await onRequestGet(makeCtx({ query: '?path=/x&days=abc', accountKey: 'acct-secret' }))).json();
      expect([hi.Period.Days, lo.Period.Days, nan.Period.Days]).toEqual([90, 1, 7]);
    });

    it('ignores rows outside the window', () => {
      const shaped = shapeAsset([{ day: '1999-01-01 00:00:00', status: '200', requests: 9 }], ['2026-12-08']);
      expect(shaped.total).toBe(0);
    });

    it("falls back to 'unknown' rate-limit bucket when cf-connecting-ip is absent", async () => {
      const h = new Headers();
      h.set('AccountKey', 'acct-secret');
      // No cf-connecting-ip — forces the `|| 'unknown'` fallback.
      const ctx = {
        request: new Request('https://cloudcdn.pro/api/insights/asset?path=/x&days=1', { headers: h }),
        env: { ...AE_ENV, ACCOUNT_KEY: 'acct-secret', STORAGE_KEY: 'storage-secret', RATE_KV: makeKV() },
      };
      const res = await onRequestGet(ctx);
      expect(res.status).toBe(200);
      expect(ctx.env.RATE_KV.put).toHaveBeenCalledWith('rl:insights:unknown', expect.any(String), expect.any(Object));
    });
  });

  describe('OPTIONS', () => {
    it('returns 204 with CORS preflight headers', async () => {
      const res = await onRequestOptions();
      expect(res.status).toBe(204);
      expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
      expect(res.headers.get('Access-Control-Allow-Headers')).toContain('AccountKey');
      expect(res.headers.get('Access-Control-Max-Age')).toBe('86400');
    });
  });
});
