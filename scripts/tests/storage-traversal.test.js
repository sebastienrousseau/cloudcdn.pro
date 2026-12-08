// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Regression for the Storage API path traversal: a segment that still
// holds a percent-escape after one decode (`%252e%252e` -> `%2e%2e`)
// passed the `..` check, and `fetch()` then normalised it into a real
// `..` in the GitHub Contents API URL, writing outside the tenant tree.

import { describe, it, expect, vi, afterEach } from 'vitest';

const { onRequestGet, onRequestPut, onRequestDelete, onRequestHead } =
  await import('../../functions/api/storage/[[path]].js');

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

const ESCAPES = [
  ['%252e%252e', '%252e%252e'],
  ['%252E%252E', '%252E%252E'],
  ['.%252e', '.%252e'],
  ['%2e%2e', '%2e%2e'],
  ['%255c', '%255c'],
  ['%253f', '%253f'],
  ['%2523', '%2523'],
  ['.hidden', '.hidden'],
  ['.', '.'],
];

function ctx(method, segments) {
  return {
    request: new Request(`https://cloudcdn.pro/api/storage/${segments.join('/')}`, {
      method,
      headers: { AccessKey: 'storage-secret' },
      ...(method === 'PUT' ? { body: 'payload' } : {}),
    }),
    env: {
      STORAGE_KEY: 'storage-secret',
      GITHUB_TOKEN: 'gh',
      GITHUB_REPO: 'owner/repo',
      ASSETS: { fetch: vi.fn().mockResolvedValue(new Response('[]', { status: 200 })) },
      RATE_KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn() },
    },
    params: { path: segments },
    waitUntil: vi.fn(),
  };
}

function escapedGithubCalls(fetchMock) {
  return fetchMock.mock.calls
    .map(([url]) => new URL(String(url)))
    .filter((u) => u.hostname === 'api.github.com')
    .filter((u) => !u.pathname.startsWith('/repos/owner/repo/contents/clients/akande/'));
}

describe('storage path traversal', () => {
  for (const [label, segment] of ESCAPES) {
    for (const [method, handler] of [
      ['GET', onRequestGet], ['PUT', onRequestPut], ['DELETE', onRequestDelete], ['HEAD', onRequestHead],
    ]) {
      it(`${method} rejects ${label} and never reaches GitHub outside the tenant`, async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 404 }));
        globalThis.fetch = fetchMock;
        const res = await handler(ctx(method, ['clients', 'akande', segment, segment, 'functions', 'api', 'evil.js']));
        expect(res.status).toBe(400);
        expect(escapedGithubCalls(fetchMock)).toEqual([]);
      });
    }
  }

  it('still accepts an ordinary tenant path', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    globalThis.fetch = fetchMock;
    const res = await onRequestPut(ctx('PUT', ['clients', 'akande', 'v1', 'logos', 'logo.svg']));
    expect(res.status).not.toBe(400);
    expect(escapedGithubCalls(fetchMock)).toEqual([]);
  });
});

describe('batch path normaliser', async () => {
  const { normalizeStoragePath } = await import('../../functions/api/storage/batch.js');
  it.each([
    'clients/akande/%252e%252e/x.svg', 'clients/akande/.git/x', 'clients/akande/../x.svg',
    'clients/akande/a%5cb.svg', 'clients//x.svg', '/clients/x.svg', 'clients/x/', 'other/x.svg', 'clients',
  ])('rejects %s', (p) => {
    expect(normalizeStoragePath(p)).toBeNull();
  });
  it('accepts and decodes a normal path', () => {
    expect(normalizeStoragePath('clients/akande/v1/a%20b.svg')).toBe('clients/akande/v1/a b.svg');
  });
});

describe('githubContentsUrl', async () => {
  const { githubContentsUrl } = await import('../../functions/api/storage/_path.js');
  it('encodes each segment', () => {
    expect(githubContentsUrl('o/r', 'clients/a/b c.svg')).toBe('https://api.github.com/repos/o/r/contents/clients/a/b%20c.svg');
  });
  it('throws if parsing would move the path', () => {
    expect(() => githubContentsUrl('o/r/../x', 'clients/a.svg')).toThrow('canonicalisation');
  });
});

describe('large uploads', () => {
  it('base64-encodes a 1 MB body without overflowing the stack', async () => {
    const calls = [];
    globalThis.fetch = vi.fn(async (url, opts) => {
      calls.push(opts);
      return new Response('{}', { status: opts && opts.method === 'PUT' ? 201 : 404 });
    });
    const bytes = new Uint8Array(1024 * 1024).map((_, i) => i % 251);
    const c = ctx('PUT', ['clients', 'akande', 'v1', 'big.png']);
    c.request = new Request('https://cloudcdn.pro/api/storage/clients/akande/v1/big.png', {
      method: 'PUT', headers: { AccessKey: 'storage-secret' }, body: bytes,
    });
    const res = await onRequestPut(c);
    expect(res.status).toBe(201);
    const put = calls.find((o) => o && o.method === 'PUT');
    expect(Buffer.from(JSON.parse(put.body).content, 'base64').equals(Buffer.from(bytes))).toBe(true);
  });
});
