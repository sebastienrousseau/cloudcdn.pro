// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Tests for /api/logs/tail — the WebSocket log-tail endpoint.
 *
 * The streaming loop (startTail) is integration territory and marked
 * v8 ignore in the source. The unit-testable surface is:
 *   - upgrade-required behaviour (no WS header → 426)
 *   - infra/auth/account guards
 *   - pollAuditEvents (pure D1 read, returned shape)
 */
import { describe, it, expect, vi, afterEach } from 'vitest';

const tail = await import('../../functions/api/logs/tail.js');
const ticketApi = await import('../../functions/api/logs/ticket.js');

afterEach(() => { vi.restoreAllMocks(); });

const SESSION = {
  token_hash: 'h', user_id: 'u1', account_id: 'a1',
  expires_at: Math.floor(Date.now() / 1000) + 3600, revoked_at: null,
  email: 'w@e.com', name: null, email_verified_at: null,
  account_id_full: 'a1', account_name: 'A', plan: 'free', monthly_cap_usd: 0,
};

function makeD1({ first = SESSION, all = [] } = {}) {
  return {
    prepare: vi.fn(() => ({
      bind: vi.fn(() => ({
        first: vi.fn().mockResolvedValue(first),
        all: vi.fn().mockResolvedValue({ results: all }),
        run: vi.fn().mockResolvedValue({ success: true }),
      })),
    })),
    batch: vi.fn(),
  };
}

function makeReq({ upgrade = false, cookie = '__Host-cdn_session=tok', url = 'https://cloudcdn.pro/api/logs/tail' } = {}) {
  const headers = new Headers();
  if (cookie) headers.set('cookie', cookie);
  if (upgrade) headers.set('Upgrade', 'websocket');
  headers.set('cf-connecting-ip', '203.0.113.1');
  return { method: 'GET', url, headers };
}

describe('GET /api/logs/tail — upgrade gating', () => {
  it('OPTIONS preflight returns 204', async () => {
    expect((await tail.onRequestOptions()).status).toBe(204);
  });

  it('returns 426 upgrade_required without the Upgrade header', async () => {
    const env = { ACCOUNTS_DB: makeD1() };
    const res = await tail.onRequestGet({ request: makeReq(), env });
    expect(res.status).toBe(426);
    expect((await res.json()).error.code).toBe('upgrade_required');
  });

  it('returns 503 when ACCOUNTS_DB is missing', async () => {
    expect((await tail.onRequestGet({ request: makeReq({ upgrade: true }), env: {} })).status).toBe(503);
  });

  it('returns 401 without an active session', async () => {
    const env = { ACCOUNTS_DB: makeD1({ first: null }) };
    expect((await tail.onRequestGet({ request: makeReq({ upgrade: true }), env })).status).toBe(401);
  });

  it('returns 403 when session has no account', async () => {
    const env = { ACCOUNTS_DB: makeD1({ first: {
      ...SESSION, account_id_full: null, account_name: null, plan: null, monthly_cap_usd: null,
    } }) };
    expect((await tail.onRequestGet({ request: makeReq({ upgrade: true }), env })).status).toBe(403);
  });

  it('refuses ?session=<token>: a session token must never travel in a URL', async () => {
    const env = { ACCOUNTS_DB: makeD1() };
    const req = makeReq({ upgrade: true, cookie: null, url: 'https://cloudcdn.pro/api/logs/tail?session=abc' });
    const res = await tail.onRequestGet({ request: req, env });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('session_param_removed');
  });
});

function ticketKv(store = new Map()) {
  return {
    store,
    get: vi.fn(async (k) => store.get(k) ?? null),
    put: vi.fn(async (k, v) => { store.set(k, v); }),
    delete: vi.fn(async (k) => { store.delete(k); }),
  };
}

