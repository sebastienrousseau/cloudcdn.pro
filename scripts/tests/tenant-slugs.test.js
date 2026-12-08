// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Tenant slug takeover (finding A-01/S-03).
 *
 * A self-service account must never be able to claim a slug that
 * collides with a legacy `clients/*` tenant, a locale, a `/global/*`
 * region, a route prefix, or another account's zone (live or deleted),
 * and storage auth must never grant an account a legacy or reserved
 * tenant path even when a D1 row exists.
 *
 * D1 is mocked with a tiny in-memory emulator of the `account_zones`
 * SELECT; real-D1 behaviour (the unique index itself) is not exercised.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const zoneModule = await import('../../functions/api/auth/onboarding/zone.js');
const storageAuth = await import('../../functions/api/storage/_auth.js');
const coreZones = await import('../../functions/api/core/zones.js');

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; vi.restoreAllMocks(); });

const SESSION_ROW = {
  token_hash: 'h', user_id: 'u1', account_id: 'a1',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  revoked_at: null,
  email: 'who@example.com', name: null, email_verified_at: null,
  account_id_full: 'a1', account_name: 'A', plan: 'free', monthly_cap_usd: 0,
};

// Emulates the account_zones lookups closely enough to tell a per-account
// or live-only uniqueness check apart from a global one.
function zoneLookup(rows, sql, args) {
  const slugArg = sql.includes('account_id = ?1') ? args[1] : args[0];
  return rows.find((r) => (
    r.slug.toLowerCase() === String(slugArg).toLowerCase()
    && (!sql.includes('account_id = ?1') || r.account_id === args[0])
    && (!sql.includes('deleted_at IS NULL') || r.deleted_at == null)
  )) || null;
}

function onboardingEnv(rows = []) {
  return {
    ACCOUNTS_DB: {
      prepare: vi.fn((sql) => ({
        bind: vi.fn((...args) => ({
          first: vi.fn(async () => {
            if (sql.includes('FROM sessions')) return SESSION_ROW;
            if (sql.includes('FROM account_zones')) {
              const hit = zoneLookup(rows, sql, args);
              return hit ? { id: hit.id } : null;
            }
            return null;
          }),
          all: vi.fn(async () => ({ results: [] })),
          run: vi.fn(async () => ({ success: true })),
        })),
      })),
    },
  };
}

function onboardingRequest(name) {
  const headers = new Headers({ cookie: '__Host-cdn_session=tok', 'cf-connecting-ip': '203.0.113.1' });
  return {
    method: 'POST', url: 'https://cloudcdn.pro/api/auth/onboarding/zone', headers,
    cf: { country: 'US' },
    json: async () => ({ name, originUrl: 'https://example.com' }),
  };
}

async function provision(name, rows) {
  globalThis.fetch = vi.fn(async () => new Response(null, { status: 200 }));
  const res = await zoneModule.onRequestPost({ request: onboardingRequest(name), env: onboardingEnv(rows) });
  return { status: res.status, body: await res.json() };
}

describe('reserved names module', () => {
  it('reserves legacy tenants, locales, regions and route prefixes', async () => {
    const { isReservedSlug, RESERVED_NAMES } = await import('../../functions/api/_reserved.js');
    for (const s of ['akande', 'cloudcdn', 'oxml', 'fr', 'zh-tw', 'north-america',
      'antarctica', 'api', 'global', 'dashboard', 'well-known', 'favicon.ico', 'stocks']) {
      expect(isReservedSlug(s), s).toBe(true);
    }
    expect(isReservedSlug('AKANDE')).toBe(true);
    expect(isReservedSlug('acme-zone')).toBe(false);
    expect(isReservedSlug('')).toBe(false);
    expect(isReservedSlug(null)).toBe(false);
    expect(Object.isFrozen(RESERVED_NAMES)).toBe(true);
    expect(() => RESERVED_NAMES.add('mine')).toThrow(TypeError);
    expect(isReservedSlug('mine')).toBe(false);
  });

  it('legacy tenant list matches git ls-files clients', () => {
    const tracked = execFileSync('git', ['ls-files', 'clients'], { cwd: ROOT, encoding: 'utf8' });
    const expected = [...new Set(tracked.split('\n')
      .map((p) => p.split('/'))
      .filter((parts) => parts.length > 2)
      .map((parts) => parts[1]))].sort();
    const committed = JSON.parse(readFileSync(resolve(ROOT, 'functions/api/_legacy-tenants.json'), 'utf8'));
    expect(committed).toEqual(expected);
  });

  it('migration adds a global, case-insensitive slug index', () => {
    const sql = readFileSync(resolve(ROOT, 'migrations/0003_slug_uniqueness.sql'), 'utf8');
    const stmt = sql.split('\n').filter((l) => !l.startsWith('--')).join(' ');
    expect(stmt).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS uq_account_zones_slug\s+ON account_zones\s*\(lower\(slug\)\)/);
    expect(stmt).not.toMatch(/WHERE/i);
  });
});

