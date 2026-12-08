// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// ACCESS_KEY is the documented read key (assets, insights, transform,
// AI). It used to be ignored: the AccessKey header was only compared
// with STORAGE_KEY, so the "read" credential was the write credential.

import { describe, it, expect, vi } from 'vitest';
import { authenticateRead, authenticateAccess, authenticateAny } from '../../functions/api/_shared.js';

const env = { ACCESS_KEY: 'read-key', STORAGE_KEY: 'write-key', ACCOUNT_KEY: 'acct', STRICT_AUTH: '1' };
const req = (h) => new Request('https://cloudcdn.pro/api/assets', { headers: h });

describe('read-only AccessKey plane', () => {
  it('ACCESS_KEY authenticates reads', async () => {
    expect(await authenticateRead(req({ AccessKey: 'read-key' }), env)).toBe(true);
    expect(await authenticateAny(req({ AccessKey: 'read-key' }), env)).toBe(true);
  });
  it('STORAGE_KEY still authenticates reads', async () => {
    expect(await authenticateRead(req({ AccessKey: 'write-key' }), env)).toBe(true);
  });
  it('ACCESS_KEY does not authenticate writes', async () => {
    expect(await authenticateAccess(req({ AccessKey: 'read-key' }), env)).toBe(false);
  });
  it('a wrong key is refused', async () => {
    expect(await authenticateRead(req({ AccessKey: 'nope' }), env)).toBe(false);
  });

  it('GET /api/assets accepts ACCESS_KEY; storage PUT refuses it', async () => {
    const { onRequestGet } = await import('../../functions/api/assets.js');
    const assets = { fetch: vi.fn().mockResolvedValue(new Response('[]', { headers: { 'content-type': 'application/json' } })) };
    const kv = { get: vi.fn().mockResolvedValue(null), put: vi.fn() };
    const get = await onRequestGet({ request: req({ AccessKey: 'read-key' }), env: { ...env, ASSETS: assets, RATE_KV: kv } });
    expect(get.status).not.toBe(401);

    const { onRequestPut } = await import('../../functions/api/storage/[[path]].js');
    const put = await onRequestPut({
      request: new Request('https://cloudcdn.pro/api/storage/clients/a/v1/x.svg', { method: 'PUT', headers: { AccessKey: 'read-key' }, body: 'x' }),
      env: { ...env, GITHUB_TOKEN: 'gh', GITHUB_REPO: 'o/r', ASSETS: assets, RATE_KV: kv },
      params: { path: ['clients', 'a', 'v1', 'x.svg'] },
      waitUntil: vi.fn(),
    });
    expect(put.status).toBe(401);
  });
});
