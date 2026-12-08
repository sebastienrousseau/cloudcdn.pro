// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, beforeEach } from 'vitest';

const { RateLimiterDO } = await import('../../functions/api/rate_limiter_do.js');

function makeState() {
  const store = new Map();
  let alarmAt = null;
  return {
    blockConcurrencyWhile: async (fn) => fn(),
    storage: {
      get: vi.fn(async (k) => store.get(k)),
      // Real DO storage also takes put({ key: value, ... }).
      put: vi.fn(async (k, v) => {
        if (typeof k === 'object') for (const [kk, vv] of Object.entries(k)) store.set(kk, vv);
        else store.set(k, v);
      }),
      delete: vi.fn(async (k) => { for (const key of [k].flat()) store.delete(key); }),
      list: vi.fn(async () => new Map(store)),
      setAlarm: vi.fn(async (ts) => { alarmAt = ts; }),
      getAlarm: vi.fn(async () => alarmAt),
    },
    _store: store,
    _getAlarm: () => alarmAt,
  };
}

function makeRequest({ method = 'POST', path = '/increment', body } = {}) {
  return new Request(`https://rate-limiter.internal${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
}

describe('RateLimiterDO', () => {
  let state;
  let env;
  let limiter;

  beforeEach(() => {
    state = makeState();
    env = {};
    limiter = new RateLimiterDO(state, env);
  });

  describe('routing', () => {
    it('returns 404 for an unknown path', async () => {
      const res = await limiter.fetch(makeRequest({ path: '/something-else', body: {} }));
      expect(res.status).toBe(404);
    });

    it('returns 404 for a non-POST method', async () => {
      const res = await limiter.fetch(makeRequest({ method: 'GET' }));
      expect(res.status).toBe(404);
    });
  });

  describe('input validation', () => {
    it('returns 400 for invalid JSON body', async () => {
      const res = await limiter.fetch(makeRequest({ body: '{not json' }));
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toMatch(/invalid/i);
    });

    it('returns 400 when limit is missing', async () => {
      const res = await limiter.fetch(makeRequest({ body: { windowSeconds: 60 } }));
      expect(res.status).toBe(400);
    });

    it('returns 400 when limit is non-positive', async () => {
      const res = await limiter.fetch(makeRequest({ body: { limit: 0, windowSeconds: 60 } }));
      expect(res.status).toBe(400);
    });

    it('returns 400 when windowSeconds is missing', async () => {
      const res = await limiter.fetch(makeRequest({ body: { limit: 10 } }));
      expect(res.status).toBe(400);
    });

    it('returns 400 when windowSeconds is non-positive', async () => {
      const res = await limiter.fetch(makeRequest({ body: { limit: 10, windowSeconds: 0 } }));
      expect(res.status).toBe(400);
    });
  });

  describe('counter semantics', () => {
    it('allows the first request and records count=1', async () => {
      const res = await limiter.fetch(makeRequest({ body: { limit: 3, windowSeconds: 60 } }));
      const json = await res.json();
      expect(json.allowed).toBe(true);
      expect(json.limit).toBe(3);
      expect(json.remaining).toBe(2);
      expect(state.storage.put).toHaveBeenCalled();
      const stored = state._store.get('window');
      expect(stored.count).toBe(1);
    });

    it('increments across successive requests until it hits the limit', async () => {
      const body = { limit: 2, windowSeconds: 60 };
      const a = await (await limiter.fetch(makeRequest({ body }))).json();
      const b = await (await limiter.fetch(makeRequest({ body }))).json();
      const c = await (await limiter.fetch(makeRequest({ body }))).json();
      expect(a.allowed).toBe(true);
      expect(a.remaining).toBe(1);
      expect(b.allowed).toBe(true);
      expect(b.remaining).toBe(0);
      expect(c.allowed).toBe(false);
      expect(c.remaining).toBe(0);
      expect(c.resetAt).toBeGreaterThan(0);
    });

    it('rolls the window over after the elapsed time exceeds windowSeconds', async () => {
      // Pre-populate stored window with an old timestamp.
      state._store.set('window', { start: Date.now() - 120_000, count: 99 });
      const res = await limiter.fetch(makeRequest({ body: { limit: 5, windowSeconds: 60 } }));
      const json = await res.json();
      expect(json.allowed).toBe(true);
      expect(json.remaining).toBe(4);
      // The new window should have count=1, not 100.
      expect(state._store.get('window').count).toBe(1);
    });

    it('schedules an alarm to clean up the counter after the window', async () => {
      await limiter.fetch(makeRequest({ body: { limit: 5, windowSeconds: 60 } }));
      expect(state.storage.setAlarm).toHaveBeenCalled();
      const alarmAt = state.storage.setAlarm.mock.calls[0][0];
      // Alarm is window-end + 1s slack.
      expect(alarmAt).toBeGreaterThan(Date.now());
      expect(alarmAt).toBeLessThan(Date.now() + 62_000);
    });

    it('returns the same resetAt within a window for consecutive requests', async () => {
      const body = { limit: 5, windowSeconds: 60 };
      const a = await (await limiter.fetch(makeRequest({ body }))).json();
      const b = await (await limiter.fetch(makeRequest({ body }))).json();
      expect(a.resetAt).toBe(b.resetAt);
    });
  });

  describe('alarm', () => {
    it('clears an expired window when fired', async () => {
      state._store.set('window', { start: Date.now() - 61_000, count: 3, windowMs: 60_000 });
      await limiter.alarm();
      expect(state._store.has('window')).toBe(false);
    });

    it('clears a legacy window stored without windowMs', async () => {
      state._store.set('window', { start: Date.now() - 1000, count: 3 });
      await limiter.alarm();
      expect(state._store.has('window')).toBe(false);
    });

    it('keeps live tier windows and re-arms for the next expiry', async () => {
      const now = Date.now();
      state._store.set('w:minute', { start: now - 61_000, count: 9, windowMs: 60_000 });
      state._store.set('w:hour', { start: now - 1000, count: 9, windowMs: 3_600_000 });
      await limiter.alarm();
      expect(state._store.has('w:minute')).toBe(false);
      expect(state._store.has('w:hour')).toBe(true);
      expect(state._getAlarm()).toBe(now - 1000 + 3_600_000 + 1000);
    });
  });

  describe('alarm writes', () => {
    it('arms the alarm when a window opens, not on every request', async () => {
      const body = { limit: 5, windowSeconds: 60 };
      for (let i = 0; i < 3; i++) await limiter.fetch(makeRequest({ body }));
      expect(state.storage.setAlarm).toHaveBeenCalledTimes(1);
    });
  });

  describe('/increment-many', () => {
    const tiers = [
      { name: 'minute', limit: 2, windowSeconds: 60 },
      { name: 'hour', limit: 3, windowSeconds: 3600 },
    ];
    const many = (body) => limiter.fetch(makeRequest({ path: '/increment-many', body }));

    it('counts every tier in one call and reports the tightest', async () => {
      const json = await (await many({ tiers })).json();
      expect(json).toMatchObject({ allowed: true, remaining: 1 });
      expect(state._store.get('w:minute').count).toBe(1);
      expect(state._store.get('w:hour').count).toBe(1);
    });

    it('denies with the first exhausted tier and charges none', async () => {
      await many({ tiers });
      await many({ tiers });
      const denied = await (await many({ tiers })).json();
      expect(denied).toMatchObject({ allowed: false, tier: 'minute', limit: 2, remaining: 0 });
      expect(state._store.get('w:hour').count).toBe(2);
    });

    it('arms one alarm for the earliest expiry', async () => {
      await many({ tiers });
      await many({ tiers });
      expect(state.storage.setAlarm).toHaveBeenCalledTimes(1);
      expect(state._getAlarm()).toBeLessThan(Date.now() + 62_000);
    });

    it.each([
      [{}],
      [{ tiers: [] }],
      [{ tiers: [{ name: 'x', limit: 0, windowSeconds: 60 }] }],
      [{ tiers: [{ name: '', limit: 1, windowSeconds: 60 }] }],
      [{ tiers: Array.from({ length: 9 }, (_, i) => ({ name: `t${i}`, limit: 1, windowSeconds: 1 })) }],
    ])('rejects malformed tiers %j', async (body) => {
      expect((await many(body)).status).toBe(400);
    });
  });
});
