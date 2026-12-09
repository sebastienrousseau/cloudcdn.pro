// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT
import { describe, it, expect, vi } from 'vitest';
import { isDeployedPath } from '../../functions/_deployed.js';
import { PUBLIC_PATHS } from '../build-public.mjs';

const { onRequest } = await import('../../functions/_middleware.js');

function ctx(path) {
  return {
    request: { url: `https://cloudcdn.pro${path}`, headers: new Headers(), method: 'GET', cf: {} },
    env: { ASSETS: { fetch: vi.fn().mockResolvedValue(new Response('miss', { status: 404 })) } },
    // Pages' asset layer can still answer for a path a past deployment
    // held (the stale copy F1 found), so next() returning 200 is the
    // failure case these tests guard against.
    next: vi.fn().mockResolvedValue(new Response('stale repository file', { status: 200 })),
    waitUntil: vi.fn(),
  };
}

describe('paths outside the deployed tree', () => {
  it.each([
    '/wrangler.toml', '/AGENTS.md', '/SECRETS.md', '/package.json',
    '/migrations/0001_init.sql', '/functions/_middleware.js', '/.github/workflows/deploy.yml',
    '/unknown-tenant/some/asset.webp',
  ])('answers 404 for %s without asking Pages', async (path) => {
    const c = ctx(path);
    const res = await onRequest(c);
    expect(res.status).toBe(404);
    expect(c.next).not.toHaveBeenCalled();
  });

  it.each(['/clients/akande/v1/logos/akande.svg', '/cdn/404.html', '/BingSiteAuth.xml'])(
    'still falls through to Pages for %s', async (path) => {
      const c = ctx(path);
      await onRequest(c);
      expect(c.next).toHaveBeenCalled();
    });
});

describe('isDeployedPath', () => {
  it('covers every top-level path the build publishes', () => {
    for (const p of PUBLIC_PATHS.filter((x) => !x.startsWith('_'))) {
      const probe = p.includes('.') ? `/${p}` : `/${p}/x`;
      expect(isDeployedPath(probe), probe).toBe(true);
    }
  });

  it('rejects the root and look-alike prefixes', () => {
    expect(isDeployedPath('/')).toBe(false);
    expect(isDeployedPath('/clientsX/a')).toBe(false);
    expect(isDeployedPath('/cdn')).toBe(false);
    expect(isDeployedPath('/_headers')).toBe(false);
  });
});
