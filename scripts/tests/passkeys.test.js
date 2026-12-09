// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi } from 'vitest';
import { softAuthenticator, b64url } from './support/soft-authenticator.js';

const passkeysModule = await import('../../functions/api/passkeys/index.js');
const { onRequestPost, onRequestGet, onRequestDelete, onRequestOptions } = passkeysModule;

function makeKV(data = {}) {
  const store = { ...data };
  return {
    get: vi.fn(key => Promise.resolve(store[key] || null)),
    put: vi.fn((key, val) => { store[key] = val; return Promise.resolve(); }),
    delete: vi.fn(key => { delete store[key]; return Promise.resolve(); }),
  };
}

function makeCtx(path, method = 'POST', options = {}) {
  const h = new Headers();
  if (options.key) h.set('AccountKey', options.key);
  const kv = options.kv || makeKV();
  return {
    request: new Request(`https://cloudcdn.pro/api/passkeys${path}`, {
      method,
      headers: h,
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    }),
    env: {
      ACCOUNT_KEY: options.accountKey ?? 'admin-key',
      RATE_KV: kv,
      DASHBOARD_SECRET: options.dashboardSecret ?? 'test-secret',
    },
  };
}


async function challengeFor(flow, kv) {
  const ctx = flow === 'register'
    ? makeCtx('/register/begin', 'POST', { key: 'admin-key', kv })
    : makeCtx('/auth/begin', 'POST', { kv });
  return (await (await onRequestPost(ctx)).json()).challenge;
}

// Store a credential for a fresh authenticator and sign a real login.
async function validAuthentication(kv, { stored = {}, loginOpts = {}, counter = 0 } = {}) {
  const a = await softAuthenticator();
  a.setCounter(counter);
  await kv.put('passkeys:credentials', JSON.stringify([{
    credentialId: a.id, publicKey: a.coseB64, signCount: 0, ...stored,
  }]));
  const challenge = await challengeFor('auth', kv);
  return { a, body: { response: await a.login(challenge, loginOpts) } };
}


