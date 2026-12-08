// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * S-14: limiters must be able to fail closed.
 *
 *   - checkRateLimit / peekRateLimit take { failClosed: true } and answer
 *     { allowed: false, unavailable: true } when no store can answer.
 *   - With NO binding at all they stay permissive (wrangler pages dev,
 *     tests) unless STRICT_AUTH is on.
 *   - Auth and AI endpoints use it and answer 503.
 *   - The AI neuron budget's read-modify-write runs in UsageMeterDO
 *     (addIfBelow); KV is only the fallback when that binding is absent.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../../functions/api/passkeys/index.js', async (importOriginal) => ({ ...(await importOriginal()) }));

const shared = await import('../../functions/api/_shared.js');
const login = await import('../../functions/api/auth/password/login.js');
const otpSend = await import('../../functions/api/auth/email/otp/send.js');
const otpVerify = await import('../../functions/api/auth/email/otp/verify.js');
const signup = await import('../../functions/api/auth/signup.js');
const pkRegisterBegin = await import('../../functions/api/auth/passkey/register/begin.js');
const pkAuthBegin = await import('../../functions/api/auth/passkey/auth/begin.js');
const altText = await import('../../functions/api/ai/alt-text.js');
const moderate = await import('../../functions/api/ai/moderate.js');
const smartCrop = await import('../../functions/api/ai/smart-crop.js');
const chat = await import('../../functions/api/chat.js');

afterEach(() => { vi.restoreAllMocks(); });

const brokenKv = () => ({
  get: vi.fn(async () => { throw new Error('KV daily quota exceeded'); }),
  put: vi.fn(async () => { throw new Error('KV daily quota exceeded'); }),
  delete: vi.fn(async () => {}),
});
const goodKv = () => {
  const m = new Map();
  return { get: vi.fn(async (k) => m.get(k) ?? null), put: vi.fn(async (k, v) => { m.set(k, v); }), delete: vi.fn(async (k) => { m.delete(k); }), _m: m };
};
const brokenDo = () => ({
  idFromName: vi.fn((n) => n),
  get: vi.fn(() => ({ fetch: vi.fn(async () => { throw new Error('DO overloaded'); }) })),
});
const UNAVAILABLE = { allowed: false, unavailable: true };

describe('S-14 checkRateLimit failClosed', () => {
  it('KV error: fails closed when asked, open by default', async () => {
    expect(await shared.checkRateLimit({ RATE_KV: brokenKv() }, 'k', 5, 60, { failClosed: true })).toEqual(UNAVAILABLE);
    expect(await shared.checkRateLimit({ RATE_KV: brokenKv() }, 'k', 5, 60)).toEqual({ allowed: true });
  });

  it('legacy bare-KV signature honours failClosed too', async () => {
    expect(await shared.checkRateLimit(brokenKv(), 'k', 5, 60, { failClosed: true })).toEqual(UNAVAILABLE);
  });

  it('DO failing and KV failing: unavailable', async () => {
    const env = { RATE_LIMITER: brokenDo(), RATE_KV: brokenKv() };
    expect(await shared.checkRateLimit(env, 'k', 5, 60, { failClosed: true })).toEqual(UNAVAILABLE);
  });

  it('DO failing and no KV bound: unavailable (a binding IS configured)', async () => {
    const env = { RATE_LIMITER: brokenDo() };
    expect(await shared.checkRateLimit(env, 'k', 5, 60, { failClosed: true })).toEqual(UNAVAILABLE);
    expect(await shared.checkRateLimit(env, 'k', 5, 60)).toEqual({ allowed: true });
  });

  it('DO failing, KV healthy: falls back to KV and counts', async () => {
    const env = { RATE_LIMITER: brokenDo(), RATE_KV: goodKv() };
    expect(await shared.checkRateLimit(env, 'k', 5, 60, { failClosed: true })).toMatchObject({ allowed: true, remaining: 4 });
  });

  it('no binding at all: permissive for local dev, closed under STRICT_AUTH', async () => {
    expect(await shared.checkRateLimit({}, 'k', 5, 60, { failClosed: true })).toEqual({ allowed: true });
    expect(await shared.checkRateLimit({ STRICT_AUTH: '1' }, 'k', 5, 60, { failClosed: true })).toEqual(UNAVAILABLE);
    expect(await shared.checkRateLimit({ STRICT_AUTH: 'true' }, 'k', 5, 60, { failClosed: true })).toEqual(UNAVAILABLE);
    expect(await shared.checkRateLimit({ STRICT_AUTH: '1' }, 'k', 5, 60)).toEqual({ allowed: true });
  });

  it('peekRateLimit fails closed the same way', async () => {
    expect(await shared.peekRateLimit({ RATE_KV: brokenKv() }, 'k', 5, 60, { failClosed: true })).toEqual(UNAVAILABLE);
    expect(await shared.peekRateLimit({ RATE_LIMITER: brokenDo() }, 'k', 5, 60, { failClosed: true })).toEqual(UNAVAILABLE);
    expect(await shared.peekRateLimit({ STRICT_AUTH: '1' }, 'k', 5, 60, { failClosed: true })).toEqual(UNAVAILABLE);
    expect(await shared.peekRateLimit({}, 'k', 5, 60, { failClosed: true })).toEqual({ allowed: true });
  });
});

