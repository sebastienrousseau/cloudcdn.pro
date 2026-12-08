// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * S-05: account pre-hijacking.
 *
 *   - OAuth links an identity to an existing user by email only when the
 *     provider reports the email verified (strictly) AND the local user's
 *     email is verified.
 *   - Missing `email_verified` is unverified, for every provider.
 *   - GitHub's verified flag comes from /user/emails, never /user.
 *   - Passkey sign-up leaves email_verified_at NULL until OTP proof.
 *   - The OAuth `state` is bound to the browser by a __Host- cookie and
 *     PKCE (S256) protects the code exchange where the provider allows.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../../functions/api/passkeys/index.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, verifyAssertion: vi.fn(async () => ({ valid: true, alg: 'ES256' })) };
});

const oauth = await import('../../functions/api/auth/_oauth.js');
const beginModule = await import('../../functions/api/auth/oauth/[provider]/begin.js');
const callbackModule = await import('../../functions/api/auth/oauth/[provider]/callback.js');
const passkeysSource = await import('../../functions/api/passkeys/index.js');
const registerComplete = await import('../../functions/api/auth/passkey/register/complete.js');

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; vi.restoreAllMocks(); });

function makeKv() {
  const store = new Map();
  return {
    get: vi.fn(async (k) => store.get(k) || null),
    put: vi.fn(async (k, v) => { store.set(k, v); }),
    delete: vi.fn(async (k) => { store.delete(k); }),
  };
}

// D1 mock that records every statement + its bound args.
function recordingD1(firstResults = []) {
  const statements = [];
  let n = 0;
  const prepare = vi.fn((sql) => ({
    bind: vi.fn((...args) => {
      const stmt = { sql, args };
      statements.push(stmt);
      return {
        ...stmt,
        first: vi.fn(async () => firstResults[n++] ?? null),
        run: vi.fn(async () => ({ success: true })),
      };
    }),
  }));
  const batch = vi.fn(async () => []);
  return { prepare, batch, statements };
}

function googleEnv(overrides = {}) {
  return {
    LAUNCH_PUBLIC: '1',
    DASHBOARD_SECRET: 'reveal-secret',
    GOOGLE_OAUTH_CLIENT_ID: 'google-cid',
    GOOGLE_OAUTH_CLIENT_SECRET: 'google-secret',
    ACCOUNTS_DB: recordingD1(),
    RATE_KV: makeKv(),
    ...overrides,
  };
}

function req({ url, cookie, method = 'GET', form } = {}) {
  const headers = new Headers({ 'cf-connecting-ip': '203.0.113.9', 'user-agent': 'vitest' });
  if (cookie) headers.set('cookie', cookie);
  return {
    method, url, headers, cf: { country: 'GB' },
    formData: async () => {
      const fd = new FormData();
      for (const [k, v] of Object.entries(form || {})) fd.set(k, v);
      return fd;
    },
  };
}

