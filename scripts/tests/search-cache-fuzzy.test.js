// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi } from 'vitest';

vi.mock('../../functions/api/_shared.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getManifest: vi.fn().mockResolvedValue([
      {
        name: 'bankingonquantum.svg',
        path: 'bankingonquantum/v1/logos/bankingonquantum.svg',
        project: 'bankingonquantum',
        category: 'logos',
        format: 'svg',
        size: 39895,
      },
    ]),
  };
});

import { onRequestGet } from '../../functions/api/search.js';

function createMockCache() {
  const store = new Map();
  return {
    store,
    api: {
      default: {
        match: vi.fn(async (req) => {
          const u = typeof req === 'string' ? req : req.url;
          return store.has(u)
            ? new Response(store.get(u), { headers: { 'Content-Type': 'application/json' } })
            : undefined;
        }),
        put: vi.fn(async (req, res) => {
          const u = typeof req === 'string' ? req : req.url;
          store.set(u, await res.text());
        }),
      },
    },
  };
}

describe('GET /api/search fuzzy-fallback edge caching', () => {
  it('caches non-degraded fuzzy results when vector search returns zero matches above threshold', async () => {
    const { store, api } = createMockCache();
    const prior = globalThis.caches;
    globalThis.caches = api;
    try {
      const ctx1 = {
        request: {
          url: 'https://cloudcdn.pro/api/search?q=quantum&limit=10',
          headers: new Headers({ 'cf-connecting-ip': '198.51.100.1' }),
        },
        env: {
          AI: { run: vi.fn().mockResolvedValue({ data: [[0.1, 0.2]] }) },
          VECTOR_INDEX: { query: vi.fn().mockResolvedValue({ matches: [] }) },
          RATE_KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn() },
        },
      };

      const res1 = await onRequestGet(ctx1);
      const json1 = await res1.json();
      expect(json1.mode).toBe('fuzzy');
      expect(json1.degraded).toBe(false);
      expect(json1.results).toHaveLength(1);
      expect(store.size).toBe(1);

      const ctx2 = {
        request: {
          url: 'https://cloudcdn.pro/api/search?q=quantum&limit=10',
          headers: new Headers({ 'cf-connecting-ip': '198.51.100.1' }),
        },
        env: {
          AI: { run: vi.fn() },
          VECTOR_INDEX: { query: vi.fn() },
          RATE_KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn() },
        },
      };

      const res2 = await onRequestGet(ctx2);
      const json2 = await res2.json();
      expect(json2.mode).toBe('cached');
      expect(ctx2.env.AI.run).not.toHaveBeenCalled();
      expect(ctx2.env.VECTOR_INDEX.query).not.toHaveBeenCalled();
    } finally {
      globalThis.caches = prior;
    }
  });

  it('does not cache degraded or AI-error fallback responses so vector search recovers promptly', async () => {
    const { store, api } = createMockCache();
    const prior = globalThis.caches;
    globalThis.caches = api;
    try {
      const degradedCtx = {
        request: {
          url: 'https://cloudcdn.pro/api/search?q=quantum&limit=10',
          headers: new Headers({ 'cf-connecting-ip': '198.51.100.2' }),
        },
        env: {
          AI: { run: vi.fn() },
          VECTOR_INDEX: { query: vi.fn() },
          RATE_KV: {
            get: vi.fn(async (key) => (key === 'ai:cb:open' ? '1' : null)),
            put: vi.fn(),
          },
        },
      };
      const resDeg = await onRequestGet(degradedCtx);
      const jsonDeg = await resDeg.json();
      expect(jsonDeg.degraded).toBe(true);
      expect(store.size).toBe(0);

      const errorCtx = {
        request: {
          url: 'https://cloudcdn.pro/api/search?q=quantum&limit=10',
          headers: new Headers({ 'cf-connecting-ip': '198.51.100.3' }),
        },
        env: {
          AI: { run: vi.fn().mockRejectedValue(new Error('transient upstream error')) },
          VECTOR_INDEX: { query: vi.fn() },
          RATE_KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn() },
        },
      };
      const resErr = await onRequestGet(errorCtx);
      const jsonErr = await resErr.json();
      expect(jsonErr.mode).toBe('fuzzy');
      expect(store.size).toBe(0);
    } finally {
      globalThis.caches = prior;
    }
  });
});
