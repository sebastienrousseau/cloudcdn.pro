#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Invisible-Unicode lint for the MCP server (`mcp/`).
 *
 * Tool names, descriptions and input schemas are read by the model as
 * instructions, so characters a reviewer cannot see are a prompt-injection
 * channel ("tool poisoning"). Fails when any shipped source, JSON or
 * Markdown file under `mcp/` (tests, node_modules and coverage excluded)
 * contains:
 *
 *   - Unicode TAG characters        U+E0000-U+E007F
 *   - zero-width characters         U+200B-U+200D, U+2060, U+FEFF
 *   - bidirectional controls        U+202A-U+202E, U+2066-U+2069
 *
 * Usage: node scripts/check-mcp-unicode.mjs [dir]
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['node_modules', 'coverage', 'tests']);
const EXTS = new Set(['.js', '.mjs', '.cjs', '.json', '.md']);
const FORBIDDEN = /[\u{E0000}-\u{E007F}\u200B-\u200D\u2060\uFEFF\u202A-\u202E\u2066-\u2069]/gu;

/**
 * Find forbidden characters in `text`.
 *
 * @param {string} text
 * @returns {Array<{ line: number, column: number, codePoint: string }>}
 */
export function findForbidden(text) {
  const hits = [];
  text.split('\n').forEach((lineText, i) => {
    for (const match of lineText.matchAll(FORBIDDEN)) {
      const hex = match[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
      const column = [...lineText.slice(0, match.index)].length + 1;
      hits.push({ line: i + 1, column, codePoint: `U+${hex}` });
    }
  });
  return hits;
}

function collectFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) collectFiles(full, out);
    } else if (EXTS.has(extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Scan every checked file under `dir`.
 *
 * @param {string} [dir] - Directory to scan (default: `<repo>/mcp`).
 * @returns {string[]} One `path:line:col U+XXXX` entry per hit.
 */
export function scanMcpUnicode(dir = join(ROOT, 'mcp')) {
  const problems = [];
  for (const file of collectFiles(dir).sort()) {
    for (const hit of findForbidden(readFileSync(file, 'utf8'))) {
      problems.push(`${relative(ROOT, file)}:${hit.line}:${hit.column} ${hit.codePoint}`);
    }
  }
  return problems;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const problems = scanMcpUnicode(process.argv[2] ? resolve(process.argv[2]) : undefined);
  if (problems.length > 0) {
    process.stderr.write(`Invisible or bidi Unicode in mcp/ (tool-poisoning risk):\n${problems.map((p) => `  ${p}`).join('\n')}\n`);
    process.exit(1);
  }
  process.stdout.write('mcp-unicode: no TAG, zero-width or bidi control characters in mcp/\n');
}
