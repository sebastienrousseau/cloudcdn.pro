// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// ?deep=1 does real I/O against every binding, so it needs the
// AccountKey in production, and it covers D1 and the helper Workers.

import { describe, it, expect, vi } from 'vitest';
import { onRequestGet } from '../../functions/api/health.js';

function env(extra = {}) {
  return {
    ASSETS: { fetch: vi.fn().mockResolvedValue(new Response('[]')) },
    RATE_KV: { get: vi.fn().mockResolvedValue(null) },
    ACCOUNTS_DB: { prepare: vi.fn(() => ({ first: vi.fn().mockResolvedValue({ ok: 1 }) })) },
    USAGE_METER: {
      idFromName: vi.fn(() => 'id'),
      get: vi.fn(() => ({ fetch: vi.fn().mockResolvedValue(new Response('{"units":0}')) })),
    },
    AUTH_HASHER: { fetch: vi.fn().mockResolvedValue(new Response('{"status":"ok"}')) },
    ...extra,
  };
}
const req = (h = {}) => new Request('https://cloudcdn.pro/api/health?deep=1', { headers: h });
const check = (body, name) => body.checks.find((c) => c.name === name);

describe('GET /api/health?deep=1', () => {
  it('refuses deep probes without the AccountKey in production', async () => {
    const e = env({ ACCOUNT_KEY: 'acct', STRICT_AUTH: '1' });
    const res = await onRequestGet({ request: req(), env: e });
    expect(res.status).toBe(401);
    expect(e.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it('runs deep probes with the AccountKey', async () => {
    const res = await onRequestGet({ request: req({ AccountKey: 'acct' }), env: env({ ACCOUNT_KEY: 'acct', STRICT_AUTH: '1' }) });
    expect(res.status).toBe(200);
  });

  it('probes D1, the usage meter and the auth hasher', async () => {
    const e = env();
    const body = await (await onRequestGet({ request: req(), env: e })).json();
    expect(check(body, 'd1')).toMatchObject({ configured: true, healthy: true, method: 'probe' });
    expect(check(body, 'usageMeter')).toMatchObject({ configured: true, healthy: true, method: 'probe' });
    expect(check(body, 'authHasher')).toMatchObject({ configured: true, healthy: true, method: 'probe' });
    expect(e.ACCOUNTS_DB.prepare).toHaveBeenCalledWith('SELECT 1 AS ok');
    expect(new URL(e.AUTH_HASHER.fetch.mock.calls[0][0]).pathname).toBe('/health');
  });

  it('reports a failing D1 or hasher as unhealthy and degrades', async () => {
    const e = env({
      ACCOUNTS_DB: { prepare: vi.fn(() => ({ first: vi.fn().mockRejectedValue(new Error('d1 down')) })) },
      AUTH_HASHER: { fetch: vi.fn().mockResolvedValue(new Response('no', { status: 500 })) },
    });
    const res = await onRequestGet({ request: req(), env: e });
    const body = await res.json();
    expect(check(body, 'd1')).toMatchObject({ healthy: false, error: 'd1 down' });
    expect(check(body, 'authHasher').healthy).toBe(false);
    expect(res.status).toBe(503);
  });

  it('treats absent optional bindings as healthy-not-configured', async () => {
    const body = await (await onRequestGet({ request: req(), env: env({ ACCOUNTS_DB: undefined, USAGE_METER: undefined, AUTH_HASHER: undefined }) })).json();
    expect(body.status).toBe('ok');
    expect(check(body, 'd1')).toMatchObject({ configured: false });
  });
});
