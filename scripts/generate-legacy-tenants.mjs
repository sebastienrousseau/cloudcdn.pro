#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Write functions/api/_legacy-tenants.json: the sorted list of legacy
 * tenant directory names under clients/, as tracked by git. The edge
 * reserves every name in it so no self-service account can claim a
 * legacy tenant's slug (finding A-01/S-03).
 *
 * Usage:
 *   node scripts/generate-legacy-tenants.mjs          # write the file
 *   node scripts/generate-legacy-tenants.mjs --check  # exit 1 on drift
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = resolve(ROOT, 'functions/api/_legacy-tenants.json');

export function tenantsFromPaths(paths) {
  const names = new Set();
  for (const p of paths) {
    const parts = p.split('/');
    if (parts.length > 2 && parts[0] === 'clients') names.add(parts[1]);
  }
  return [...names].sort();
}

export function legacyTenants(cwd = ROOT) {
  const out = execFileSync('git', ['ls-files', 'clients'], { cwd, encoding: 'utf8' });
  return tenantsFromPaths(out.split('\n').filter(Boolean));
}

export function render(tenants) {
  return `${JSON.stringify(tenants, null, 2)}\n`;
}

function main(argv) {
  const expected = render(legacyTenants());
  if (argv.includes('--check')) {
    if (readFileSync(OUTPUT, 'utf8') !== expected) {
      console.error('functions/api/_legacy-tenants.json is stale; run node scripts/generate-legacy-tenants.mjs');
      process.exit(1);
    }
    return;
  }
  writeFileSync(OUTPUT, expected);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
