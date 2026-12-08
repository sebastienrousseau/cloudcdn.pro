// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Scope isolation for D1 account API keys (findings S-02 and A-02).
 *
 * - The coarse `read` / `write` scopes expand to an explicit, closed set
 *   and never act as wildcards.
 * - Account principals may purge only their own slugs and cache tags.
 * - Asset listing and metadata are confined to the caller's own slugs.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { authenticateToken } = await import('../../functions/api/tokens.js');
const purge = await import('../../functions/api/purge.js');
const assets = await import('../../functions/api/assets.js');
const metadata = await import('../../functions/api/assets/metadata.js');
const { clearManifestCache } = await import('../../functions/api/_shared.js');
const { effectiveScopes, hasScope } = await import('../../functions/api/_scopes.js');
const { ownedSlugs, purgeUrlSlug, purgeTagSlug } = await import('../../functions/api/_tenancy.js');

const TOKEN = 'cdn_test_PREFIXAA_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
const originalFetch = globalThis.fetch;

const MANIFEST = [
  { name: 'logo.svg', path: 'acme-zone/v1/logos/logo.svg', project: 'acme-zone', category: 'logos', format: 'svg', size: 1 },
  { name: 'icon.png', path: 'shokunin/v1/icons/icon.png', project: 'shokunin', category: 'icons', format: 'png', size: 2 },
  { name: 'photo.webp', path: 'stocks/images/photo.webp', project: 'stocks', category: 'images', format: 'webp', size: 3 },
];

function makeDb(scopes, slugs = ['acme-zone']) {
  return {
    prepare: vi.fn((sql) => ({
      bind: vi.fn(() => ({
        first: vi.fn(async () => (sql.includes('FROM api_keys') ? {
          id: 'k1', account_id: 'acct-1', scopes: JSON.stringify(scopes),
          expires_at: null, revoked_at: null,
        } : null)),
        all: vi.fn(async () => ({
          results: sql.includes('account_zones') ? slugs.map((slug) => ({ slug })) : [],
        })),
        run: vi.fn(async () => ({ success: true })),
      })),
    })),
  };
}

function makeKv(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {
    store,
    get: vi.fn(async (k) => store.get(k) ?? null),
    put: vi.fn(async (k, v) => { store.set(k, v); }),
  };
}

function bearerRequest(url = 'https://cloudcdn.pro/api/purge', body) {
  const headers = new Headers({ Authorization: `Bearer ${TOKEN}` });
  return { url, method: 'POST', headers, json: async () => body };
}

function purgeCtx(scopes, body, kv = makeKv()) {
  return {
    request: bearerRequest('https://cloudcdn.pro/api/purge', body),
    env: {
      ACCOUNTS_DB: makeDb(scopes),
      RATE_KV: kv,
      PURGE_KEY: 'purge-secret',
      CLOUDFLARE_ZONE_ID: 'zone',
      CLOUDFLARE_API_TOKEN: 'cf',
    },
  };
}

function assetsCtx(path, scopes) {
  return {
    request: bearerRequest(`https://cloudcdn.pro${path}`),
    env: {
      ACCOUNTS_DB: makeDb(scopes),
      STORAGE_KEY: 'storage-secret',
      ASSETS: { fetch: vi.fn(async () => new Response(JSON.stringify(MANIFEST))) },
    },
  };
}

function scopeEnv(scopes) {
  return { ACCOUNTS_DB: makeDb(scopes) };
}