// ── Endpoints ───────────────────────────────────────────────────

function authReq(body, url = 'https://cloudcdn.pro/api/auth/x') {
  const headers = new Headers({ 'cf-connecting-ip': '203.0.113.5', 'content-type': 'application/json', 'user-agent': 'vitest' });
  return { method: 'POST', url, headers, cf: { country: 'GB', threatScore: 0, asn: 0 }, json: async () => body };
}

function d1() {
  const stmt = { bind: vi.fn(() => stmt), first: vi.fn(async () => null), run: vi.fn(async () => ({})), all: vi.fn(async () => ({ results: [] })) };
  return { prepare: vi.fn(() => stmt), batch: vi.fn(async () => []) };
}

const hasher = () => ({ fetch: vi.fn(async () => new Response(JSON.stringify({ valid: true, hash: 'h' }), { status: 200 })) });

async function expect503(res) {
  expect(res.status).toBe(503);
  const body = await res.json();
  const code = body.error?.code;
  expect(String(code)).toMatch(/rate_?limit_?unavailable/i);
}

describe('S-14 auth endpoints answer 503 when the limiter cannot', () => {
  const base = () => ({ LAUNCH_PUBLIC: '1', ACCOUNTS_DB: d1(), AUTH_HASHER: hasher(), RATE_KV: brokenKv(), DASHBOARD_SECRET: 's' });

  it('password login', async () => {
    const env = base();
    await expect503(await login.onRequestPost({ request: authReq({ email: 'a@x.io', password: 'pw' }), env }));
    expect(env.AUTH_HASHER.fetch).not.toHaveBeenCalled();
  });

  it('OTP send', async () => {
    await expect503(await otpSend.onRequestPost({ request: authReq({ email: 'a@x.io' }), env: base() }));
  });

  it('OTP verify', async () => {
    await expect503(await otpVerify.onRequestPost({ request: authReq({ email: 'a@x.io', code: '123456' }), env: base() }));
  });

  it('sign-up', async () => {
    await expect503(await signup.onRequestPost({ request: authReq({ email: 'a@x.io', password: 'long-enough-password' }), env: base() }));
  });

  it('passkey register/begin and auth/begin', async () => {
    await expect503(await pkRegisterBegin.onRequestPost({ request: authReq({ email: 'a@x.io' }), env: base() }));
    await expect503(await pkAuthBegin.onRequestPost({ request: authReq({ email: 'a@x.io' }), env: base() }));
  });

  it('local dev with no limiter binding still works', async () => {
    const env = { LAUNCH_PUBLIC: '1', ACCOUNTS_DB: d1(), DASHBOARD_SECRET: 's' };
    const res = await pkAuthBegin.onRequestPost({ request: authReq({ email: 'a@x.io' }), env });
    expect(res.status).toBe(200);
  });

  it('passkey begin is rate limited per IP', async () => {
    const env = { LAUNCH_PUBLIC: '1', ACCOUNTS_DB: d1(), DASHBOARD_SECRET: 's', RATE_KV: goodKv() };
    let last;
    for (let i = 0; i < 40; i++) last = await pkAuthBegin.onRequestPost({ request: authReq({ email: 'a@x.io' }), env });
    expect(last.status).toBe(429);
  });
});

