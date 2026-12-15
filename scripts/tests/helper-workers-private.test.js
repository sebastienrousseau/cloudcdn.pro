// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Helper Workers are reached only through service and Durable Object
// bindings. Left at wrangler's defaults they also answer on a public
// *.workers.dev URL (and per-version preview URLs), which exposed the
// auth-hasher's /hash and /verify to anyone.

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const WORKERS = join(import.meta.dirname, '../../workers');

describe('helper Workers stay private', () => {
  for (const entry of readdirSync(WORKERS, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const { name } = entry;
    it(`${name} disables workers.dev and preview URLs`, () => {
      const toml = readFileSync(join(WORKERS, name, 'wrangler.toml'), 'utf8');
      expect(toml).toMatch(/^workers_dev\s*=\s*false\s*$/m);
      expect(toml).toMatch(/^preview_urls\s*=\s*false\s*$/m);
    });
  }
});
