// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Regression tests for two ways to stretch a legitimately signed URL to
// a path or lifetime its signer never approved.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { createHmac } from 'node:crypto';

const { onRequestGet } = await import('../../functions/api/signed.js');

const SECRET = 'test-secret-key-for-hmac-256';
const originalFetch = globalThis.fetch;

function sign(path, expires) {
  return createHmac('sha256', SECRET).update(`${path}:${expires}`).digest('hex');
}

function call(path, expires, sig) {
  const qs = new URLSearchParams({ path, expires, sig }).toString();
  return onRequestGet({
    request: {
      url: `https://cloudcdn.pro/api/signed?${qs}`,
      headers: new Headers({ 'cf-connecting-ip': '203.0.113.9' }),
    },
    env: { SIGNED_URL_SECRET: SECRET },
  });
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('GET /api/signed forgery resistance', () => {
  it('refuses an expires value with trailing text', async () => {
    // The signer approved "/files/a:4102444800-notes.txt" until `exp`.
    // Re-split at the first colon, that same signature covers the path
    // "/files/a" with expires "4102444800-notes.txt:<exp>", which
    // parseInt reads as 4102444800 (year 2100).
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('secret', { status: 200 }));
    const exp = String(Math.floor(Date.now() / 1000) + 3600);
    const sig = sign('/files/a:4102444800-notes.txt', exp);

    const res = await call('/files/a', `4102444800-notes.txt:${exp}`, sig);

    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('Invalid expires parameter');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it.each(['12.5', '+1', ' 1', '1e10', '0x10', ''])(
    'refuses the non-decimal expires %j',
    async (expires) => {
      globalThis.fetch = vi.fn();
      const res = await call('/files/a.pdf', expires, sign('/files/a.pdf', expires));
      expect(res.status).toBe(403);
      expect(globalThis.fetch).not.toHaveBeenCalled();
    },
  );

  it.each(['/files/%2e%2e/secret.pdf', '/files/%2E%2E/secret.pdf', '/files/.%2e/x'])(
    'refuses the percent-encoded dot segment in %s',
    async (path) => {
      globalThis.fetch = vi.fn();
      const exp = String(Math.floor(Date.now() / 1000) + 3600);
      const res = await call(path, exp, sign(path, exp));
      expect(res.status).toBe(403);
      expect((await res.json()).error).toBe('Invalid path format');
      expect(globalThis.fetch).not.toHaveBeenCalled();
    },
  );

  it('still serves a well-formed signed URL', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    const path = '/files/a:b report.pdf';
    const exp = String(Math.floor(Date.now() / 1000) + 3600);
    const res = await call(path, exp, sign(path, exp));
    expect(res.status).toBe(200);
  });
});
