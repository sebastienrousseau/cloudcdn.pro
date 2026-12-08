// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Cloudflare's Turnstile test site keys (1x…, 2x…, 3x…) only issue
// dummy tokens, which siteverify refuses with a real secret key, so
// shipping one would reject every sign-up once TURNSTILE_SECRET_KEY is
// bound. The page must carry the production widget's site key.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../../cdn/en/sign-up/index.html', import.meta.url), 'utf8');
const keys = [...html.matchAll(/data-sitekey="([^"]*)"/g)].map((m) => m[1]);

describe('sign-up Turnstile site key', () => {
  it('is the production widget key, not a Cloudflare test key', () => {
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatch(/^0x4[A-Za-z0-9_-]{18,}$/);
    expect(keys[0]).not.toMatch(/^[123]x0{20}/);
  });
});