describe('onboarding slug selection', () => {
  it.each(['Akande', 'Cloudcdn', 'oxml', 'zh-tw', 'North America', 'API', 'Dashboard'])(
    'never hands out the reserved slug for %j',
    async (name) => {
      const { status, body } = await provision(name, []);
      expect(status).toBe(201);
      const base = zoneModule.slugify(name);
      expect(body.zone.slug).not.toBe(base);
      expect(body.zone.slug).toMatch(new RegExp(`^${base}-[a-z0-9]{8}$`));
    },
  );

  it('treats a slug held by another account as taken', async () => {
    const rows = [{ id: 'z1', account_id: 'other', slug: 'taken', deleted_at: null }];
    const { status, body } = await provision('Taken', rows);
    expect(status).toBe(201);
    expect(body.zone.slug).not.toBe('taken');
  });

  it('never reuses a deleted slug', async () => {
    const rows = [{ id: 'z1', account_id: 'other', slug: 'gone', deleted_at: 1700000000 }];
    const { body } = await provision('Gone', rows);
    expect(body.zone.slug).not.toBe('gone');
  });

  it('still hands out a free, unreserved slug unchanged', async () => {
    const { status, body } = await provision('Acme Zone', []);
    expect(status).toBe(201);
    expect(body.zone.slug).toBe('acme-zone');
  });
});

function storageEnv(ownedSlugs) {
  return {
    ACCOUNTS_DB: {
      prepare: vi.fn(() => ({
        bind: vi.fn((...args) => ({
          first: vi.fn(async () => (ownedSlugs.includes(args[1]) ? { id: `zone-${args[1]}` } : null)),
          all: vi.fn(async () => ({ results: ownedSlugs.map((slug) => ({ slug })) })),
        })),
      })),
    },
  };
}

const ACCOUNT = { kind: 'account', accountId: 'account-1' };

describe('storage ownership of legacy and reserved slugs', () => {
  it.each([
    ['clients/akande/v1/logo.svg', 'akande'],
    ['akande/v1/logo.svg', 'akande'],
    ['cloudcdn/v1/logo.svg', 'cloudcdn'],
    ['global/v1/x.svg', 'global'],
    ['north-america/v1/x.svg', 'north-america'],
    ['fr/index.html', 'fr'],
  ])('denies %s even when a zone row claims %s', async (path, slug) => {
    const env = storageEnv([slug]);
    expect(await storageAuth.accountOwnsStoragePath(env, ACCOUNT, path)).toBe(false);
  });

  it('keeps granting a genuinely owned self-service slug', async () => {
    const env = storageEnv(['acme-zone']);
    expect(await storageAuth.accountOwnsStoragePath(env, ACCOUNT, 'clients/acme-zone/v1/a.svg')).toBe(true);
  });

  it('drops legacy and reserved slugs from listing filters', async () => {
    const env = storageEnv(['acme-zone', 'akande', 'api']);
    const slugs = await storageAuth.accountStorageSlugs(env, ACCOUNT);
    expect([...slugs]).toEqual(['acme-zone']);
  });
});

function coreCtx(name) {
  return {
    request: {
      url: 'https://cloudcdn.pro/api/core/zones', method: 'POST',
      headers: new Headers({ AccountKey: 'acct-key-123', 'Content-Type': 'application/json' }),
      json: async () => ({ Name: name }),
    },
    env: {
      ACCOUNT_KEY: 'acct-key-123', GITHUB_TOKEN: 'tok', GITHUB_REPO: 'r',
      RATE_KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn() },
    },
    waitUntil: vi.fn(),
  };
}

describe('core zone creation', () => {
  it.each(['north-america', 'admin', 'well-known', 'zh-tw', 'sign-up'])(
    'rejects reserved name %j with 400 before touching GitHub',
    async (name) => {
      globalThis.fetch = vi.fn(async () => new Response('{}', { status: 404 }));
      const res = await coreZones.onRequestPost(coreCtx(name));
      expect(res.status).toBe(400);
      expect((await res.json()).Message).toMatch(/reserved/);
      expect(globalThis.fetch).not.toHaveBeenCalled();
    },
  );

  it('rejects an existing legacy tenant name with 409 before GitHub', async () => {
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 404 }));
    const res = await coreZones.onRequestPost(coreCtx('akande'));
    expect(res.status).toBe(409);
    expect((await res.json()).Message).toMatch(/already exists/);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
