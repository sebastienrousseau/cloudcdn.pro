// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Secrets must be compared with safeEqual, never with === or !==, so the
// comparison time does not reveal how much of a guessed key is right.

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { safeEqual } from '../../functions/api/_secrets.js';

const SECRETS = ['ACCOUNT_KEY', 'STORAGE_KEY', 'PURGE_KEY', 'ANALYTICS_KEY', 'ACCESS_KEY', 'DASHBOARD_PASSWORD'];
const PATTERN = new RegExp(`[!=]==?\\s*env\\??\\.(${SECRETS.join('|')})\\b|\\benv\\??\\.(${SECRETS.join('|')})\\s*[!=]==?`);

function jsFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return jsFiles(p);
    return p.endsWith('.js') ? [p] : [];
  });
}

describe('secret comparison', () => {
  it('no handler compares a secret with === or !==', () => {
    const offenders = ['functions', 'workers']
      .flatMap((d) => jsFiles(d))
      .flatMap((f) => readFileSync(f, 'utf8').split('\n').map((line, i) => [f, i + 1, line]))
      .filter(([, , line]) => PATTERN.test(line))
      .map(([f, n]) => `${f}:${n}`);
    expect(offenders).toEqual([]);
  });

  it.each([
    ['secret-value', 'secret-value', true],
    ['secret-valuX', 'secret-value', false],
    ['secret', 'secret-value', false],
    ['secret-value-longer', 'secret-value', false],
    ['', 'secret-value', false],
    [null, 'secret-value', false],
    [undefined, 'secret-value', false],
    ['x', '', false],
    ['x', undefined, false],
  ])('safeEqual(%j, %j) is %s', (a, b, want) => {
    expect(safeEqual(a, b)).toBe(want);
  });
});
