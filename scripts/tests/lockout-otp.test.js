// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * S-12: per-account lockout must hold even for the right password, and
 * the OTP attempt counter must be claimed atomically before a guess is
 * checked.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';

const loginModule = await import('../../functions/api/auth/password/login.js');
const verifyModule = await import('../../functions/api/auth/email/otp/verify.js');
const lib = await import('../../functions/api/auth/_lib.js');
const shared = await import('../../functions/api/_shared.js');

afterEach(() => { vi.restoreAllMocks(); });

function makeRequest(body) {
  const headers = new Headers({ 'cf-connecting-ip': '203.0.113.7', 'content-type': 'application/json' });
  return { method: 'POST', url: 'https://cloudcdn.pro/api/auth/x', headers, json: async () => body };
}

function hasher(valid = true) {
  return {
    fetch: vi.fn(async () => new Response(JSON.stringify({ valid }), { status: 200 })),
  };
}

function userDb() {
  let n = 0;
  const stmt = {
    bind: vi.fn(() => stmt),
    first: vi.fn(async () => {
      n++;
      if (n === 1) return { user_id: 'u1', email: 'victim@x.io', name: null, email_verified_at: 1, hashed_password: '$argon2id$x' };
      return { id: 'a1', name: 'A', plan: 'free', monthly_cap_usd: 0 };
    }),
    run: vi.fn(async () => ({ success: true })),
  };
  return { prepare: vi.fn(() => stmt), batch: vi.fn(async () => []) };
}

function kvWith(failCount) {
  return {
    get: vi.fn(async (k) => (k.startsWith('login-fail:') ? String(failCount) : null)),
    put: vi.fn(async () => {}),
  };
}

