// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// checkRateLimits(): several windows for one key in one Durable Object
// call (P-10), falling back to one check per tier when the DO is an
// older deploy without /increment-many, or is down.

import { describe, it, expect, vi } from 'vitest';
import { checkRateLimits } from '../../functions/api/_rate_limit.js';
import { RateLimiterDO } from '../../functions/api/rate_limiter_do.js';

const TIERS = [
  { name: 'minute', limit: 2, windowSeconds: 60 },
  { name: 'hour', limit: 3, windowSeconds: 3600 },
];

function doNamespace(handler) {
  const fetches = [];
  const ns = {
    idFromName: vi.fn((name) => name),
    get: vi.fn((id) => ({
      fetch: vi.fn(async (url, init) => {
        fetches.push({ id, path: new URL(url).pathname });
        return handler(id, new Request(url, init));
      }),
    })),
  };
  return { ns, fetches };
}

// A real RateLimiterDO per id, with in-memory storage.
function realDos() {
  const instances = new Map();
  return (id, request) => {
    if (!instances.has(id)) {
      const store = new Map();
      let alarm = null;
      instances.set(id, new RateLimiterDO({
        blockConcurrencyWhile: (fn) => fn(),
        storage: {
          get: async (k) => store.get(k),
          put: async (k, v) => (typeof k === 'object' ? Object.entries(k).forEach(([a, b]) => store.set(a, b)) : store.set(k, v)),
          getAlarm: async () => alarm,
          setAlarm: async (t) => { alarm = t; },
        },
      }, {}));
    }
    return instances.get(id).fetch(request);
  };
}

describe('checkRateLimits', () => {
  it('makes one DO call for every tier', async () => {
    const { ns, fetches } = doNamespace(realDos());
    const r = await checkRateLimits({ RATE_LIMITER: ns }, 'rl:transform:1.2.3.4', TIERS);
    expect(r).toMatchObject({ allowed: true, remaining: 1 });
    expect(fetches).toEqual([{ id: 'rl:transform:1.2.3.4', path: '/increment-many' }]);
  });

  it('reports the exhausted tier', async () => {
    const { ns } = doNamespace(realDos());
    const env = { RATE_LIMITER: ns };
    await checkRateLimits(env, 'k', TIERS);
    await checkRateLimits(env, 'k', TIERS);
    expect(await checkRateLimits(env, 'k', TIERS)).toMatchObject({ allowed: false, tier: 'minute', limit: 2 });
  });

  it('falls back to one check per tier when the DO predates /increment-many', async () => {
    const dos = realDos();
    const { ns, fetches } = doNamespace((id, req) => (new URL(req.url).pathname === '/increment-many'
      ? new Response('not found', { status: 404 })
      : dos(id, req)));
    const r = await checkRateLimits({ RATE_LIMITER: ns }, 'k', TIERS);
    expect(r).toMatchObject({ allowed: true });
    expect(fetches.map((f) => `${f.id} ${f.path}`)).toEqual([
      'k /increment-many', 'k:minute /increment', 'k:hour /increment',
    ]);
  });

  it('falls back per tier when the DO throws', async () => {
    const { ns } = doNamespace(() => { throw new Error('DO overloaded'); });
    const kv = new Map();
    const RATE_KV = { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } };
    expect(await checkRateLimits({ RATE_LIMITER: ns, RATE_KV }, 'k', TIERS)).toMatchObject({ allowed: true });
    expect([...kv.keys()].sort()).toEqual(['k:hour', 'k:minute']);
  });

  it('uses KV per tier without a DO, and names the tier that denied', async () => {
    const kv = new Map();
    const RATE_KV = { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } };
    const env = { RATE_KV };
    await checkRateLimits(env, 'k', TIERS);
    await checkRateLimits(env, 'k', TIERS);
    expect(await checkRateLimits(env, 'k', TIERS)).toMatchObject({ allowed: false, tier: 'minute' });
    expect([...kv.keys()].sort()).toEqual(['k:hour', 'k:minute']);
  });

  it('passes failClosed through to the fallback', async () => {
    const RATE_KV = { get: async () => { throw new Error('down'); }, put: async () => {} };
    expect(await checkRateLimits({ RATE_KV }, 'k', TIERS, { failClosed: true })).toMatchObject({ allowed: false, unavailable: true });
  });
});