describe('Passkeys API', () => {
  describe('POST /api/passkeys/register/begin', () => {
    it('returns 401 without AccountKey', async () => {
      const ctx = makeCtx('/register/begin');
      const res = await onRequestPost(ctx);
      expect(res.status).toBe(401);
    });

    it('returns challenge and options', async () => {
      const ctx = makeCtx('/register/begin', 'POST', { key: 'admin-key' });
      const res = await onRequestPost(ctx);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.challenge).toBeTruthy();
      expect(json.rp.name).toBe('CloudCDN');
      expect(json.pubKeyCredParams).toBeInstanceOf(Array);
      expect(json.pubKeyCredParams.length).toBeGreaterThan(0);
    });

    it('issues stateless challenge without touching KV', async () => {
      const kv = makeKV();
      const ctx = makeCtx('/register/begin', 'POST', { key: 'admin-key', kv });
      const res = await onRequestPost(ctx);
      const json = await res.json();
      expect(json.challenge).toBeTruthy();
      // No challenge KV writes — stateless model avoids the KV daily quota.
      const challengePuts = kv.put.mock.calls.filter(c => c[0].startsWith('passkeys:challenge:'));
      expect(challengePuts).toHaveLength(0);
    });
  });

  describe('POST /api/passkeys/register/complete', () => {
    it('returns 401 without AccountKey', async () => {
      const res = await onRequestPost(makeCtx('/register/complete', 'POST', { body: {} }));
      expect(res.status).toBe(401);
    });

    it('rejects a body without the credential JSON', async () => {
      const res = await onRequestPost(makeCtx('/register/complete', 'POST', { key: 'admin-key', body: {} }));
      expect(res.status).toBe(400);
    });

    it('refuses the pre-v0.0.33 shape that sent a bare public key', async () => {
      const res = await onRequestPost(makeCtx('/register/complete', 'POST', {
        key: 'admin-key', body: { credentialId: 'cred-1', publicKey: 'pk-1', challenge: 'x' },
      }));
      expect(res.status).toBe(400);
    });

    it('refuses an attestation over a challenge it did not issue', async () => {
      const a = await softAuthenticator();
      const kv = makeKV();
      const res = await onRequestPost(makeCtx('/register/complete', 'POST', {
        key: 'admin-key', kv, body: { response: a.register(b64url(new TextEncoder().encode('forged'))) },
      }));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toContain('could not be verified');
      expect(kv.put).not.toHaveBeenCalled();
    });

    it('refuses an attestation made for another origin', async () => {
      const a = await softAuthenticator();
      const kv = makeKV();
      const challenge = await challengeFor('register', kv);
      const res = await onRequestPost(makeCtx('/register/complete', 'POST', {
        key: 'admin-key', kv, body: { response: a.register(challenge, { origin: 'https://evil.example' }) },
      }));
      expect(res.status).toBe(400);
    });

    it('stores the verified COSE key, counter and transports', async () => {
      const a = await softAuthenticator();
      const kv = makeKV();
      const challenge = await challengeFor('register', kv);
      const res = await onRequestPost(makeCtx('/register/complete', 'POST', {
        key: 'admin-key', kv, body: { response: a.register(challenge), name: 'My YubiKey' },
      }));
      expect(res.status).toBe(201);
      expect((await res.json()).ok).toBe(true);
      const [stored] = JSON.parse(await kv.get('passkeys:credentials'));
      expect(stored).toMatchObject({
        credentialId: a.id, publicKey: a.coseB64, signCount: 0, transports: ['internal'], name: 'My YubiKey',
      });
    });
  });

  describe('POST /api/passkeys/auth/begin', () => {
    it('returns challenge and allowed credentials', async () => {
      const kv = makeKV({ 'passkeys:credentials': JSON.stringify([{ credentialId: 'cred-1' }]) });
      const res = await onRequestPost(makeCtx('/auth/begin', 'POST', { kv }));
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.challenge).toBeTruthy();
      expect(json.allowCredentials).toHaveLength(1);
      expect(json.allowCredentials[0].id).toBe('cred-1');
    });
  });

  describe('POST /api/passkeys/auth/complete', () => {
    it('rejects a body without the credential JSON', async () => {
      const res = await onRequestPost(makeCtx('/auth/complete', 'POST', { body: { credentialId: 'cred-1', challenge: 'bad' } }));
      expect(res.status).toBe(400);
    });

    it('rejects unknown credential', async () => {
      const kv = makeKV({ 'passkeys:credentials': '[]' });
      const a = await softAuthenticator();
      const body = { response: await a.login(await challengeFor('auth', kv)) };
      const res = await onRequestPost(makeCtx('/auth/complete', 'POST', { kv, body }));
      expect(res.status).toBe(401);
    });

    it('authenticates a real assertion and sets the admin session cookie', async () => {
      const kv = makeKV();
      const { body } = await validAuthentication(kv);
      const res = await onRequestPost(makeCtx('/auth/complete', 'POST', { kv, body }));
      expect(res.status).toBe(200);
      expect(res.headers.get('X-Passkey-Verification')).toBe('verified');
      const cookie = res.headers.get('Set-Cookie');
      expect(cookie).toContain('__Host-cdn_admin=');
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('Secure');
      expect(cookie).toContain('SameSite=Strict');
      expect(cookie).toContain('Path=/');
    });

    it('stores the counter the authenticator reported', async () => {
      const kv = makeKV();
      const a = await softAuthenticator();
      await kv.put('passkeys:credentials', JSON.stringify([{ credentialId: a.id, publicKey: a.coseB64, signCount: 4 }]));
      a.setCounter(9);
      const body = { response: await a.login(await challengeFor('auth', kv)) };
      expect((await onRequestPost(makeCtx('/auth/complete', 'POST', { kv, body }))).status).toBe(200);
      expect(JSON.parse(await kv.get('passkeys:credentials'))[0].signCount).toBe(9);
    });

    it('refuses a counter lower than the stored one (a cloned authenticator)', async () => {
      const kv = makeKV();
      const { body } = await validAuthentication(kv, { stored: { signCount: 5 }, counter: 3 });
      const res = await onRequestPost(makeCtx('/auth/complete', 'POST', { kv, body }));
      expect(res.status).toBe(401);
      expect((await res.json()).error).toContain('verification failed');
    });

    // Before v0.0.33 signCount held a login count; a synced passkey always
    // reports 0, so production refused it with "counter value 0 was lower
    // than expected 23".
    it('signs in a passkey without a counter over a pre-v0.0.33 login count, and clears it', async () => {
      const kv = makeKV();
      const { body } = await validAuthentication(kv, { stored: { signCount: 23 } });
      const res = await onRequestPost(makeCtx('/auth/complete', 'POST', { kv, body }));
      expect(res.status).toBe(200);
      expect(JSON.parse(await kv.get('passkeys:credentials'))[0].signCount).toBe(0);
    });

    it('refuses an assertion without user presence', async () => {
      const kv = makeKV();
      const { body } = await validAuthentication(kv, { loginOpts: { flags: 0 } });
      expect((await onRequestPost(makeCtx('/auth/complete', 'POST', { kv, body }))).status).toBe(401);
    });

    it('refuses an assertion from another origin', async () => {
      const kv = makeKV();
      const { body } = await validAuthentication(kv, { loginOpts: { origin: 'https://attacker.example' } });
      const res = await onRequestPost(makeCtx('/auth/complete', 'POST', { kv, body }));
      expect(res.status).toBe(401);
      expect(res.headers.get('X-Passkey-Verification')).toBeNull();
    });

    it('still accepts a credential stored as SPKI before v0.0.33', async () => {
      const kv = makeKV();
      const a = await softAuthenticator();
      await kv.put('passkeys:credentials', JSON.stringify([{ credentialId: a.id, publicKey: a.spkiB64, signCount: 0 }]));
      const body = { response: await a.login(await challengeFor('auth', kv)) };
      expect((await onRequestPost(makeCtx('/auth/complete', 'POST', { kv, body }))).status).toBe(200);
    });

    it('refuses a stored key that is neither COSE nor SPKI', async () => {
      const kv = makeKV();
      const { body } = await validAuthentication(kv, { stored: { publicKey: b64url(new Uint8Array([0xde, 0xad])) } });
      const res = await onRequestPost(makeCtx('/auth/complete', 'POST', { kv, body }));
      expect(res.status).toBe(401);
      expect((await res.json()).detail).toContain('neither COSE nor SPKI');
    });

    it('rejects a challenge issued for the register flow (cross-flow replay defence)', async () => {
      const kv = makeKV();
      const a = await softAuthenticator();
      await kv.put('passkeys:credentials', JSON.stringify([{ credentialId: a.id, publicKey: a.coseB64, signCount: 0 }]));
      const body = { response: await a.login(await challengeFor('register', kv)) };
      expect((await onRequestPost(makeCtx('/auth/complete', 'POST', { kv, body }))).status).toBe(401);
    });

    it('still authenticates when KV.put fails on the counter update (best-effort)', async () => {
      // KV over its daily write quota: the passkey is real and the login
      // should not fail because a counter could not be stored.
      const a = await softAuthenticator();
      const credsList = [{ credentialId: a.id, publicKey: a.coseB64, signCount: 0 }];
      const failingKv = {
        get: vi.fn(async (key) => (key === 'passkeys:credentials' ? JSON.stringify(credsList) : null)),
        put: vi.fn(async (key) => {
          if (key === 'passkeys:credentials') throw new Error('KV put() limit exceeded for the day.');
        }),
      };
      const body = { response: await a.login(await challengeFor('auth', failingKv)) };
      const res = await onRequestPost(makeCtx('/auth/complete', 'POST', { kv: failingKv, body }));
      expect(res.status).toBe(200);
      expect(res.headers.get('Set-Cookie')).toContain('__Host-cdn_admin=');
      expect(res.headers.get('X-Passkey-Counter-Save')).toContain('KV put() limit exceeded');
    });

    it('clears the stale Path=/dashboard cookie on successful login', async () => {
      const kv = makeKV();
      const { body } = await validAuthentication(kv);
      const res = await onRequestPost(makeCtx('/auth/complete', 'POST', { kv, body }));
      const cookies = res.headers.getSetCookie();
      expect(cookies.find(c => c.includes('Path=/dashboard') && c.includes('Max-Age=0'))).toBeTruthy();
    });
  });

  describe('POST unknown path', () => {
    it('returns 404 for unknown passkey endpoint', async () => {
      const ctx = makeCtx('/unknown', 'POST');
      const res = await onRequestPost(ctx);
      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/passkeys', () => {
    it('returns 401 without AccountKey', async () => {
      const ctx = makeCtx('', 'GET');
      // GET handler needs to be called directly
      const res = await onRequestGet(ctx);
      expect(res.status).toBe(401);
    });

    it('lists registered passkeys without publicKey', async () => {
      const kv = makeKV({ 'passkeys:credentials': JSON.stringify([
        { id: 'p1', credentialId: 'c1', publicKey: 'secret-key', name: 'YubiKey', createdAt: '2026-01-01', lastUsedAt: null, signCount: 3 },
      ]) });
      const ctx = makeCtx('', 'GET', { key: 'admin-key', kv });
      const res = await onRequestGet(ctx);
      const json = await res.json();
      expect(json.Passkeys).toHaveLength(1);
      expect(json.Passkeys[0].name).toBe('YubiKey');
      expect(json.Passkeys[0].publicKey).toBeUndefined();
      expect(json.Passkeys[0].credentialId).toBeUndefined();
    });
  });

  describe('DELETE /api/passkeys', () => {
    it('removes a passkey', async () => {
      const kv = makeKV({ 'passkeys:credentials': JSON.stringify([{ id: 'p1', credentialId: 'c1' }]) });
      const ctx = makeCtx('?id=p1', 'DELETE', { key: 'admin-key', kv });
      const res = await onRequestDelete(ctx);
      expect(res.status).toBe(200);
    });

    it('returns 404 for unknown passkey', async () => {
      const kv = makeKV({ 'passkeys:credentials': '[]' });
      const ctx = makeCtx('?id=nope', 'DELETE', { key: 'admin-key', kv });
      const res = await onRequestDelete(ctx);
      expect(res.status).toBe(404);
    });
  });

  describe('OPTIONS', () => {
    it('returns 204', async () => {
      const res = await onRequestOptions();
      expect(res.status).toBe(204);
    });
  });

  describe('resilience against corrupt KV state', () => {
    it('authBegin returns empty allowCredentials when KV value is malformed JSON', async () => {
      const kv = makeKV({ 'passkeys:credentials': '{not-json' });
      const ctx = makeCtx('/auth/begin', 'POST', { kv });
      const res = await onRequestPost(ctx);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.allowCredentials).toEqual([]);
    });

    it('authBegin tolerates a non-array KV value (returns empty list)', async () => {
      const kv = makeKV({ 'passkeys:credentials': '{"oops":"object-not-array"}' });
      const ctx = makeCtx('/auth/begin', 'POST', { kv });
      const res = await onRequestPost(ctx);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.allowCredentials).toEqual([]);
    });

    it('POST returns JSON 500 (not a Worker crash) when a handler throws', async () => {
      const throwingKv = {
        get: vi.fn().mockRejectedValue(new Error('kv backplane unreachable')),
        put: vi.fn().mockRejectedValue(new Error('kv backplane unreachable')),
      };
      const ctx = makeCtx('/auth/begin', 'POST', { kv: throwingKv });
      const res = await onRequestPost(ctx);
      expect(res.status).toBe(500);
      const json = await res.json();
      expect(json.error).toBe('Passkey handler failed');
      expect(json.detail).toContain('kv backplane');
    });

    it('GET returns JSON 500 when getCredentials KV-reads throw', async () => {
      const throwingKv = {
        get: vi.fn().mockRejectedValue(new Error('storage offline')),
      };
      const ctx = makeCtx('', 'GET', { key: 'admin-key', kv: throwingKv });
      const res = await onRequestGet(ctx);
      expect(res.status).toBe(500);
      const json = await res.json();
      expect(json.error).toBe('Passkey handler failed');
    });

    it('DELETE returns JSON 500 when KV throws mid-operation', async () => {
      const throwingKv = {
        get: vi.fn().mockRejectedValue(new Error('boom')),
      };
      const ctx = makeCtx('?id=p1', 'DELETE', { key: 'admin-key', kv: throwingKv });
      const res = await onRequestDelete(ctx);
      expect(res.status).toBe(500);
      const json = await res.json();
      expect(json.error).toBe('Passkey handler failed');
    });

    it('POST routes to a JSON 404 for unknown passkey path', async () => {
      const ctx = makeCtx('/nope/unknown', 'POST');
      const res = await onRequestPost(ctx);
      expect(res.status).toBe(404);
      const json = await res.json();
      expect(json.error).toContain('Unknown passkey endpoint');
    });
  });

});
