// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Tests for the D1-backed passkey auth endpoints under
 * /api/auth/passkey/{register,auth}/{begin,complete}. Ceremonies are real:
 * a software authenticator signs them and @simplewebauthn/server checks
 * them, so only D1 is faked.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { softAuthenticator, b64url } from './support/soft-authenticator.js';

const passkeysSourceModule = await import('../../functions/api/passkeys/index.js');
const passkeyLib = await import('../../functions/api/auth/passkey/_lib.js');
const registerBeginModule = await import('../../functions/api/auth/passkey/register/begin.js');
const registerCompleteModule = await import('../../functions/api/auth/passkey/register/complete.js');
const authBeginModule = await import('../../functions/api/auth/passkey/auth/begin.js');
const authCompleteModule = await import('../../functions/api/auth/passkey/auth/complete.js');

afterEach(() => { vi.clearAllMocks(); });

// ── Test helpers ─────────────────────────────────────────────────

function makeD1({ first = async () => null, all = async () => ({ results: [] }), batch = async () => [] } = {}) {
  const bind = vi.fn(() => ({
    first: vi.fn(first),
    all: vi.fn(all),
    run: vi.fn().mockResolvedValue({ success: true }),
  }));
  const prepare = vi.fn(() => ({ bind }));
  return { prepare, batch: vi.fn(batch) };
}

function makeRequest({ method = 'POST', url = 'https://cloudcdn.pro/api/auth/passkey/register/begin', body, cookie } = {}) {
  const headers = new Headers();
  headers.set('cf-connecting-ip', '203.0.113.1');
  headers.set('user-agent', 'vitest');
  if (cookie) headers.set('cookie', cookie);
  if (body) headers.set('content-type', 'application/json');
  return {
    method, url, headers,
    cf: { country: 'US' },
    json: async () => (body === undefined ? {} : body),
  };
}

function freshEnv(overrides = {}) {
  return {
    LAUNCH_PUBLIC: '1',
    DASHBOARD_SECRET: 'passkey-test-secret',
    ACCOUNTS_DB: makeD1(),
    RATE_KV: { get: vi.fn(), put: vi.fn(), delete: vi.fn() },
    ...overrides,
  };
}