describe('S-12 login lockout is checked before the password', () => {
  it('refuses the correct password while the account is locked (KV counter)', async () => {
    const env = { ACCOUNTS_DB: userDb(), AUTH_HASHER: hasher(true), RATE_KV: kvWith(5) };
    const res = await loginModule.onRequestPost({ request: makeRequest({ email: 'victim@x.io', password: 'right-password' }), env });
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe('rate_limited');
    expect(env.AUTH_HASHER.fetch).not.toHaveBeenCalled();
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('refuses the correct password while the account is locked (DO counter)', async () => {
    const stub = {
      fetch: vi.fn(async (url) => {
        const path = new URL(url).pathname;
        if (path === '/peek') return Response.json({ allowed: false, limit: 5, remaining: 0, count: 5 });
        return Response.json({ allowed: true, limit: 50, remaining: 49 });
      }),
    };
    const env = {
      ACCOUNTS_DB: userDb(), AUTH_HASHER: hasher(true), RATE_KV: kvWith(0),
      RATE_LIMITER: { idFromName: vi.fn((n) => n), get: vi.fn(() => stub) },
    };
    const res = await loginModule.onRequestPost({ request: makeRequest({ email: 'victim@x.io', password: 'right-password' }), env });
    expect(res.status).toBe(429);
    expect(env.AUTH_HASHER.fetch).not.toHaveBeenCalled();
  });

  it('still lets the correct password in under the cap', async () => {
    const env = { ACCOUNTS_DB: userDb(), AUTH_HASHER: hasher(true), RATE_KV: kvWith(4) };
    const res = await loginModule.onRequestPost({ request: makeRequest({ email: 'victim@x.io', password: 'right-password' }), env });
    expect(res.status).toBe(200);
  });
});

describe('S-12 peekRateLimit reads without incrementing', () => {
  it('KV: reports the count against the limit and never writes', async () => {
    const kv = kvWith(3);
    expect(await shared.peekRateLimit({ RATE_KV: kv }, 'login-fail:a', 5)).toMatchObject({ allowed: true, remaining: 2 });
    expect(kv.put).not.toHaveBeenCalled();
    expect(await shared.peekRateLimit({ RATE_KV: kvWith(5) }, 'login-fail:a', 5)).toMatchObject({ allowed: false, remaining: 0 });
  });

  it('no env / no store / store error: same permissive default as checkRateLimit', async () => {
    expect(await shared.peekRateLimit(undefined, 'k', 5)).toEqual({ allowed: true });
    expect(await shared.peekRateLimit({}, 'k', 5)).toEqual({ allowed: true });
    const broken = { get: vi.fn(async () => { throw new Error('kv down'); }), put: vi.fn() };
    expect(await shared.peekRateLimit({ RATE_KV: broken }, 'k', 5)).toEqual({ allowed: true });
  });
});

describe('S-12 RateLimiterDO /peek', () => {
  it('reports the live count without spending from it', async () => {
    const { RateLimiterDO } = await import('../../functions/api/rate_limiter_do.js');
    const store = new Map();
    const state = {
      blockConcurrencyWhile: async (fn) => fn(),
      storage: {
        get: async (k) => store.get(k),
        put: vi.fn(async (k, v) => { store.set(k, v); }),
        setAlarm: async () => {},
      },
    };
    const doo = new RateLimiterDO(state, {});
    const call = (path) => doo.fetch(new Request(`https://rate-limiter.internal${path}`, {
      method: 'POST', body: JSON.stringify({ limit: 2, windowSeconds: 60 }),
    })).then((r) => r.json());
    expect(await call('/peek')).toMatchObject({ allowed: true, remaining: 2, count: 0 });
    await call('/increment');
    await call('/increment');
    const puts = state.storage.put.mock.calls.length;
    expect(await call('/peek')).toMatchObject({ allowed: false, remaining: 0, count: 2 });
    expect(state.storage.put.mock.calls.length).toBe(puts);
  });

  it('peekRateLimit falls back to KV when the DO lacks /peek (old deploy)', async () => {
    const stub = { fetch: vi.fn(async () => new Response('not found', { status: 404 })) };
    const env = { RATE_LIMITER: { idFromName: (n) => n, get: () => stub }, RATE_KV: kvWith(5) };
    expect(await shared.peekRateLimit(env, 'login-fail:a', 5, 900)).toMatchObject({ allowed: false });
  });
});

// ── OTP ─────────────────────────────────────────────────────────

const FUTURE = () => Math.floor(Date.now() / 1000) + 300;

// D1 whose SELECT always returns a stale snapshot (attempts read before
// any concurrent write) while the UPDATE ... RETURNING sees the real,
// shared counter, the way SQLite serialises writes.
function racingDb({ codeHash, attempts = 0 }) {
  const row = { id: 'r1', code_hash: codeHash, attempts, expires_at: FUTURE(), consumed_at: null };
  const sqls = [];
  const prepare = vi.fn((sql) => ({
    bind: vi.fn((...args) => ({
      first: vi.fn(async () => {
        sqls.push(sql);
        if (/^\s*SELECT/i.test(sql)) return { ...row, attempts };
        if (/UPDATE email_verifications SET attempts = attempts \+ 1/.test(sql) && /RETURNING/.test(sql)) {
          if (row.attempts >= args[1]) return null;
          row.attempts += 1;
          return { attempts: row.attempts };
        }
        return null;
      }),
      run: vi.fn(async () => { sqls.push(sql); return { success: true }; }),
    })),
  }));
  return { prepare, batch: vi.fn(async () => []), row, sqls };
}

describe('S-12 OTP attempts are claimed atomically', () => {
  it('refuses even the right code when the atomic claim returns no row', async () => {
    const hash = await lib.sha256Hex('a@x.io:123456');
    const db = racingDb({ codeHash: hash, attempts: 0 });
    db.row.attempts = 5; // other requests already burnt the budget
    const env = { ACCOUNTS_DB: db };
    const res = await verifyModule.onRequestPost({ request: makeRequest({ email: 'a@x.io', code: '123456' }), env });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_code');
    expect(db.batch).not.toHaveBeenCalled();
  });

  it('20 parallel wrong guesses on a stale read never push attempts past 5', async () => {
    const db = racingDb({ codeHash: 'not-it', attempts: 0 });
    const env = { ACCOUNTS_DB: db };
    const guesses = Array.from({ length: 20 }, (_, i) => String(100000 + i));
    const results = await Promise.all(guesses.map((code) =>
      verifyModule.onRequestPost({ request: makeRequest({ email: 'a@x.io', code }), env })));
    expect(results.every((r) => r.status === 400)).toBe(true);
    expect(db.row.attempts).toBe(5);
  });

  it('claims the attempt with a single conditional UPDATE ... RETURNING', async () => {
    const hash = await lib.sha256Hex('a@x.io:123456');
    const db = racingDb({ codeHash: hash });
    const res = await verifyModule.onRequestPost({ request: makeRequest({ email: 'a@x.io', code: '123456' }), env: { ACCOUNTS_DB: db } });
    expect(res.status).toBe(200);
    const claim = db.sqls.find((s) => /SET attempts = attempts \+ 1/.test(s));
    expect(claim).toMatch(/attempts < \?2/);
    expect(claim).toMatch(/RETURNING attempts/);
    expect(db.batch).toHaveBeenCalledOnce();
  });
});