function aiReq(path, body) {
  return new Request(`https://cloudcdn.pro${path}`, {
    method: 'POST',
    headers: { AccountKey: 'acct', 'cf-connecting-ip': '203.0.113.5', 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0' },
    body: JSON.stringify(body),
  });
}

describe('S-14 AI endpoints answer 503 when the limiter cannot', () => {
  const env = () => ({ ACCOUNT_KEY: 'acct', RATE_KV: brokenKv(), AI: { run: vi.fn() } });

  it('alt-text, moderate, smart-crop', async () => {
    for (const [mod, path] of [[altText, '/api/ai/alt-text'], [moderate, '/api/ai/moderate'], [smartCrop, '/api/ai/smart-crop']]) {
      const e = env();
      await expect503(await mod.onRequestPost({ request: aiReq(path, { url: '/clients/x/v1/logo.png' }), env: e }));
      expect(e.AI.run).not.toHaveBeenCalled();
    }
  });

  it('chat', async () => {
    const e = env();
    await expect503(await chat.onRequestPost({ request: aiReq('/api/chat', { message: 'hi' }), env: e }));
    expect(e.AI.run).not.toHaveBeenCalled();
  });
});

// ── AI neuron budget ────────────────────────────────────────────

function utcDay() {
  return new Date().toISOString().slice(0, 10);
}

function meter({ units = 0, accept = true, fail = false } = {}) {
  const calls = [];
  const stub = {
    fetch: vi.fn(async (url, init) => {
      if (fail) throw new Error('meter down');
      const path = new URL(url).pathname;
      calls.push({ path, body: init?.body ? JSON.parse(init.body) : null });
      if (path === '/addIfBelow') return Response.json({ accepted: accept, units, period: 'p', limit: 0 });
      return Response.json({ units, period: 'p', lastWriteAt: null });
    }),
  };
  return { binding: { idFromName: vi.fn((n) => n), get: vi.fn(() => stub) }, calls };
}

describe('S-14 AI budget uses UsageMeterDO.addIfBelow', () => {
  it('charge goes through addIfBelow on a per-day meter, not KV read-modify-write', async () => {
    const m = meter();
    const kv = goodKv();
    await shared.aiBudgetCharge({ USAGE_METER: m.binding, RATE_KV: kv }, 6);
    expect(m.binding.idFromName).toHaveBeenCalledWith(`ai-neurons:${utcDay()}`);
    expect(m.calls).toEqual([{ path: '/addIfBelow', body: { amount: 6, limit: 9000 } }]);
    expect(kv.get).not.toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalled();
  });

  it('a refused charge (budget full) trips the breaker', async () => {
    const m = meter({ accept: false, units: 8999 });
    const kv = goodKv();
    await shared.aiBudgetCharge({ USAGE_METER: m.binding, RATE_KV: kv }, 6);
    expect(kv.put).toHaveBeenCalledWith('ai:cb:open', '1', expect.anything());
  });

  it('a failing meter trips the breaker (fail closed)', async () => {
    const m = meter({ fail: true });
    const kv = goodKv();
    await shared.aiBudgetCharge({ USAGE_METER: m.binding, RATE_KV: kv }, 6);
    expect(kv.put).toHaveBeenCalledWith('ai:cb:open', '1', expect.anything());
  });

  it('state reads usage from the meter', async () => {
    const m = meter({ units: 9000 });
    const s = await shared.aiBudgetState({ USAGE_METER: m.binding, RATE_KV: goodKv() });
    expect(s).toMatchObject({ used: 9000, capacity: 9000, exhausted: true });
    const ok = await shared.aiBudgetState({ USAGE_METER: meter({ units: 10 }).binding, RATE_KV: goodKv() });
    expect(ok).toMatchObject({ used: 10, exhausted: false });
  });

  it('state fails closed when its store errors', async () => {
    expect((await shared.aiBudgetState({ RATE_KV: brokenKv() })).exhausted).toBe(true);
    expect((await shared.aiBudgetState({ USAGE_METER: meter({ fail: true }).binding })).exhausted).toBe(true);
  });

  it('no meter binding: KV fallback still counts, no bindings stays open', async () => {
    const kv = goodKv();
    await shared.aiBudgetCharge({ RATE_KV: kv }, 6);
    expect(kv._m.get(`ai:neurons:${utcDay()}`)).toBe('6');
    expect((await shared.aiBudgetState({})).exhausted).toBe(false);
  });
});