describe('resolveTailCaller', () => {
  const upgradeReq = (url, headers = {}) => {
    const req = makeReq({ upgrade: true, cookie: headers.cookie ?? null, url });
    if (headers.origin) req.headers.set('Origin', headers.origin);
    return req;
  };

  it('accepts the cookie from this site or from a non-browser client', async () => {
    const env = { ACCOUNTS_DB: makeD1() };
    for (const origin of ['https://cloudcdn.pro', undefined]) {
      const r = await tail.resolveTailCaller(env, upgradeReq('https://cloudcdn.pro/api/logs/tail', { cookie: '__Host-cdn_session=tok', origin }));
      expect(r.current?.account?.id).toBe('a1');
    }
  });

  it('refuses the cookie from another origin (cross-site WebSocket hijacking)', async () => {
    const env = { ACCOUNTS_DB: makeD1() };
    const r = await tail.resolveTailCaller(env, upgradeReq('https://cloudcdn.pro/api/logs/tail', { cookie: '__Host-cdn_session=tok', origin: 'https://evil.example' }));
    expect(r.error.status).toBe(403);
  });

  it('accepts a ticket once', async () => {
    const RATE_KV = ticketKv();
    const env = { ACCOUNTS_DB: makeD1(), RATE_KV };
    const { ticket } = await tail.issueTailTicket(env, 'h');
    const url = `https://cloudcdn.pro/api/logs/tail?ticket=${ticket}`;
    expect((await tail.resolveTailCaller(env, upgradeReq(url))).current?.account?.id).toBe('a1');
    expect((await tail.resolveTailCaller(env, upgradeReq(url))).error.status).toBe(401);
  });

  it('stores only a hash of the ticket, for 60 seconds', async () => {
    const RATE_KV = ticketKv();
    const { ticket } = await tail.issueTailTicket({ RATE_KV }, 'h');
    const [[key, value, opts]] = RATE_KV.put.mock.calls;
    expect(key).not.toContain(ticket);
    expect(JSON.parse(value)).toEqual({ tokenHash: 'h' });
    expect(opts).toEqual({ expirationTtl: 60 });
  });

  it('refuses a ticket whose session was revoked since', async () => {
    const RATE_KV = ticketKv();
    const env = { ACCOUNTS_DB: makeD1({ first: { ...SESSION, revoked_at: 1 } }), RATE_KV };
    const { ticket } = await tail.issueTailTicket(env, 'h');
    expect((await tail.resolveTailCaller(env, upgradeReq(`https://cloudcdn.pro/api/logs/tail?ticket=${ticket}`))).error.status).toBe(401);
  });
});

describe('POST /api/logs/ticket', () => {
  const post = (headers) => new Request('https://cloudcdn.pro/api/logs/ticket', { method: 'POST', headers });

  it('issues a single-use ticket for a signed-in session', async () => {
    const env = { ACCOUNTS_DB: makeD1(), RATE_KV: ticketKv() };
    const res = await ticketApi.onRequestPost({ request: post({ Cookie: '__Host-cdn_session=tok', Origin: 'https://cloudcdn.pro' }), env });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const body = await res.json();
    expect(body.ticket).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(body.expiresIn).toBe(60);
  });

  it('limits minting to 10 a minute per user (each ticket costs KV writes)', async () => {
    const env = { ACCOUNTS_DB: makeD1(), RATE_KV: ticketKv() };
    const codes = [];
    for (let i = 0; i < 11; i++) {
      codes.push((await ticketApi.onRequestPost({ request: post({ Cookie: '__Host-cdn_session=tok' }), env })).status);
    }
    expect(codes.slice(0, 10).every((c) => c === 200)).toBe(true);
    expect(codes[10]).toBe(429);
  });

  it('refuses another origin, a missing session and a missing KV', async () => {
    const ok = { ACCOUNTS_DB: makeD1(), RATE_KV: ticketKv() };
    expect((await ticketApi.onRequestPost({ request: post({ Cookie: '__Host-cdn_session=tok', Origin: 'https://evil.example' }), env: ok })).status).toBe(403);
    expect((await ticketApi.onRequestPost({ request: post({ Cookie: '__Host-cdn_session=tok' }), env: { ...ok, ACCOUNTS_DB: makeD1({ first: null }) } })).status).toBe(401);
    expect((await ticketApi.onRequestPost({ request: post({ Cookie: '__Host-cdn_session=tok' }), env: { ACCOUNTS_DB: makeD1() } })).status).toBe(503);
  });
});

describe('pollAuditEvents', () => {
  it('returns mapped events ordered ASC with meta parsed', async () => {
    const env = { ACCOUNTS_DB: makeD1({ all: [
      { id: 'e1', account_id: 'a1', user_id: 'u1', action: 'user.login', ip: '1.2.3.4', user_agent: 'curl', request_id: 'r1', meta: '{"via":"oauth"}', created_at: 100 },
      { id: 'e2', account_id: 'a1', user_id: 'u1', action: 'apikey.create', ip: null, user_agent: null, request_id: null, meta: 'not-json', created_at: 200 },
    ] }) };
    const events = await tail.pollAuditEvents(env, 'a1', 0, 50);
    expect(events).toHaveLength(2);
    expect(events[0].action).toBe('user.login');
    expect(events[0].meta).toEqual({ via: 'oauth' });
    expect(events[1].meta).toBeNull();
  });

  it('returns [] when D1 has no matching rows', async () => {
    const env = { ACCOUNTS_DB: makeD1({ all: [] }) };
    expect(await tail.pollAuditEvents(env, 'a1', 0, 50)).toEqual([]);
  });
});
