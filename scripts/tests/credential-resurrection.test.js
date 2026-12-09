// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Using a credential must never write back a registry snapshot taken
// before a concurrent revocation, or the revoked credential returns.

import { describe, it, expect, vi } from 'vitest';
import { authenticateToken } from '../../functions/api/tokens.js';
import { recordPasskeyUse } from '../../functions/api/passkeys/index.js';

async function sha256Hex(s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function memoryKv(initial) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    get: vi.fn(async (k) => store.get(k) ?? null),
    put: vi.fn(async (k, v) => { store.set(k, v); }),
    delete: vi.fn(async (k) => { store.delete(k); }),
  };
}

describe('token use', () => {
  it('does not write the token registry back', async () => {
    const token = 'cdnsk_' + 'a'.repeat(40);
    const kv = memoryKv({
      'tokens:registry': JSON.stringify([{
        id: 't1', hash: await sha256Hex(token), scopes: ['storage:read'],
        createdAt: '2026-01-01T00:00:00Z', expiresAt: '2099-01-01T00:00:00Z', lastUsedAt: null,
      }]),
    });
    const req = new Request('https://cloudcdn.pro/api/x', { headers: { Authorization: `Bearer ${token}` } });
    const principal = await authenticateToken({ RATE_KV: kv }, req, 'storage:read');
    expect(principal).toMatchObject({ kind: 'admin', tokenId: 't1' });
    await new Promise((r) => setTimeout(r, 0));
    expect(kv.put).not.toHaveBeenCalled();
  });
});

describe('passkey use', () => {
  const KEY = 'passkeys:credentials';
  const creds = () => [
    { id: 'p1', credentialId: 'c1', signCount: 3, lastUsedAt: null },
    { id: 'p2', credentialId: 'c2', signCount: 0, lastUsedAt: null },
  ];

  it('stores the counter the authenticator reported for a credential that still exists', async () => {
    const kv = memoryKv({ [KEY]: JSON.stringify(creds()) });
    await recordPasskeyUse(kv, 'c1', 9);
    const saved = JSON.parse(kv.store.get(KEY));
    expect(saved.find((c) => c.credentialId === 'c1').signCount).toBe(9);
    expect(saved.find((c) => c.credentialId === 'c1').lastUsedAt).toBeTruthy();
    expect(saved).toHaveLength(2);
  });

  // The verifier refuses a counter that went backwards, so what reaches
  // here is either higher or 0 (an authenticator without a counter); 0
  // also clears the login count kept before v0.0.33.
  it('stores 0 from an authenticator without a counter', async () => {
    const kv = memoryKv({ [KEY]: JSON.stringify(creds()) });
    await recordPasskeyUse(kv, 'c1', 0);
    expect(JSON.parse(kv.store.get(KEY)).find((c) => c.credentialId === 'c1').signCount).toBe(0);
  });

  it('does not re-add a credential deleted after login started', async () => {
    const kv = memoryKv({ [KEY]: JSON.stringify(creds().filter((c) => c.credentialId !== 'c1')) });
    await recordPasskeyUse(kv, 'c1');
    const saved = JSON.parse(kv.store.get(KEY));
    expect(saved.map((c) => c.credentialId)).toEqual(['c2']);
  });
});
