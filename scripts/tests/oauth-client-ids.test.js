// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Each OAuth provider is switched off unless its public client ID is a
// plain var in wrangler.toml (its secret is a Pages secret). Pin the
// IDs to each provider's format, and keep every secret out of the file.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const toml = readFileSync(new URL('../../wrangler.toml', import.meta.url), 'utf8');
const varOf = (name) => toml.match(new RegExp(`^${name}\\s*=\\s*"([^"]*)"`, 'm'))?.[1];

describe('OAuth client IDs in wrangler.toml', () => {
  it.each([
    ['GOOGLE_OAUTH_CLIENT_ID', /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/],
    ['GITHUB_OAUTH_CLIENT_ID', /^Ov23[A-Za-z0-9]{16}$/],
    ['APPLE_OAUTH_CLIENT_ID', /^pro\.cloudcdn\.[a-z]+$/],
    ['APPLE_OAUTH_TEAM_ID', /^[A-Z0-9]{10}$/],
    ['APPLE_OAUTH_KEY_ID', /^[A-Z0-9]{10}$/],
  ])('%s is set in the provider format', (name, shape) => {
    expect(varOf(name)).toMatch(shape);
  });

  it('carries no OAuth secret', () => {
    expect(toml).not.toMatch(/^\s*\w*OAUTH\w*(SECRET|PRIVATE_KEY)\s*=/m);
    expect(toml).not.toMatch(/GOCSPX-|BEGIN PRIVATE KEY/);
  });
});