beforeEach(() => {
  clearManifestCache();
  globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ success: true })));
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('coarse scope expansion (S-02)', () => {
  it.each(['purge:write', 'pipeline:write', 'ai:read', 'zones:write', 'webhooks:write', 'assets:read'])(
    'a write-scoped key is refused for %s',
    async (scope) => {
      expect(await authenticateToken(scopeEnv(['write']), bearerRequest(), scope)).toBeNull();
    },
  );

  it('a write-scoped key is granted storage:write only', async () => {
    const p = await authenticateToken(scopeEnv(['write']), bearerRequest(), 'storage:write');
    expect(p).toMatchObject({ kind: 'account', accountId: 'acct-1' });
  });

  it.each(['assets:read', 'insights:read', 'storage:read'])('a read-scoped key passes %s', async (scope) => {
    expect(await authenticateToken(scopeEnv(['read']), bearerRequest(), scope)).not.toBeNull();
  });

  it.each(['storage:write', 'purge:write', 'ai:read', 'zones:read'])('a read-scoped key is refused for %s', async (scope) => {
    expect(await authenticateToken(scopeEnv(['read']), bearerRequest(), scope)).toBeNull();
  });

  it('the signup default ["read","write"] key cannot purge', async () => {
    const res = await purge.onRequestPost(purgeCtx(['read', 'write'], { urls: ['https://cloudcdn.pro/acme-zone/v1/logos/logo.svg'] }));
    expect(res.status).toBe(401);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe('tenant purge isolation (A-02)', () => {
  it('rejects a URL on another tenant slug with 403', async () => {
    const res = await purge.onRequestPost(purgeCtx(['purge:write'], { urls: ['https://cloudcdn.pro/shokunin/v1/icons/icon.png'] }));
    expect(res.status).toBe(403);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('rejects a traversal URL that resolves to another tenant with 403', async () => {
    const res = await purge.onRequestPost(purgeCtx(['purge:write'], { urls: ['https://cloudcdn.pro/acme-zone/../shokunin/v1/icons/icon.png'] }));
    expect(res.status).toBe(403);
  });

  it('rejects a cache tag for another tenant with 403', async () => {
    const res = await purge.onRequestPost(purgeCtx(['purge:write'], { tags: ['project-shokunin'] }));
    expect(res.status).toBe(403);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('rejects a non-project tag with 403', async () => {
    const res = await purge.onRequestPost(purgeCtx(['purge:write'], { tags: ['type-banner'] }));
    expect(res.status).toBe(403);
  });

  it('rejects purge_everything with 403', async () => {
    const res = await purge.onRequestPost(purgeCtx(['purge:write'], { purge_everything: true }));
    expect(res.status).toBe(403);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('allows a URL on an owned slug', async () => {
    const res = await purge.onRequestPost(purgeCtx(['purge:write'], { urls: ['https://cloudcdn.pro/acme-zone/v1/logos/logo.svg'] }));
    expect(res.status).toBe(200);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it('allows the owned project cache tag', async () => {
    const res = await purge.onRequestPost(purgeCtx(['purge:write'], { tags: ['project-acme-zone'] }));
    expect(res.status).toBe(200);
  });

  it('applies a per-account daily counter', async () => {
    const day = new Date().toISOString().slice(0, 10);
    const kv = makeKv({ [`rl:purge:account:acct-1:${day}`]: '9999' });
    const res = await purge.onRequestPost(purgeCtx(['purge:write'], { tags: ['project-acme-zone'] }, kv));
    expect(res.status).toBe(429);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('keeps full purge for the PURGE_KEY admin', async () => {
    const ctx = purgeCtx([], { purge_everything: true });
    ctx.request.headers = new Headers({ 'x-api-key': 'purge-secret' });
    const res = await purge.onRequestPost(ctx);
    expect(res.status).toBe(200);
  });
});

describe('tenant asset read isolation (A-02)', () => {
  it('lists only the account owned slugs', async () => {
    const res = await assets.onRequestGet(assetsCtx('/api/assets', ['read']));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.Data.map((a) => a.project)).toEqual(['acme-zone']);
    expect(json.Pagination.TotalItems).toBe(1);
  });

  it('returns 404 for metadata of another tenant asset', async () => {
    const res = await metadata.onRequestGet(assetsCtx('/api/assets/metadata?path=shokunin/v1/icons/icon.png', ['assets:read']));
    expect(res.status).toBe(404);
  });

  it('returns metadata for an owned asset', async () => {
    const res = await metadata.onRequestGet(assetsCtx('/api/assets/metadata?path=acme-zone/v1/logos/logo.svg', ['assets:read']));
    expect(res.status).toBe(200);
    expect((await res.json()).Project).toBe('acme-zone');
  });

  it('keeps the full catalogue for AccessKey callers', async () => {
    const ctx = assetsCtx('/api/assets', []);
    ctx.request.headers = new Headers({ AccessKey: 'storage-secret' });
    const json = await (await assets.onRequestGet(ctx)).json();
    expect(json.Pagination.TotalItems).toBe(3);
  });
});

describe('scope and tenancy helpers', () => {
  it('treats a non-array scope list as granting nothing', () => {
    expect(effectiveScopes(null).size).toBe(0);
    expect(hasScope('write', 'storage:write')).toBe(false);
  });

  it('does not resolve prototype keys as coarse scopes', () => {
    expect([...effectiveScopes(['constructor'])]).toEqual(['constructor']);
  });

  it('gives an account principal without an id no slugs', async () => {
    expect((await ownedSlugs({}, { kind: 'account' })).size).toBe(0);
    expect(await ownedSlugs({}, { kind: 'admin' })).toBeNull();
  });

  it.each([
    ['not a url', null],
    ['https://evil.example/acme-zone/x.svg', null],
    ['https://cloudcdn.pro@evil.example/acme-zone/x.svg', null],
    ['https://cloudcdn.pro/stocks/images/a.webp', null],
    ['https://cloudcdn.pro/clients/acme-zone/v1/x.svg', 'acme-zone'],
    ['https://cloudcdn.pro/acme-zone/v1/x.svg', 'acme-zone'],
  ])('purgeUrlSlug(%j) is %j', (url, slug) => {
    expect(purgeUrlSlug(url)).toBe(slug);
  });

  it('only maps project- tags to slugs', () => {
    expect(purgeTagSlug('project-acme-zone')).toBe('acme-zone');
    expect(purgeTagSlug('type-banner')).toBeNull();
  });
});
