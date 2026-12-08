// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// The account session (D1) and the admin dashboard session (HMAC) used
// the same cookie name, so signing in to one replaced the other. Each now
// has its own __Host- name: the browser accepts it only with Secure,
// Path=/ and no Domain, so a subdomain or plain-HTTP page cannot set or
// shadow it.

import { describe, it, expect } from 'vitest';
import { hmacSign, authenticateAccess } from '../../functions/api/_shared.js';
import { ADMIN_SESSION_COOKIE } from '../../functions/api/_session.js';
import { SESSION_COOKIE, sessionCookieHeader, clearedSessionCookieHeader } from '../../functions/api/auth/_lib.js';

const SECRET = 'admin-secret';
async function adminToken() {
  const token = `${Math.floor(Date.now() / 1000) + 3600}.${'ab'.repeat(16)}`;
  return `${token}.${await hmacSign(SECRET, token)}`;
}

describe('session cookie names', () => {
  it('uses two distinct __Host- names', () => {
    expect(SESSION_COOKIE).toBe('__Host-cdn_session');
    expect(ADMIN_SESSION_COOKIE).toBe('__Host-cdn_admin');
  });

  it('account session cookies meet the __Host- rules', () => {
    for (const h of [sessionCookieHeader('t', 60), clearedSessionCookieHeader()]) {
      expect(h).toMatch(/^__Host-cdn_session=/);
      expect(h).toContain('; Path=/;');
      expect(h).toContain('; Secure');
      expect(h).not.toMatch(/Domain=/i);
    }
  });

  it('the admin check reads only the admin cookie', async () => {
    const env = { DASHBOARD_SECRET: SECRET, STORAGE_KEY: 'k' };
    const req = (cookie) => ({ headers: new Headers({ Cookie: cookie }) });
    const t = await adminToken();
    expect(await authenticateAccess(req(`__Host-cdn_admin=${t}`), env)).toBe(true);
    expect(await authenticateAccess(req(`cdn_session=${t}`), env)).toBe(false);
    expect(await authenticateAccess(req(`__Host-cdn_session=${t}`), env)).toBe(false);
  });
});
