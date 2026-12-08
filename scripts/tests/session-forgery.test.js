// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Passkey challenges were signed as `nonce.expires.type` with the same
// key as admin sessions, and session checks accepted any token whose
// parseInt() lay in the future. A challenge whose nonce began with
// digits therefore verified as a 7-day admin cookie.

import { describe, it, expect, vi } from 'vitest';
import { hmacSign, authenticateAccess } from '../../functions/api/_shared.js';
import { issueChallenge, verifyChallenge, base64urlToBuffer } from '../../functions/api/passkeys/index.js';
import { onRequest as distGate } from '../../functions/dist/_middleware.js';
import { onRequest as dashboardGate } from '../../functions/dashboard/_middleware.js';

const SECRET = 'dash-secret-0123456789abcdef0123456789';
const env = () => ({
  DASHBOARD_SECRET: SECRET,
  DASHBOARD_PASSWORD: SECRET,
  ASSETS: { fetch: vi.fn().mockResolvedValue(new Response('page', { status: 200 })) },
  RATE_KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn(), delete: vi.fn() },
});

async function forgedCookie() {
  // What an attacker gets back from /api/passkeys/auth/begin, re-framed.
  const token = '1999999999AbC-_x.1999999999.auth';
  return `cdn_session=${token}.${await hmacSign(SECRET, token)}`;
}

async function realCookie() {
  const token = `${Math.floor(Date.now() / 1000) + 3600}.${'ab'.repeat(16)}`;
  return `cdn_session=${token}.${await hmacSign(SECRET, token)}`;
}

function ctx(url, cookie) {
  const e = env();
  return {
    request: new Request(url, { headers: cookie ? { Cookie: cookie } : {} }),
    env: e,
    next: vi.fn().mockResolvedValue(new Response('next', { status: 200 })),
    params: {},
    data: {},
    waitUntil: vi.fn(),
  };
}

describe('admin session forgery', () => {
  it('authenticateAccess refuses a challenge-shaped token', async () => {
    const req = new Request('https://cloudcdn.pro/api/x', { headers: { Cookie: await forgedCookie() } });
    expect(await authenticateAccess(req, { DASHBOARD_SECRET: SECRET, STORAGE_KEY: 'k' })).toBe(false);
  });

  it('authenticateAccess still accepts a real session', async () => {
    const req = new Request('https://cloudcdn.pro/api/x', { headers: { Cookie: await realCookie() } });
    expect(await authenticateAccess(req, { DASHBOARD_SECRET: SECRET, STORAGE_KEY: 'k' })).toBe(true);
  });

  for (const [name, gate, url] of [
    ['dist', distGate, 'https://cloudcdn.pro/dist/'],
    ['dashboard', dashboardGate, 'https://cloudcdn.pro/dashboard/'],
  ]) {
    it(`${name} gate treats a forged cookie like no cookie`, async () => {
      const anon = await gate(ctx(url));
      const forged = await gate(ctx(url, await forgedCookie()));
      expect(forged.status).toBe(anon.status);
      expect(forged.headers.get('location')).toBe(anon.headers.get('location'));
    });

    it(`${name} gate lets a real session through`, async () => {
      const anon = await gate(ctx(url));
      const real = await gate(ctx(url, await realCookie()));
      expect(real.status === anon.status && real.headers.get('location') === anon.headers.get('location')).toBe(false);
    });
  }

  it('a challenge signature is not a session signature', async () => {
    const blob = new TextDecoder().decode(base64urlToBuffer(await issueChallenge(SECRET, 'auth')));
    const [nonce, expires, type, sig] = blob.split('.');
    expect(sig).not.toBe(await hmacSign(SECRET, `${nonce}.${expires}.${type}`));
  });

  it('challenges still round-trip', async () => {
    const c = await issueChallenge(SECRET, 'auth');
    expect(await verifyChallenge(SECRET, c, 'auth')).toBe(true);
    expect(await verifyChallenge(SECRET, c, 'register')).toBe(false);
  });
});
