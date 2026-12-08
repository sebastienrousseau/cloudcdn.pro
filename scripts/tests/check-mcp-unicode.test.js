// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { findForbidden, scanMcpUnicode } from '../check-mcp-unicode.mjs';

const SCRIPT = resolve(import.meta.dirname, '..', 'check-mcp-unicode.mjs');

function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'mcp-unicode-'));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(join(dir, rel, '..'), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  return dir;
}

describe('findForbidden', () => {
  it.each([
    ['TAG character', '\u{E0041}', 'U+E0041'],
    ['TAG range end', '\u{E007F}', 'U+E007F'],
    ['zero-width space', '\u200B', 'U+200B'],
    ['zero-width joiner', '\u200D', 'U+200D'],
    ['word joiner', '\u2060', 'U+2060'],
    ['byte-order mark', '\uFEFF', 'U+FEFF'],
    ['LRE', '\u202A', 'U+202A'],
    ['RLO', '\u202E', 'U+202E'],
    ['LRI', '\u2066', 'U+2066'],
    ['PDI', '\u2069', 'U+2069'],
  ])('flags a %s with its position', (_label, ch, codePoint) => {
    expect(findForbidden(`ok\ndesc: 'Lists${ch} files'`)).toEqual([{ line: 2, column: 13, codePoint }]);
  });

  it('accepts ordinary text, em dashes and emoji', () => {
    expect(findForbidden("'List zones — fast ✅ café'")).toEqual([]);
  });
});

describe('scanMcpUnicode', () => {
  it('reports hits in shipped files and ignores tests, node_modules and other extensions', () => {
    const dir = fixture({
      'lib/tools/x.js': "server.tool('x', 'Read\u{E0049}\u{E0047} files', {});\n",
      'README.md': 'clean\n',
      'api-surface.json': '{"tools":["a\u200Bb"]}\n',
      'tests/x.test.js': '\u202E\n',
      'node_modules/pkg/index.js': '\u200B\n',
      'notes.txt': '\u200B\n',
    });
    try {
      const hits = scanMcpUnicode(dir).map((h) => h.replace(/^.*?(?=(lib|api-surface))/, ''));
      expect(hits).toEqual([
        'api-surface.json:1:13 U+200B',
        'lib/tools/x.js:1:23 U+E0049',
        'lib/tools/x.js:1:24 U+E0047',
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('passes on the real mcp/ tree', () => {
    expect(scanMcpUnicode()).toEqual([]);
  });

  it('exits non-zero from the CLI when a hit is found, zero when clean', () => {
    const bad = fixture({ 'server.js': "'a\u2066b'\n" });
    const good = fixture({ 'server.js': "'ab'\n" });
    try {
      expect(() => execFileSync(process.execPath, [SCRIPT, bad], { stdio: 'pipe' })).toThrow(/U\+2066/);
      expect(execFileSync(process.execPath, [SCRIPT, good], { encoding: 'utf8' })).toMatch(/no TAG/);
    } finally {
      rmSync(bad, { recursive: true, force: true });
      rmSync(good, { recursive: true, force: true });
    }
  });
});