const fromB64url = (v) => Uint8Array.from(atob(v.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

// A registration signed over a challenge this server issued.
async function registration(env, a) {
  const challenge = await passkeysSourceModule.issueChallenge(env.DASHBOARD_SECRET, 'register');
  return a.register(challenge);
}

// A login signed over a challenge this server issued.
async function login(env, a, opts) {
  const challenge = await passkeysSourceModule.issueChallenge(env.DASHBOARD_SECRET, 'auth');
  return a.login(challenge, opts);
}

// The D1 row getPasskeyByCredentialId reads for authenticator `a`.
function passkeyRow(a, overrides = {}) {
  return {
    id: 'p1', user_id: 'u1', public_key: fromB64url(a.coseB64).buffer, sign_count: 0, name: 'k',
    email: 'p@ex.com', user_name: 'P', ...overrides,
  };
}

// Arguments bound to the first statement whose SQL contains `fragment`
// (makeD1 shares one bind, called once per prepared statement).
function boundArgs(db, fragment) {
  const i = db.prepare.mock.calls.findIndex(([sql]) => sql.includes(fragment));
  return db.prepare.mock.results[0].value.bind.mock.calls[i];
}

// D1 whose first() calls return `rows` in order, then null.
function d1Rows(...rows) {
  let n = 0;
  return makeD1({ first: async () => rows[n++] ?? null });
}

// ── _lib.js direct ───────────────────────────────────────────────

describe('passkey _lib — direct unit tests', () => {
  it('rpId + expectedOrigin extract from request URL', () => {
    const req = { url: 'https://cloudcdn.pro/api/auth/passkey/x' };
    expect(passkeyLib.rpId(req)).toBe('cloudcdn.pro');
    expect(passkeyLib.expectedOrigin(req)).toBe('https://cloudcdn.pro');
  });

  it('challengeSecret precedence honours PASSKEY_CHALLENGE_SECRET first', () => {
    expect(passkeyLib.challengeSecret({ PASSKEY_CHALLENGE_SECRET: 'p', DASHBOARD_SECRET: 'd' })).toBe('p');
    expect(passkeyLib.challengeSecret({ DASHBOARD_SECRET: 'd' })).toBe('d');
    expect(passkeyLib.challengeSecret({ DASHBOARD_PASSWORD: 'pw' })).toBe('pw');
    expect(passkeyLib.challengeSecret({})).toBe('cdn-dev-only-secret');
  });

  it('getCredentialDescriptorsByEmail returns empty when email is missing', async () => {
    const env = { ACCOUNTS_DB: makeD1() };
    expect(await passkeyLib.getCredentialDescriptorsByEmail(env, '')).toEqual({ user: null, descriptors: [] });
  });

  it('getCredentialDescriptorsByEmail returns empty when user is unknown', async () => {
    const env = { ACCOUNTS_DB: makeD1({ first: async () => null }) };
    const r = await passkeyLib.getCredentialDescriptorsByEmail(env, 'unknown@ex.com');
    expect(r.user).toBeNull();
    expect(r.descriptors).toEqual([]);
  });

  it('getCredentialDescriptorsByEmail returns descriptor list when user has passkeys', async () => {
    let n = 0;
    const fakeCredentialId = new Uint8Array([1, 2, 3, 4]);
    const env = {
      ACCOUNTS_DB: makeD1({
        first: async () => { n++; return n === 1 ? { id: 'u1' } : null; },
        all: async () => ({ results: [
          { credential_id: fakeCredentialId.buffer, transports: 'internal,hybrid' },
          { credential_id: fakeCredentialId.buffer, transports: null },
        ] }),
      }),
    };
    const r = await passkeyLib.getCredentialDescriptorsByEmail(env, 'known@ex.com');
    expect(r.user).toEqual({ id: 'u1' });
    expect(r.descriptors).toHaveLength(2);
    expect(r.descriptors[0]).toEqual({ type: 'public-key', id: expect.any(String), transports: ['internal', 'hybrid'] });
    expect(r.descriptors[1].transports).toBeUndefined();
  });

  it('getPasskeyByCredentialId returns null on empty input', async () => {
    expect(await passkeyLib.getPasskeyByCredentialId({ ACCOUNTS_DB: makeD1() }, '')).toBeNull();
  });

  it('getPasskeyByCredentialId returns null when not found', async () => {
    expect(await passkeyLib.getPasskeyByCredentialId({ ACCOUNTS_DB: makeD1({ first: async () => null }) }, 'AAAA')).toBeNull();
  });

  it('getPasskeyByCredentialId hydrates the row + decodes public_key', async () => {
    const pk = new Uint8Array([10, 20, 30]);
    const cid = new Uint8Array([5, 6, 7]);
    const env = {
      ACCOUNTS_DB: makeD1({
        first: async () => ({
          id: 'p1', user_id: 'u1', public_key: pk.buffer, sign_count: 3, name: 'Mac',
          email: 'u@ex.com', user_name: 'U',
        }),
      }),
    };
    const r = await passkeyLib.getPasskeyByCredentialId(env, passkeyLib.bufferToBase64url(cid));
    expect(r.userId).toBe('u1');
    expect(r.publicKey).toBe(passkeyLib.bufferToBase64url(pk));
    expect(r.signCount).toBe(3);
    expect(r.user.email).toBe('u@ex.com');
  });

  it('getPasskeyByCredentialId returns null public_key when DB has null blob', async () => {
    const cid = new Uint8Array([5, 6, 7]);
    const env = {
      ACCOUNTS_DB: makeD1({
        first: async () => ({
          id: 'p1', user_id: 'u1', public_key: null, sign_count: null, name: null,
          email: 'u@ex.com', user_name: null,
        }),
      }),
    };
    const r = await passkeyLib.getPasskeyByCredentialId(env, passkeyLib.bufferToBase64url(cid));
    expect(r.publicKey).toBeNull();
    expect(r.signCount).toBe(0);
  });

  it('insertPasskey runs the INSERT and returns an id', async () => {
    const env = { ACCOUNTS_DB: makeD1() };
    const r = await passkeyLib.insertPasskey(env, {
      userId: 'u1', credentialIdB64: 'AAAA', publicKeyB64: 'BBBB', name: 'k', transports: 'internal',
    });
    expect(r.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(env.ACCOUNTS_DB.prepare).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO passkeys'));
  });

  it('insertPasskey stores the counter and joins a transports array', async () => {
    const env = { ACCOUNTS_DB: makeD1() };
    await passkeyLib.insertPasskey(env, {
      userId: 'u1', credentialIdB64: 'AAAA', publicKeyB64: 'BBBB', counter: 3, transports: ['internal', 'hybrid'],
    });
    const args = boundArgs(env.ACCOUNTS_DB, 'INSERT INTO passkeys');
    expect(args[4]).toBe(3);
    expect(args[5]).toBe('internal,hybrid');
  });

  it('transportList maps an empty array, a string and nothing', () => {
    expect(passkeyLib.transportList([])).toBeNull();
    expect(passkeyLib.transportList('usb')).toBe('usb');
    expect(passkeyLib.transportList(undefined)).toBeNull();
  });

  it('bumpPasskeyUsage swallows D1 errors and returns {ok:false}', async () => {
    const env = {
      ACCOUNTS_DB: {
        prepare: vi.fn(() => ({
          bind: vi.fn(() => ({ run: vi.fn().mockRejectedValue(new Error('d1 down')) })),
        })),
      },
    };
    const r = await passkeyLib.bumpPasskeyUsage(env, 'AAAA', 5);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('d1 down');
  });

  it('bumpPasskeyUsage reports ok on success', async () => {
    const env = { ACCOUNTS_DB: makeD1() };
    const r = await passkeyLib.bumpPasskeyUsage(env, 'AAAA', 5);
    expect(r.ok).toBe(true);
  });
});

// ── register/begin ──────────────────────────────────────────────

describe('POST /api/auth/passkey/register/begin', () => {
  it('OPTIONS preflight returns 204', async () => {
    const res = await registerBeginModule.onRequestOptions();
    expect(res.status).toBe(204);
  });

  it('returns 503 when launch is gated', async () => {
    const env = freshEnv({ LAUNCH_PUBLIC: '0' });
    const res = await registerBeginModule.onRequestPost({ request: makeRequest({ body: { email: 'a@b.com' } }), env });
    expect(res.status).toBe(503);
  });

  it('returns 503 when ACCOUNTS_DB is missing', async () => {
    const env = freshEnv({ ACCOUNTS_DB: undefined });
    const res = await registerBeginModule.onRequestPost({ request: makeRequest({ body: { email: 'a@b.com' } }), env });
    expect(res.status).toBe(503);
  });

  it('returns 400 on bad JSON body', async () => {
    const env = freshEnv();
    const req = makeRequest();
    req.json = async () => { throw new Error('boom'); };
    const res = await registerBeginModule.onRequestPost({ request: req, env });
    expect(res.status).toBe(400);
  });

  it('returns 400 invalid_input on missing/bad email (signup path)', async () => {
    const env = freshEnv();
    const res = await registerBeginModule.onRequestPost({
      request: makeRequest({ body: { email: 'not-an-email' } }), env,
    });
    expect(res.status).toBe(400);
  });

  it('returns 409 email_exists when the email already has an account', async () => {
    const env = freshEnv({
      ACCOUNTS_DB: makeD1({ first: async () => ({ id: 'existing-user' }) }),
    });
    const res = await registerBeginModule.onRequestPost({
      request: makeRequest({ body: { email: 'already@here.com' } }), env,
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('email_exists');
  });

  it('signup path — happy: returns PublicKeyCredentialCreationOptions', async () => {
    const env = freshEnv();
    const res = await registerBeginModule.onRequestPost({
      request: makeRequest({ body: { email: 'new@example.com' } }), env,
    });
    expect(res.status).toBe(200);
    const opts = await res.json();
    expect(opts.rp.id).toBe('cloudcdn.pro');
    expect(opts.user.name).toBe('new@example.com');
    expect(opts.challenge).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(opts.pubKeyCredParams).toEqual(expect.arrayContaining([
      expect.objectContaining({ alg: -7 }),
    ]));
    expect(opts.excludeCredentials).toEqual([]);
  });

  it('add-device path — uses session user, populates excludeCredentials', async () => {
    let n = 0;
    const env = freshEnv({
      ACCOUNTS_DB: makeD1({
        first: async () => {
          n++;
          // 1st: getCurrentSession → returns session row
          if (n === 1) {
            return {
              token_hash: 'h', user_id: 'u1', account_id: 'a1',
              expires_at: Math.floor(Date.now() / 1000) + 3600, revoked_at: null,
              email: 'session@ex.com', name: 'X', email_verified_at: null,
              account_id_full: 'a1', account_name: 'A', plan: 'free', monthly_cap_usd: 0,
            };
          }
          // 2nd: user lookup by email
          if (n === 2) return { id: 'u1' };
          return null;
        },
        all: async () => ({ results: [
          { credential_id: new Uint8Array([1, 2]).buffer, transports: null },
        ] }),
      }),
    });
    const res = await registerBeginModule.onRequestPost({
      request: makeRequest({ cookie: '__Host-cdn_session=tok' }), env,
    });
    expect(res.status).toBe(200);
    const opts = await res.json();
    expect(opts.user.name).toBe('session@ex.com');
    expect(opts.excludeCredentials.length).toBe(1);
  });
});

// ── register/complete ───────────────────────────────────────────

describe('POST /api/auth/passkey/register/complete', () => {
  it('OPTIONS preflight returns 204', async () => {
    const res = await registerCompleteModule.onRequestOptions();
    expect(res.status).toBe(204);
  });

  it('returns 503 when launch is gated', async () => {
    const env = freshEnv({ LAUNCH_PUBLIC: '0' });
    const res = await registerCompleteModule.onRequestPost({ request: makeRequest({ body: {} }), env });
    expect(res.status).toBe(503);
  });

  it('returns 503 when ACCOUNTS_DB is missing', async () => {
    const env = freshEnv({ ACCOUNTS_DB: undefined });
    const res = await registerCompleteModule.onRequestPost({ request: makeRequest({ body: {} }), env });
    expect(res.status).toBe(503);
  });

  it('returns 400 on bad JSON', async () => {
    const env = freshEnv();
    const req = makeRequest();
    req.json = async () => { throw new Error('boom'); };
    const res = await registerCompleteModule.onRequestPost({ request: req, env });
    expect(res.status).toBe(400);
  });

  it('returns 400 invalid_input when the credential JSON is missing', async () => {
    const env = freshEnv();
    const res = await registerCompleteModule.onRequestPost({
      request: makeRequest({ body: { credentialId: 'x', publicKey: 'y', challenge: 'z', email: 'a@b.com' } }), env,
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_input');
  });

  it('returns 400 invalid_registration over a challenge it did not issue', async () => {
    const env = freshEnv();
    const a = await softAuthenticator();
    const res = await registerCompleteModule.onRequestPost({
      request: makeRequest({ body: { response: a.register('tampered'), email: 'a@b.com' } }), env,
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_registration');
    expect(env.ACCOUNTS_DB.batch).not.toHaveBeenCalled();
  });

  it('returns 400 invalid_registration for another origin', async () => {
    const env = freshEnv();
    const a = await softAuthenticator();
    const challenge = await passkeysSourceModule.issueChallenge(env.DASHBOARD_SECRET, 'register');
    const res = await registerCompleteModule.onRequestPost({
      request: makeRequest({ body: { response: a.register(challenge, { origin: 'https://evil.example' }), email: 'a@b.com' } }), env,
    });
    expect((await res.json()).error.code).toBe('invalid_registration');
  });

  it('signup path — happy: 201 + cookies, and the verified key is stored', async () => {
    const env = freshEnv();
    const a = await softAuthenticator();
    const res = await registerCompleteModule.onRequestPost({
      request: makeRequest({ body: { response: await registration(env, a), email: 'new-passkey@ex.com', name: 'Mac' } }), env,
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.user.email).toBe('new-passkey@ex.com');
    expect(body.account.plan).toBe('free');
    expect(body.apiKey.reveal_via).toBe('POST /api/auth/signup/reveal');
    expect(body.redirectTo).toBe('/onboarding');
    const setCookie = res.headers.get('set-cookie');
    expect(setCookie).toContain('__Host-cdn_session=');
    expect(setCookie).toContain('cdn_signup_reveal=');
    const args = boundArgs(env.ACCOUNTS_DB, 'INSERT INTO passkeys');
    expect(b64url(args[2])).toBe(a.id);
    expect(b64url(args[3])).toBe(a.coseB64);
    expect(args[5]).toBe('internal');
  });

  it('signup path — 409 when email already exists (pre-batch check)', async () => {
    const env = freshEnv({ ACCOUNTS_DB: makeD1({ first: async () => ({ id: 'existing' }) }) });
    const response = await registration(env, await softAuthenticator());
    const res = await registerCompleteModule.onRequestPost({
      request: makeRequest({ body: { response, email: 'taken@ex.com' } }), env,
    });
    expect(res.status).toBe(409);
  });

  it.each([
    ['UNIQUE constraint failed', 409],
    ['database is locked', 500],
  ])('signup path — batch failure "%s" returns %i', async (message, status) => {
    const env = freshEnv({
      ACCOUNTS_DB: {
        prepare: vi.fn(() => ({ bind: vi.fn(() => ({ first: vi.fn().mockResolvedValue(null), run: vi.fn(), all: vi.fn().mockResolvedValue({ results: [] }) })) })),
        batch: vi.fn().mockRejectedValue(new Error(message)),
      },
    });
    const response = await registration(env, await softAuthenticator());
    const res = await registerCompleteModule.onRequestPost({
      request: makeRequest({ body: { response, email: 'race@ex.com' } }), env,
    });
    expect(res.status).toBe(status);
  });

  it('signup path — 400 when email is missing', async () => {
    const env = freshEnv();
    const response = await registration(env, await softAuthenticator());
    const res = await registerCompleteModule.onRequestPost({ request: makeRequest({ body: { response } }), env });
    expect(res.status).toBe(400);
  });

  it('add-device path — session present, returns 200 ok + audit event', async () => {
    const env = freshEnv({
      ACCOUNTS_DB: makeD1({
        first: async () => ({
          token_hash: 'h', user_id: 'u1', account_id: 'a1',
          expires_at: Math.floor(Date.now() / 1000) + 3600, revoked_at: null,
          email: 'session@ex.com', name: 'X', email_verified_at: null,
          account_id_full: 'a1', account_name: 'A', plan: 'free', monthly_cap_usd: 0,
        }),
      }),
    });
    const response = await registration(env, await softAuthenticator());
    const res = await registerCompleteModule.onRequestPost({
      request: makeRequest({ cookie: '__Host-cdn_session=tok', body: { response, name: 'YubiKey' } }), env,
    });
    expect(res.status).toBe(200);
    expect((await res.json()).mode).toBe('add-device');
  });
});

// ── auth/begin ───────────────────────────────────────────────────

describe('POST /api/auth/passkey/auth/begin', () => {
  it('OPTIONS returns 204', async () => {
    const res = await authBeginModule.onRequestOptions();
    expect(res.status).toBe(204);
  });

  it('returns 503 when ACCOUNTS_DB is missing', async () => {
    const env = freshEnv({ ACCOUNTS_DB: undefined });
    const res = await authBeginModule.onRequestPost({ request: makeRequest({ body: {} }), env });
    expect(res.status).toBe(503);
  });

  it('no email → empty allowCredentials (discoverable flow)', async () => {
    const env = freshEnv();
    const res = await authBeginModule.onRequestPost({ request: makeRequest({ body: {} }), env });
    expect(res.status).toBe(200);
    const opts = await res.json();
    expect(opts.allowCredentials).toEqual([]);
    expect(opts.challenge).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('unknown email → empty allowCredentials (no enumeration leak)', async () => {
    const env = freshEnv({ ACCOUNTS_DB: makeD1({ first: async () => null }) });
    const res = await authBeginModule.onRequestPost({ request: makeRequest({ body: { email: 'nobody@ex.com' } }), env });
    expect(res.status).toBe(200);
    expect((await res.json()).allowCredentials).toEqual([]);
  });

  it('known email → allowCredentials populated', async () => {
    let n = 0;
    const env = freshEnv({
      ACCOUNTS_DB: makeD1({
        first: async () => { n++; return n === 1 ? { id: 'u1' } : null; },
        all: async () => ({ results: [
          { credential_id: new Uint8Array([1, 2, 3]).buffer, transports: 'internal' },
        ] }),
      }),
    });
    const res = await authBeginModule.onRequestPost({ request: makeRequest({ body: { email: 'known@ex.com' } }), env });
    const opts = await res.json();
    expect(opts.allowCredentials).toHaveLength(1);
  });

  it('tolerates a malformed body without crashing', async () => {
    const env = freshEnv();
    const req = makeRequest();
    req.json = async () => { throw new Error('not json'); };
    const res = await authBeginModule.onRequestPost({ request: req, env });
    expect(res.status).toBe(200);
  });
});

// ── auth/complete ───────────────────────────────────────────────

describe('POST /api/auth/passkey/auth/complete', () => {
  it('OPTIONS returns 204', async () => {
    const res = await authCompleteModule.onRequestOptions();
    expect(res.status).toBe(204);
  });

  it('returns 503 when ACCOUNTS_DB is missing', async () => {
    const env = freshEnv({ ACCOUNTS_DB: undefined });
    const res = await authCompleteModule.onRequestPost({ request: makeRequest({ body: {} }), env });
    expect(res.status).toBe(503);
  });

  it('returns 400 on bad JSON', async () => {
    const env = freshEnv();
    const req = makeRequest();
    req.json = async () => { throw new Error('boom'); };
    const res = await authCompleteModule.onRequestPost({ request: req, env });
    expect(res.status).toBe(400);
  });

  it('returns 400 when the credential JSON is missing (pre-v0.0.33 shape)', async () => {
    const env = freshEnv();
    const res = await authCompleteModule.onRequestPost({
      request: makeRequest({ body: { credentialId: 'A', challenge: 'bad.token', authenticatorData: 'a', signature: 's', clientDataJSON: 'c' } }), env,
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_input');
  });

  it('returns 401 unknown_credential when the credential is not in the DB', async () => {
    const env = freshEnv({ ACCOUNTS_DB: makeD1({ first: async () => null }) });
    const response = await login(env, await softAuthenticator());
    const res = await authCompleteModule.onRequestPost({ request: makeRequest({ body: { response } }), env });
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('unknown_credential');
  });

  it('happy path — verifies the assertion, stores the new counter, mints a session', async () => {
    const a = await softAuthenticator();
    a.setCounter(12);
    const env = freshEnv({ ACCOUNTS_DB: d1Rows(passkeyRow(a, { sign_count: 11 }), { id: 'a1', name: 'A', plan: 'free', monthly_cap_usd: 0 }) });
    const res = await authCompleteModule.onRequestPost({ request: makeRequest({ body: { response: await login(env, a) } }), env });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user.email).toBe('p@ex.com');
    expect(body.account.id).toBe('a1');
    expect(body.verification).toBe('verified');
    expect(res.headers.get('set-cookie')).toContain('__Host-cdn_session=');
    expect(res.headers.get('X-Passkey-Verification')).toBe('verified');
    expect(boundArgs(env.ACCOUNTS_DB, 'UPDATE passkeys SET sign_count')[0]).toBe(12);
  });

  it('accepts a key stored as SPKI before v0.0.33', async () => {
    const a = await softAuthenticator();
    const env = freshEnv({ ACCOUNTS_DB: d1Rows(passkeyRow(a, { public_key: fromB64url(a.spkiB64).buffer })) });
    const res = await authCompleteModule.onRequestPost({ request: makeRequest({ body: { response: await login(env, a) } }), env });
    expect(res.status).toBe(200);
    expect((await res.json()).account).toBeNull();
  });

  it.each([
    ['a counter lower than the stored one', { sign_count: 5 }, { counter: 3 }],
    ['no user presence', {}, { flags: 0 }],
    ['another origin', {}, { origin: 'https://evil.example' }],
    ['a stored key that is neither COSE nor SPKI', { public_key: new Uint8Array([1]).buffer }, {}],
  ])('fails closed on %s', async (_l, row, opts) => {
    const a = await softAuthenticator();
    a.setCounter(opts.counter ?? 0);
    const env = freshEnv({ ACCOUNTS_DB: d1Rows(passkeyRow(a, row)) });
    const res = await authCompleteModule.onRequestPost({ request: makeRequest({ body: { response: await login(env, a, opts) } }), env });
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('invalid_assertion');
    expect(res.headers.get('X-Passkey-Verification')).toBeNull();
  });

  it('refuses a challenge issued for registration', async () => {
    const a = await softAuthenticator();
    const env = freshEnv({ ACCOUNTS_DB: d1Rows(passkeyRow(a)) });
    const challenge = await passkeysSourceModule.issueChallenge(env.DASHBOARD_SECRET, 'register');
    const res = await authCompleteModule.onRequestPost({ request: makeRequest({ body: { response: await a.login(challenge) } }), env });
    expect(res.status).toBe(401);
  });

  it('surfaces sign-counter save failure via response header', async () => {
    const a = await softAuthenticator();
    const rows = [passkeyRow(a), { id: 'a1', name: 'A', plan: 'free', monthly_cap_usd: 0 }];
    let updateCallCount = 0;
    const env = freshEnv({
      ACCOUNTS_DB: {
        prepare: vi.fn((sql) => ({
          bind: vi.fn(() => ({
            first: vi.fn(async () => rows.shift() ?? null),
            run: vi.fn(async () => {
              if (sql.includes('UPDATE passkeys SET sign_count')) { updateCallCount++; throw new Error('quota'); }
              return { success: true };
            }),
          })),
        })),
        batch: vi.fn(),
      },
    });
    const res = await authCompleteModule.onRequestPost({ request: makeRequest({ body: { response: await login(env, a) } }), env });
    expect(res.status).toBe(200);
    expect(updateCallCount).toBe(1);
    expect(res.headers.get('X-Passkey-Counter-Save')).toContain('failed');
  });
});