async function sha256b64url(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return btoa(String.fromCharCode(...new Uint8Array(d))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// ── Provider email_verified extraction ──────────────────────────

describe('S-05 provider email verification is strict', () => {
  it('Google: missing email_verified is unverified', () => {
    expect(oauth.PROVIDERS.google.extract({ sub: '1', email: 'a@x.io' }).emailVerified).toBe(false);
  });
  it('Google: only boolean true counts', () => {
    expect(oauth.PROVIDERS.google.extract({ sub: '1', email: 'a@x.io', email_verified: 'true' }).emailVerified).toBe(false);
    expect(oauth.PROVIDERS.google.extract({ sub: '1', email: 'a@x.io', email_verified: true }).emailVerified).toBe(true);
  });
  it('Apple: missing email_verified is unverified; true and "true" are verified', () => {
    expect(oauth.PROVIDERS.apple.extract({ sub: '1', email: 'a@x.io' }).emailVerified).toBe(false);
    expect(oauth.PROVIDERS.apple.extract({ sub: '1', email: 'a@x.io', email_verified: 'false' }).emailVerified).toBe(false);
    expect(oauth.PROVIDERS.apple.extract({ sub: '1', email: 'a@x.io', email_verified: true }).emailVerified).toBe(true);
    expect(oauth.PROVIDERS.apple.extract({ sub: '1', email: 'a@x.io', email_verified: 'true' }).emailVerified).toBe(true);
  });
  it('GitHub: a public /user email is unverified unless /user/emails says so', async () => {
    globalThis.fetch = vi.fn(async (u) => {
      if (u === 'https://api.github.com/user') {
        return new Response(JSON.stringify({ id: 7, login: 'gh', email: 'victim@x.io' }), { status: 200 });
      }
      if (u === 'https://api.github.com/user/emails') {
        return new Response(JSON.stringify([{ email: 'victim@x.io', primary: true, verified: false }]), { status: 200 });
      }
      return new Response('?', { status: 599 });
    });
    const profile = await oauth.fetchUserinfo({}, 'github', { access_token: 't' });
    const out = oauth.PROVIDERS.github.extract(profile);
    expect(out.email).toBe('victim@x.io');
    expect(out.emailVerified).toBe(false);
    expect(globalThis.fetch).toHaveBeenCalledWith('https://api.github.com/user/emails', expect.anything());
  });
  it('GitHub: /user/emails failing (HTTP or network) leaves the email unverified', async () => {
    const user = () => new Response(JSON.stringify({ id: 7, login: 'gh', email: 'p@x.io' }), { status: 200 });
    globalThis.fetch = vi.fn(async (u) => (u.endsWith('/emails') ? new Response('no', { status: 403 }) : user()));
    expect(oauth.PROVIDERS.github.extract(await oauth.fetchUserinfo({}, 'github', { access_token: 't' })).emailVerified).toBe(false);
    globalThis.fetch = vi.fn(async (u) => { if (u.endsWith('/emails')) throw new Error('net'); return user(); });
    expect(oauth.PROVIDERS.github.extract(await oauth.fetchUserinfo({}, 'github', { access_token: 't' })).emailVerified).toBe(false);
  });
  it('GitHub: verified primary email from /user/emails is verified', async () => {
    globalThis.fetch = vi.fn(async (u) => {
      if (u === 'https://api.github.com/user') {
        return new Response(JSON.stringify({ id: 7, login: 'gh', email: 'public@x.io' }), { status: 200 });
      }
      return new Response(JSON.stringify([
        { email: 'public@x.io', primary: false, verified: false },
        { email: 'me@x.io', primary: true, verified: true },
      ]), { status: 200 });
    });
    const out = oauth.PROVIDERS.github.extract(await oauth.fetchUserinfo({}, 'github', { access_token: 't' }));
    expect(out).toMatchObject({ email: 'me@x.io', emailVerified: true });
  });
});

// ── Linking by email ────────────────────────────────────────────

const LINK_SQL = /INSERT[^]*oauth_identities/;

describe('S-05 findOrCreateUserFromOAuth links only verified-to-verified', () => {
  const existing = (verifiedAt) => ({ id: 'u1', email: 'v@x.io', name: 'V', email_verified_at: verifiedAt });

  it('refuses to link when the provider email is unverified', async () => {
    const db = recordingD1([null, existing(1)]);
    await expect(oauth.findOrCreateUserFromOAuth({ ACCOUNTS_DB: db }, {
      provider: 'google', providerUserId: 'g1', email: 'v@x.io', name: 'A', emailVerified: false,
    })).rejects.toMatchObject({ code: 'account_link_required' });
    expect(db.statements.some((s) => LINK_SQL.test(s.sql))).toBe(false);
  });

  it('refuses to link when emailVerified is omitted', async () => {
    const db = recordingD1([null, existing(1)]);
    await expect(oauth.findOrCreateUserFromOAuth({ ACCOUNTS_DB: db }, {
      provider: 'google', providerUserId: 'g1', email: 'v@x.io', name: 'A',
    })).rejects.toMatchObject({ code: 'account_link_required' });
    expect(db.statements.some((s) => LINK_SQL.test(s.sql))).toBe(false);
  });

  it('refuses to link when the local user never verified the email (pre-hijack)', async () => {
    const db = recordingD1([null, existing(null)]);
    await expect(oauth.findOrCreateUserFromOAuth({ ACCOUNTS_DB: db }, {
      provider: 'google', providerUserId: 'g1', email: 'v@x.io', name: 'A', emailVerified: true,
    })).rejects.toMatchObject({ code: 'account_link_required' });
    expect(db.statements.some((s) => LINK_SQL.test(s.sql))).toBe(false);
  });

  it('links when both sides are verified', async () => {
    const db = recordingD1([null, existing(1), { id: 'a1', name: 'A', plan: 'free', monthly_cap_usd: 0 }]);
    const r = await oauth.findOrCreateUserFromOAuth({ ACCOUNTS_DB: db }, {
      provider: 'google', providerUserId: 'g1', email: 'v@x.io', name: 'A', emailVerified: true,
    });
    expect(r).toMatchObject({ created: false, user: { id: 'u1' }, account: { id: 'a1' } });
    expect(db.statements.some((s) => LINK_SQL.test(s.sql))).toBe(true);
  });

  it('new user with an unverified provider email gets email_verified_at NULL', async () => {
    const db = recordingD1([]);
    const r = await oauth.findOrCreateUserFromOAuth({ ACCOUNTS_DB: db }, {
      provider: 'github', providerUserId: '9', email: 'n@x.io', name: 'N', emailVerified: false,
    });
    expect(r.created).toBe(true);
    expect(r.user.email_verified_at).toBeNull();
    const insertUser = db.statements.find((s) => /INSERT INTO users/.test(s.sql));
    expect(insertUser.args[3]).toBeNull();
  });

  it('new user with a verified provider email is marked verified', async () => {
    const db = recordingD1([]);
    const r = await oauth.findOrCreateUserFromOAuth({ ACCOUNTS_DB: db }, {
      provider: 'google', providerUserId: 'g9', email: 'n@x.io', name: 'N', emailVerified: true,
    });
    expect(r.user.email_verified_at).toEqual(expect.any(Number));
  });
});

// ── State cookie + PKCE ─────────────────────────────────────────

async function begin(env, provider = 'google') {
  const res = await beginModule.onRequestGet({
    request: req({ url: `https://cloudcdn.pro/api/auth/oauth/${provider}/begin` }), env, params: { provider },
  });
  const loc = new URL(res.headers.get('Location'));
  return { res, loc, state: loc.searchParams.get('state'), setCookie: res.headers.get('set-cookie') || '' };
}

function stubGoogle(profile) {
  const calls = [];
  globalThis.fetch = vi.fn(async (u, init) => {
    calls.push({ u, init });
    if (u === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'at' }), { status: 200 });
    }
    return new Response(JSON.stringify(profile), { status: 200 });
  });
  return calls;
}

