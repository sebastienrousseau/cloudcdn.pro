// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Self-serve sign-up opened in v0.0.33. The sign-up, OAuth and passkey
// endpoints return 503 launch_gated unless LAUNCH_PUBLIC is exactly "1",
// so pin the committed value and the public pricing page that states it.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

describe('launch flag', () => {
  it('opens self-serve sign-up in the committed configuration', () => {
    expect(read('wrangler.toml')).toMatch(/^LAUNCH_PUBLIC = "1"$/m);
  });

  it('is described as open on the pricing page', () => {
    const pricing = read('cdn/en/content/pricing.md');
    expect(pricing).not.toMatch(/sign-up is not open/i);
    expect(pricing).toMatch(/LAUNCH_PUBLIC/);
  });
});
