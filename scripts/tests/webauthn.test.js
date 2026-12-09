// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Passkey verification through @simplewebauthn/server, driven by a
// software authenticator so every check runs on real signatures.

import { describe, it, expect } from 'vitest';
import { verifyPasskeyRegistration, verifyPasskeyLogin, toCoseKey } from '../../functions/api/_webauthn.js';
import { softAuthenticator, b64url } from './support/soft-authenticator.js';

const RP = { origin: 'https://cloudcdn.pro', rpId: 'cloudcdn.pro' };
const CHALLENGE = b64url(new TextEncoder().encode('signed-challenge-token'));
const accept = async (c) => c === CHALLENGE;

describe('verifyPasskeyRegistration', () => {
  it('returns the credential id, COSE public key, counter and transports', async () => {
    const a = await softAuthenticator();
    const r = await verifyPasskeyRegistration({ response: a.register(CHALLENGE), isChallengeValid: accept, ...RP });
    expect(r).toMatchObject({ ok: true, credentialId: a.id, publicKeyB64: a.coseB64, counter: 0, transports: ['internal'] });
  });

  it.each([
    ['another origin', (a) => a.register(CHALLENGE, { origin: 'https://evil.example' })],
    ['a challenge we did not issue', (a) => a.register(b64url(new TextEncoder().encode('forged')))],
    ['no user presence', (a) => a.register(CHALLENGE, { flags: 0 })],
  ])('refuses %s', async (_l, make) => {
    const a = await softAuthenticator();
    const r = await verifyPasskeyRegistration({ response: make(a), isChallengeValid: accept, ...RP });
    expect(r.ok).toBe(false);
    expect(r.reason).toBeTruthy();
  });

  it('refuses a credential made for another relying party', async () => {
    const a = await softAuthenticator({ rpId: 'evil.example', origin: 'https://cloudcdn.pro' });
    expect((await verifyPasskeyRegistration({ response: a.register(CHALLENGE), isChallengeValid: accept, ...RP })).ok).toBe(false);
  });

  it('returns no transports when the browser sends none', async () => {
    const a = await softAuthenticator();
    const response = a.register(CHALLENGE);
    delete response.response.transports;
    const r = await verifyPasskeyRegistration({ response, isChallengeValid: accept, ...RP });
    expect(r.ok && r.transports).toEqual([]);
  });

  it('refuses a malformed response without throwing', async () => {
    expect((await verifyPasskeyRegistration({ response: { id: 'x', response: {} }, isChallengeValid: accept, ...RP })).ok).toBe(false);
  });
});

describe('verifyPasskeyLogin', () => {
  async function login(a, { stored, ...opts } = {}) {
    const response = await a.login(CHALLENGE, opts);
    return verifyPasskeyLogin({ response, isChallengeValid: accept, ...RP, stored: { publicKeyB64: a.coseB64, counter: 0, ...stored } });
  }

  it('accepts a signature from the stored COSE key and returns the new counter', async () => {
    const a = await softAuthenticator();
    a.setCounter(7);
    expect(await login(a)).toMatchObject({ ok: true, newCounter: 7 });
  });

  it('accepts a legacy credential stored as SPKI', async () => {
    const a = await softAuthenticator();
    expect((await login(a, { stored: { publicKeyB64: a.spkiB64 } })).ok).toBe(true);
  });

  it('refuses a counter that went backwards (a cloned authenticator)', async () => {
    const a = await softAuthenticator();
    a.setCounter(3);
    expect((await login(a, { stored: { counter: 5 } })).ok).toBe(false);
  });

  // Synced passkeys (iCloud Keychain, Google Password Manager) always
  // report 0, which WebAuthn defines as "no counter". Before v0.0.33 the
  // dashboard stored a login count in signCount, so such a passkey met a
  // stored 23 and could no longer sign in.
  it('accepts an authenticator without a counter over a stored count', async () => {
    const a = await softAuthenticator();
    expect(await login(a, { stored: { counter: 23 } })).toMatchObject({ ok: true, newCounter: 0 });
  });

  it.each([
    ['not base64url', '!!!'],
    ['too short to hold a counter', 'AAAA'],
  ])('refuses authenticator data that is %s', async (_l, authenticatorData) => {
    const a = await softAuthenticator();
    const response = await a.login(CHALLENGE);
    response.response.authenticatorData = authenticatorData;
    const r = await verifyPasskeyLogin({ response, isChallengeValid: accept, ...RP, stored: { publicKeyB64: a.coseB64, counter: 23 } });
    expect(r.ok).toBe(false);
  });

  it.each([
    ['another origin', { origin: 'https://evil.example' }],
    ['no user presence', { flags: 0 }],
  ])('refuses %s', async (_l, opts) => {
    expect((await login(await softAuthenticator(), opts)).ok).toBe(false);
  });

  it('refuses a key made for another relying party', async () => {
    const a = await softAuthenticator({ rpId: 'evil.example', origin: 'https://cloudcdn.pro' });
    expect((await login(a)).ok).toBe(false);
  });

  it("refuses another authenticator's signature", async () => {
    const a = await softAuthenticator();
    const b = await softAuthenticator();
    expect((await login(a, { stored: { publicKeyB64: b.coseB64 } })).ok).toBe(false);
  });
});

describe('toCoseKey', () => {
  it('passes COSE through and converts ES256 SPKI to the same COSE key', async () => {
    const a = await softAuthenticator();
    const fromB = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    expect(b64url(await toCoseKey(fromB(a.coseB64)))).toBe(a.coseB64);
    expect(b64url(await toCoseKey(fromB(a.spkiB64)))).toBe(a.coseB64);
  });

  it('converts an RS256 SPKI key', async () => {
    const { publicKey } = await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    const cose = await toCoseKey(new Uint8Array(await crypto.subtle.exportKey('spki', publicKey)));
    expect(cose[0]).toBe(0xa4); // map of 4: kty, alg, n, e
  });

  it('returns null for bytes that are neither', async () => {
    expect(await toCoseKey(new Uint8Array([0x30, 1, 2]))).toBeNull();
  });
});
