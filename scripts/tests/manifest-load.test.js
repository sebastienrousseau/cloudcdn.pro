// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getManifest, clearManifestCache } from '../../functions/api/_shared.js';

beforeEach(() => clearManifestCache());

describe('getManifest', () => {
  it('throws a clear error on a non-OK fetch and caches nothing', async () => {
    const env = { ASSETS: { fetch: vi.fn()
      .mockResolvedValueOnce(new Response('<html>oops</html>', { status: 503 }))
      .mockResolvedValueOnce(new Response('[{"path":"a/b.svg"}]')) } };
    await expect(getManifest(env, 'https://cloudcdn.pro/api/assets')).rejects.toThrow('manifest.json returned 503');
    expect(await getManifest(env, 'https://cloudcdn.pro/api/assets')).toEqual([{ path: 'a/b.svg' }]);
  });
});

describe('manifest consumers', () => {
  const MANIFEST = [
    { name: 'b.svg', path: 'acme/v1/logos/b.svg', project: 'acme', category: 'logos', format: 'svg', size: 2 },
    { name: 'a.svg', path: 'acme/v1/logos/a.svg', project: 'acme', category: 'logos', format: 'svg', size: 9 },
    { name: 'c.svg', path: 'zed/v1/logos/c.svg', project: 'zed', category: 'logos', format: 'svg', size: 5 },
  ];
  const assetsEnv = () => ({
    STORAGE_KEY: 'sk',
    ASSETS: { fetch: vi.fn(async () => new Response(JSON.stringify(MANIFEST))) },
  });

  it('GET /api/assets never reorders the cached manifest', async () => {
    const { onRequestGet } = await import('../../functions/api/assets.js');
    const env = assetsEnv();
    const req = new Request('https://cloudcdn.pro/api/assets?sort=size&order=desc', { headers: { AccessKey: 'sk' } });
    const res = await onRequestGet({ request: req, env });
    expect(res.status).toBe(200);
    expect((await getManifest(env, 'https://cloudcdn.pro/')).map((a) => a.name)).toEqual(['b.svg', 'a.svg', 'c.svg']);
  });

  it('zone listing and zone detail reuse the cached manifest', async () => {
    const zones = await import('../../functions/api/core/zones.js');
    const zone = await import('../../functions/api/core/zones/[[id]].js');
    const env = { ...assetsEnv(), ACCOUNT_KEY: 'ak' };
    const headers = { AccountKey: 'ak' };
    await zones.onRequestGet({ request: new Request('https://cloudcdn.pro/api/core/zones', { headers }), env });
    const res = await zone.onRequestGet({ request: new Request('https://cloudcdn.pro/api/core/zones/acme', { headers }), env, params: { id: ['acme'] } });
    expect(res.status).toBe(200);
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(1);
  });
});

describe('storage directory listing', () => {
  it('returns an empty listing, not an error page, when the manifest cannot load', async () => {
    const { onRequestGet } = await import('../../functions/api/storage/[[path]].js');
    const env = { STORAGE_KEY: 'sk', ASSETS: { fetch: vi.fn(async () => new Response('<html>down</html>', { status: 503 })) } };
    const request = new Request('https://cloudcdn.pro/api/storage/clients/', { headers: { AccessKey: 'sk' } });
    const res = await onRequestGet({ request, env, params: { path: ['clients', ''] } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
  });
});
