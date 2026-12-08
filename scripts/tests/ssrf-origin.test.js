// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Endpoints that fetch a caller-supplied "relative" asset path must never
// fetch another host. `/\evil.com`, `/\t/evil.com` and `http:/\evil.com`
// all resolve to evil.com under WHATWG URL parsing.

import { describe, it, expect, vi, afterEach } from 'vitest';

const ENDPOINTS = {
  lqip: '../../functions/api/lqip.js',
  blurhash: '../../functions/api/blurhash.js',
  transform: '../../functions/api/transform.js',
  'ai/alt-text': '../../functions/api/ai/alt-text.js',
  'ai/smart-crop': '../../functions/api/ai/smart-crop.js',
  'ai/moderate': '../../functions/api/ai/moderate.js',
};

const PAYLOADS = ['/\\evil.example', '/\\/evil.example', '/\t/evil.example', '\\\\evil.example/x.png', 'http:/\\evil.example/x.png', '/%5cevil.example'];

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

function ctx(name, payload) {
  const q = new URLSearchParams({ url: payload, w: '100', width: '100', size: '16' });
  return {
    request: new Request(`https://cloudcdn.pro/api/${name}?${q}`, { headers: { 'cf-connecting-ip': '203.0.113.9', Referer: 'https://cloudcdn.pro/' } }),
    env: {
      AI: { run: vi.fn().mockResolvedValue({ description: 'x', response: 'x' }) },
      RATE_KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn() },
      ASSETS: { fetch: vi.fn().mockResolvedValue(new Response('x', { status: 404 })) },
    },
    params: {},
    waitUntil: vi.fn(),
  };
}

describe('same-origin asset fetches', () => {
  for (const [name, path] of Object.entries(ENDPOINTS)) {
    for (const payload of PAYLOADS) {
      it(`${name} never fetches another host for ${JSON.stringify(payload)}`, async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array(8), { status: 200, headers: { 'content-type': 'image/png' } }));
        globalThis.fetch = fetchMock;
        const mod = await import(path);
        await mod.onRequestGet(ctx(name, payload)).catch(() => {});
        const hosts = fetchMock.mock.calls.map(([u]) => new URL(u instanceof Request ? u.url : String(u)).hostname);
        expect(hosts.filter((h) => h !== 'cloudcdn.pro')).toEqual([]);
      });
    }
  }
});

describe('sameOriginAssetUrl', async () => {
  const { sameOriginAssetUrl } = await import('../../functions/api/_urls.js');
  it.each(PAYLOADS)('refuses %j', (p) => expect(sameOriginAssetUrl(p, 'https://cloudcdn.pro')).toBeNull());
  it.each(['https://evil.example/x.png', '//evil.example/x.png', '', null, 'clients/x.png', '/a/../x.png', '/a//x.png'])('refuses %j', (p) => {
    expect(sameOriginAssetUrl(p, 'https://cloudcdn.pro')).toBeNull();
  });
  it('accepts a normal asset path', () => {
    expect(sameOriginAssetUrl('/clients/akande/v1/logos/logo.svg', 'https://cloudcdn.pro')).toBe('https://cloudcdn.pro/clients/akande/v1/logos/logo.svg');
  });
});

describe('signed URLs', () => {
  it('refuses a validly signed path that resolves to another host', async () => {
    const mod = await import('../../functions/api/signed.js');
    const fetchMock = vi.fn().mockResolvedValue(new Response('x'));
    globalThis.fetch = fetchMock;
    const path = '/\\evil.example/x.png';
    const expires = String(Math.floor(Date.now() / 1000) + 600);
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('signed-secret'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${path}:${expires}`)));
    const sig = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
    const q = new URLSearchParams({ path, expires, sig });
    const res = await mod.onRequestGet({ request: new Request(`https://cloudcdn.pro/api/signed?${q}`), env: { SIGNED_URL_SECRET: 'signed-secret' } });
    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
