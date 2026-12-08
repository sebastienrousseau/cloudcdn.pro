// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Cookie-authenticated routes are called only from cloudcdn.pro itself.
// They grant no cross-origin access: `*` with Allow-Credentials is a
// combination browsers refuse anyway, and an allowlist would only widen
// who can read a signed-in user's data.

import { describe, it, expect } from 'vitest';
import { AUTH_CORS, authJson } from '../../functions/api/auth/_lib.js';
import * as login from '../../functions/api/auth/password/login.js';
import * as apiKeys from '../../functions/api/account/api-keys.js';

describe('cookie-route CORS', () => {
  it('AUTH_CORS grants no origin and no credentials', () => {
    expect(AUTH_CORS['Access-Control-Allow-Origin']).toBeUndefined();
    expect(AUTH_CORS['Access-Control-Allow-Credentials']).toBeUndefined();
  });

  it('JSON and preflight responses carry no cross-origin grant', async () => {
    for (const res of [authJson({ ok: true }), await login.onRequestOptions(), await apiKeys.onRequestOptions()]) {
      expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
      expect(res.headers.get('Access-Control-Allow-Credentials')).toBeNull();
    }
  });
});
