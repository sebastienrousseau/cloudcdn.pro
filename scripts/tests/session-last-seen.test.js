// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// getCurrentSession() bumps sessions.last_seen_at at most every 5
// minutes (P-12): it is display-only, and a write per dashboard request
// is the largest steady D1 write load.

import { describe, it, expect, vi } from 'vitest';
import { getCurrentSession, SESSION_COOKIE } from '../../functions/api/auth/_lib.js';

function db(lastSeenAge) {
  const now = Math.floor(Date.now() / 1000);
  const row = {
    token_hash: 'h', user_id: 'u1', account_id: 'a1', expires_at: now + 3600, revoked_at: null,
    last_seen_at: lastSeenAge === null ? null : now - lastSeenAge,
    email: 'who@example.com', name: null, email_verified_at: null,
    account_id_full: 'a1', account_name: 'A', plan: 'free', monthly_cap_usd: 0,
  };
  return {
    prepare: vi.fn(() => ({ bind: vi.fn(() => ({ first: vi.fn(async () => row), run: vi.fn(async () => ({})) })) })),
  };
}

describe('session last_seen_at', () => {
  it.each([
    ['never recorded', null, 1],
    ['seen 10 minutes ago', 600, 1],
    ['seen 30 seconds ago', 30, 0],
  ])('writes only when stale (%s)', async (_label, age, writes) => {
    const ACCOUNTS_DB = db(age);
    const request = new Request('https://cloudcdn.pro/api/auth/me', { headers: { Cookie: `${SESSION_COOKIE}=tok` } });
    expect(await getCurrentSession({ ACCOUNTS_DB }, request)).not.toBeNull();
    const updates = ACCOUNTS_DB.prepare.mock.calls.filter(([sql]) => /UPDATE sessions SET last_seen_at/.test(sql));
    expect(updates.length).toBe(writes);
  });
});
