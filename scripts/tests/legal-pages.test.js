// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Sign-up records consent to the Terms of Service and Privacy Policy at
// POLICY_VERSION. Both pages must exist where the sign-up form links
// them, and carry the same version, or users consent to a missing page.

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { POLICY_VERSION } from '../../functions/api/auth/_lib.js';

const path = (p) => new URL(`../../${p}`, import.meta.url);
const read = (p) => readFileSync(path(p), 'utf8');
const PAGES = ['privacy', 'terms'];

describe('legal pages', () => {
  it.each(PAGES)('sign-up links /content/%s and the page exists', (name) => {
    expect(read('cdn/en/sign-up/index.html')).toContain(`href="/content/${name}"`);
    expect(existsSync(path(`cdn/en/content/${name}.html`))).toBe(true);
  });

  it.each(PAGES)('/content/%s carries the consent version', (name) => {
    expect(read(`cdn/en/content/${name}.html`)).toContain(`Version ${POLICY_VERSION}.`);
  });

  it('the homepage footer links both pages', () => {
    const footer = read('cdn/en/index.html').match(/<footer>[\s\S]*?<\/footer>/)[0];
    for (const name of PAGES) expect(footer).toContain(`href="/content/${name}"`);
  });
});
