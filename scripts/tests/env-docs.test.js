// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { usedEnvNames, documentedNames, undocumentedEnv } from '../check-env-docs.mjs';

function workspace(files) {
  const root = mkdtempSync(join(tmpdir(), 'env-docs-'));
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(join(root, rel, '..'), { recursive: true });
    writeFileSync(join(root, rel), body);
  }
  return root;
}

describe('check-env-docs', () => {
  const root = workspace({
    'functions/api/a.js': 'const x = env.FOO_KEY; const y = env?.BAR; const c = { clientIdEnv: "BAZ_ID" };',
    'functions/api/a.test.js': 'env.TEST_ONLY',
    'SECRETS.md': '| `FOO_KEY` | Secret | x |',
    'wrangler.toml': 'STRICT_AUTH = "1"\n[[kv_namespaces]]\nbinding = "BAR"\n',
  });

  it('finds property reads and *Env name strings, skipping tests', () => {
    expect([...usedEnvNames(root)].sort()).toEqual(['BAR', 'BAZ_ID', 'FOO_KEY']);
  });

  it('treats SECRETS.md names and wrangler.toml vars and bindings as documented', () => {
    expect([...documentedNames(root)].sort()).toEqual(['BAR', 'FOO_KEY', 'STRICT_AUTH']);
  });

  it('reports only the undocumented names', () => {
    expect(undocumentedEnv(root)).toEqual(['BAZ_ID']);
  });

  it('passes on the repository', () => {
    expect(undocumentedEnv(process.cwd())).toEqual([]);
  });
});
