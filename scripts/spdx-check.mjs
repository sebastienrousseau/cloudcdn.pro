#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Verify that every human-authored source file in the repository carries both
 * `SPDX-FileCopyrightText:` and `SPDX-License-Identifier:` in its opening
 * header block (OpenSSF Best Practices Gold `copyright_per_file` and
 * `license_per_file`).
 */

import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirnameFromUrl(import.meta.url), '..');

const SKIP_DIRS = new Set([
  '.git',
  '.claude',
  '.husky',
  '.wrangler',
  'clients',
  'coverage',
  'node_modules',
  'playwright-report',
  'site',
  'stocks',
  'test-results',
  'vendor',
]);

const SKIP_PREFIXES = [
  '.github/ISSUE_TEMPLATE/',
  'cdn/en/api-reference/clients/',
  'cdn/shared/vendor/',
];

const SKIP_FILES = new Set([
  '.DS_Store',
  '.cfignore',
  '.dockerignore',
  '.gitignore',
  '.github/pull_request_template.md',
  'CITATION.cff',
  'CODEOWNERS',
  'KEYS.asc',
  'LICENSE',
  'LICENSE-APACHE',
  'LICENSE-MIT',
  'cloudcdn-paths.d.ts',
]);

const SOURCE_EXTS = new Set([
  '.js',
  '.mjs',
  '.sh',
  '.yml',
  '.yaml',
  '.md',
  '.toml',
  '.sql',
  '.jsonc',
  '.rb',
  '.nix',
]);

const SOURCE_BASENAMES = new Set([
  'Makefile',
  'GNUmakefile',
  'Dockerfile',
  'PKGBUILD',
  '.editorconfig',
]);

function dirnameFromUrl(url) {
  const full = fileURLToPath(url);
  return full.slice(0, full.lastIndexOf('/'));
}

export function shouldCheckFile(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  const base = basename(norm);
  if (SKIP_FILES.has(norm) || SKIP_FILES.has(base)) return false;
  if (SKIP_PREFIXES.some((prefix) => norm.startsWith(prefix))) return false;
  if (norm.startsWith('cdn/')) {
    const ext = extname(norm);
    return ext === '.js' || ext === '.mjs';
  }
  return SOURCE_EXTS.has(extname(norm)) || SOURCE_BASENAMES.has(base);
}

export function hasSpdxHeaders(content) {
  const head = content.split(/\r?\n/, 6).join('\n');
  return (
    head.includes('SPDX-FileCopyrightText:') &&
    head.includes('SPDX-License-Identifier:')
  );
}

function collectFiles(rootDir, currentDir = rootDir, out = []) {
  for (const entry of readdirSync(currentDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) {
        collectFiles(rootDir, join(currentDir, entry.name), out);
      }
      continue;
    }
    const full = join(currentDir, entry.name);
    const rel = relative(rootDir, full);
    if (shouldCheckFile(rel)) out.push(rel);
  }
  return out;
}

export function auditSpdx(rootDir = ROOT) {
  const files = collectFiles(rootDir).sort();
  const missing = [];
  for (const rel of files) {
    const text = readFileSync(join(rootDir, rel), 'utf8');
    if (!hasSpdxHeaders(text)) missing.push(rel);
  }
  return { checked: files.length, missing };
}

function runCli() {
  const { checked, missing } = auditSpdx(ROOT);
  if (missing.length > 0) {
    console.error(
      `spdx-check: ${missing.length} file(s) missing SPDX copyright/license header:`
    );
    for (const rel of missing) console.error(`  ${rel}`);
    process.exit(1);
  }
  console.log(
    `spdx-check: ${checked} source files verified with SPDX copyright and license headers`
  );
}

const isMain =
  process.argv[1] &&
  realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);

if (isMain) {
  runCli();
}
