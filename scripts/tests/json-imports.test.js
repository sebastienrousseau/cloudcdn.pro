// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Vitest and esbuild accept `import x from './a.json'`, but plain Node
// (fuzz/replay.mjs, scripts) refuses it without `with { type: 'json' }`.

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

describe('JSON imports in functions/', () => {
  it('all carry the json import attribute', () => {
    const files = execFileSync('git', ['ls-files', 'functions/*.js', 'functions/**/*.js'], { encoding: 'utf8' }).split('\n').filter(Boolean);
    const bare = [];
    for (const f of files) {
      for (const line of readFileSync(f, 'utf8').split('\n')) {
        if (/^\s*import\s.+from\s+['"][^'"]+\.json['"]/.test(line) && !/with\s*\{\s*type:\s*['"]json['"]\s*\}/.test(line)) bare.push(`${f}: ${line.trim()}`);
      }
    }
    expect(bare).toEqual([]);
  });
});
