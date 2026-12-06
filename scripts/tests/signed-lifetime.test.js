// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// A signed URL may not live longer than the configured maximum
// (SIGNED_URL_MAX_TTL_SECONDS, default 365 days), so a leaked URL cannot
// be good for decades.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { createHmac } from 'node:crypto';

const { onRequestGet, DEFAULT_MAX_TTL_SECONDS } = await import('../../functions/api/signed.js');

const SECRET = 'test-secret-key-for-hmac-256';
const originalFetch = globalThis.fetch;
const DAY = 86400;

function call(path, expires, env = {}) {
  const sig = createHmac('sha256', SECRET).update(`${path}:${expires}`).digest('hex');
  const qs = new URLSearchParams({ path, expires: String(expires), sig }).toString();
  return onRequestGet({
    request: {
      url: `https://cloudcdn.pro/api/signed?${qs}`,
      headers: new Headers({ 'cf-connecting-ip': '203.0.113.10' }),
    },
    env: { SIGNED_URL_SECRET: SECRET, ...env },
  });
}

const now = () => Math.floor(Date.now() / 1000);

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('GET /api/signed maximum lifetime', () => {
  it('defaults the maximum to 365 days', () => {
    expect(DEFAULT_MAX_TTL_SECONDS).toBe(365 * DAY);
  });

  it('serves a URL inside the default maximum', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    const res = await call('/files/a.pdf', now() + 364 * DAY);
    expect(res.status).toBe(200);
  });

  it('refuses a correctly signed URL that expires past the default maximum', async () => {
    globalThis.fetch = vi.fn();
    const res = await call('/files/a.pdf', now() + 366 * DAY);
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('Expiry too far in the future');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('refuses the far-future expiry the forgery produced', async () => {
    globalThis.fetch = vi.fn();
    const res = await call('/files/a.pdf', 4102444800); // 2100-01-01
    expect(res.status).toBe(403);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('honours a configured maximum', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    const env = { SIGNED_URL_MAX_TTL_SECONDS: String(7 * DAY) };
    expect((await call('/files/a.pdf', now() + 6 * DAY, env)).status).toBe(200);
    expect((await call('/files/a.pdf', now() + 8 * DAY, env)).status).toBe(403);
  });

  it.each(['', '0', '-5', 'abc', '1.5'])(
    'falls back to the default for the unusable setting %j',
    async (value) => {
      globalThis.fetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
      const env = { SIGNED_URL_MAX_TTL_SECONDS: value };
      expect((await call('/files/a.pdf', now() + 300 * DAY, env)).status).toBe(200);
      expect((await call('/files/a.pdf', now() + 400 * DAY, env)).status).toBe(403);
    },
  );
});