describe('S-05 OAuth state is bound to the browser', () => {
  it('begin sets a __Host-oauth_state cookie carrying the state', async () => {
    const env = googleEnv();
    const { state, setCookie } = await begin(env);
    expect(setCookie).toContain(`__Host-oauth_state=${state}`);
    expect(setCookie).toMatch(/;\s*Secure/i);
    expect(setCookie).toMatch(/;\s*HttpOnly/i);
    expect(setCookie).toMatch(/;\s*SameSite=Lax/i);
    expect(setCookie).toMatch(/;\s*Path=\//);
    expect(setCookie).toMatch(/;\s*Max-Age=600/);
    expect(setCookie).not.toMatch(/Domain=/i);
  });

  it('callback refuses a valid state that arrives without the cookie', async () => {
    const env = googleEnv();
    const { state } = await begin(env);
    stubGoogle({ sub: 'g', email: 'a@x.io', email_verified: true });
    const res = await callbackModule.onRequestGet({
      request: req({ url: `https://cloudcdn.pro/api/auth/oauth/google/callback?code=c&state=${state}` }),
      env, params: { provider: 'google' },
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_state');
  });

  it('callback refuses a cookie that does not match the state', async () => {
    const env = googleEnv();
    const { state } = await begin(env);
    stubGoogle({ sub: 'g', email: 'a@x.io', email_verified: true });
    const res = await callbackModule.onRequestGet({
      request: req({
        url: `https://cloudcdn.pro/api/auth/oauth/google/callback?code=c&state=${state}`,
        cookie: '__Host-oauth_state=attacker-state',
      }),
      env, params: { provider: 'google' },
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_state');
  });

  it('callback with matching cookie succeeds, sends PKCE verifier, clears cookie', async () => {
    const env = googleEnv();
    const { state, loc } = await begin(env);
    const calls = stubGoogle({ sub: 'g', email: 'a@x.io', email_verified: true });
    const res = await callbackModule.onRequestGet({
      request: req({
        url: `https://cloudcdn.pro/api/auth/oauth/google/callback?code=c&state=${state}`,
        cookie: `other=1; __Host-oauth_state=${state}`,
      }),
      env, params: { provider: 'google' },
    });
    expect(res.status).toBe(302);
    const tokenCall = calls.find((c) => c.u === 'https://oauth2.googleapis.com/token');
    const verifier = new URLSearchParams(tokenCall.init.body).get('code_verifier');
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    expect(await sha256b64url(verifier)).toBe(loc.searchParams.get('code_challenge'));
    expect(res.headers.get('set-cookie')).toMatch(/__Host-oauth_state=;[^,]*Max-Age=0/);
  });

  it('callback refuses a PKCE provider state that carries no verifier', async () => {
    const env = googleEnv();
    const { state } = await oauth.issueState(env, 'google', { pkce: false });
    stubGoogle({ sub: 'g', email: 'a@x.io', email_verified: true });
    const res = await callbackModule.onRequestGet({
      request: req({
        url: `https://cloudcdn.pro/api/auth/oauth/google/callback?code=c&state=${state}`,
        cookie: `__Host-oauth_state=${state}`,
      }),
      env, params: { provider: 'google' },
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_state');
  });

  it('callback returns 409 account_link_required when linking is refused', async () => {
    const env = googleEnv({
      ACCOUNTS_DB: recordingD1([null, { id: 'u1', email: 'a@x.io', email_verified_at: null }]),
    });
    const { state } = await begin(env);
    stubGoogle({ sub: 'g', email: 'a@x.io', email_verified: true });
    const res = await callbackModule.onRequestGet({
      request: req({
        url: `https://cloudcdn.pro/api/auth/oauth/google/callback?code=c&state=${state}`,
        cookie: `__Host-oauth_state=${state}`,
      }),
      env, params: { provider: 'google' },
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('account_link_required');
  });
});

describe('S-05 PKCE on the authorize redirect', () => {
  it('Google and GitHub send an S256 code_challenge', async () => {
    for (const provider of ['google', 'github']) {
      const env = googleEnv({ GITHUB_OAUTH_CLIENT_ID: 'g', GITHUB_OAUTH_CLIENT_SECRET: 's' });
      const { loc } = await begin(env, provider);
      expect(loc.searchParams.get('code_challenge_method')).toBe('S256');
      expect(loc.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/);
    }
  });

  it('Apple (no documented PKCE) sends none and its state cookie survives form_post', async () => {
    const env = googleEnv({
      APPLE_OAUTH_CLIENT_ID: 'a', APPLE_OAUTH_TEAM_ID: 't', APPLE_OAUTH_KEY_ID: 'k', APPLE_OAUTH_PRIVATE_KEY: 'p',
    });
    const { loc, setCookie } = await begin(env, 'apple');
    expect(loc.searchParams.get('code_challenge')).toBeNull();
    // Apple returns via a cross-site POST, which a Lax cookie would not ride.
    expect(setCookie).toMatch(/;\s*SameSite=None/i);
    expect(setCookie).toMatch(/;\s*Secure/i);
  });
});

// ── Passkey sign-up ─────────────────────────────────────────────

describe('S-05 passkey sign-up does not claim a verified email', () => {
  it('inserts the user with email_verified_at NULL', async () => {
    const db = recordingD1([]);
    const env = { LAUNCH_PUBLIC: '1', DASHBOARD_SECRET: 'pk-secret', ACCOUNTS_DB: db, RATE_KV: makeKv() };
    const challenge = await passkeysSource.issueChallenge(env.DASHBOARD_SECRET, 'register');
    const request = req({ url: 'https://cloudcdn.pro/api/auth/passkey/register/complete', method: 'POST' });
    request.json = async () => ({ credentialId: 'AAAAAAAA', publicKey: 'BBBBBBBB', challenge, email: 'pk@x.io' });
    const res = await registerComplete.onRequestPost({ request, env });
    expect(res.status).toBe(201);
    const insertUser = db.statements.find((s) => /INSERT INTO users/.test(s.sql));
    expect(insertUser.args[3]).toBeNull();
  });
});
