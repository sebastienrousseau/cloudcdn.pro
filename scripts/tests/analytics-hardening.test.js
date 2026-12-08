// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Asset requests must not write KV (the Free plan allows 1,000 writes a
// day, shared with login and token state), and /api/analytics must not
// be readable or writable without credentials.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AE_ENV, stubAnalytics } from './support/fake-analytics.js';
import { onRequest } from '../../functions/_middleware.js';
import * as analytics from '../../functions/api/analytics.js';

function assetContext(path, status = 200) {
  const waits = [];
  const metrics = [];
  return {
    waits,
    metrics,
    ctx: {
      request: { url: `https://cloudcdn.pro${path}`, headers: new Headers({ 'content-length': '0' }), cf: { country: 'FR' } },
      env: {
        RATE_KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn() },
        ASSETS: { fetch: vi.fn().mockResolvedValue(new Response('x', { status })) },
        METRICS: { writeDataPoint: (p) => metrics.push(p) },
      },
      next: vi.fn().mockResolvedValue(new Response('abcd', { status, headers: { 'content-length': '4' } })),
      waitUntil: (p) => waits.push(p),
    },
  };
}

describe('asset analytics', () => {
  it.each([200, 404])('a %s asset response writes nothing to KV', async (status) => {
    const { ctx, waits } = assetContext('/stocks/images/photo.webp', status);
    await onRequest(ctx);
    await Promise.allSettled(waits);
    expect(ctx.env.RATE_KV.put).not.toHaveBeenCalled();
  });

  it('records country and bytes in Analytics Engine instead', async () => {
    const { ctx, metrics } = assetContext('/stocks/images/photo.webp');
    await onRequest(ctx);
    expect(metrics).toHaveLength(1);
    expect(metrics[0].blobs).toContain('FR');
    expect(metrics[0].doubles[1]).toBe(4);
  });
});

describe('/api/analytics', () => {
  beforeEach(() => stubAnalytics());
  afterEach(() => vi.unstubAllGlobals());
  const get = (env, headers = {}) => analytics.onRequestGet({
    request: new Request('https://cloudcdn.pro/api/analytics', { headers }),
    env: { ...AE_ENV, RATE_KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn() }, ...env },
  });

  it('POST writes nothing and announces its sunset', async () => {
    const res = await analytics.onRequestPost({
      request: new Request('https://cloudcdn.pro/api/analytics', { method: 'POST', body: '{"path":"/x"}' }),
      env: { RATE_KV: { get: vi.fn(), put: vi.fn() } },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, deprecated: true });
    expect(res.headers.get('Deprecation')).toMatch(/^@\d+$/);
    expect(res.headers.get('Sunset')).toBe('Mon, 08 Mar 2027 00:00:00 GMT');
  });

  it('refuses an anonymous read in production even without ANALYTICS_KEY', async () => {
    const res = await get({ STRICT_AUTH: '1', ACCOUNT_KEY: 'acct-key' });
    expect(res.status).toBe(401);
  });

  it('accepts the AccountKey', async () => {
    const res = await get({ STRICT_AUTH: '1', ACCOUNT_KEY: 'acct-key' }, { AccountKey: 'acct-key' });
    expect(res.status).toBe(200);
  });

  it('still accepts ANALYTICS_KEY in x-api-key', async () => {
    const res = await get({ STRICT_AUTH: '1', ANALYTICS_KEY: 'an-key' }, { 'x-api-key': 'an-key' });
    expect(res.status).toBe(200);
  });
});
