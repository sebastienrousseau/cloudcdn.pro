// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// GitHub expands ${{ }} into a run: script before the shell parses it,
// so a dispatch input, step output or event field spliced in there runs
// as code. Such values must reach the shell through env: instead.

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(import.meta.dirname, '../../.github/workflows');
const UNTRUSTED = /\$\{\{\s*(inputs\.|steps\.|github\.event\.|github\.head_ref)/;

export function untrustedInRun(text) {
  const hits = [];
  let runIndent = -1;
  text.split('\n').forEach((line, i) => {
    const indent = line.search(/\S/);
    if (runIndent >= 0 && indent >= 0 && indent <= runIndent) runIndent = -1;
    const run = line.match(/^(\s*)(?:-\s+)?run:\s*(.*)$/);
    if (run) {
      if (/^[|>]/.test(run[2])) runIndent = line.indexOf('run:');
      else if (UNTRUSTED.test(run[2])) hits.push(i + 1);
      return;
    }
    if (runIndent >= 0 && UNTRUSTED.test(line)) hits.push(i + 1);
  });
  return hits;
}

describe('workflow script injection', () => {
  it('detects an input spliced into a run block', () => {
    expect(untrustedInRun('    steps:\n      - run: |\n          echo "${{ inputs.tag }}"\n        env:\n          T: ${{ inputs.tag }}\n')).toEqual([3]);
  });
  for (const name of readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f))) {
    it(`${name} passes untrusted values through env`, () => {
      expect(untrustedInRun(readFileSync(join(DIR, name), 'utf8'))).toEqual([]);
    });
  }
});
