#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT
/**
 * Stage the Pages asset directory (`public/`) from an allowlist.
 *
 * Pages used to serve the repository root, so /wrangler.toml,
 * /package.json, /AGENTS.md and the build scripts were all public.
 * Only the paths below are deployed; Functions still build from the
 * root `functions/` directory. Files are hard-linked where possible
 * (clients/ and stocks/ are about 0.5 GB), copied otherwise.
 *
 * Usage: node scripts/build-public.mjs [--out public]
 */
import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Top-level paths that make up the public site. */
export const PUBLIC_PATHS = [
  'cdn', 'clients', 'stocks',
  'manifest.json', 'BingSiteAuth.xml',
  '_headers', '_redirects', '_routes.json',
];

/** Never deployed, wherever they appear. */
const SKIP_NAMES = new Set(['.DS_Store', 'node_modules']);

function linkOrCopy(src, dest) {
  try {
    linkSync(src, dest);
  } catch {
    copyFileSync(src, dest);
  }
}

function stage(src, dest) {
  if (statSync(src).isDirectory()) {
    mkdirSync(dest, { recursive: true });
    for (const name of readdirSync(src)) {
      if (!SKIP_NAMES.has(name)) stage(join(src, name), join(dest, name));
    }
    return;
  }
  linkOrCopy(src, dest);
}

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

const FORBIDDEN_ANYWHERE = /(^|\/)\.(?!well-known\/)|\.(toml|sql)$|(^|\/)package(-lock)?\.json$/;
const ROOT_ALLOWED = new Set(PUBLIC_PATHS.filter((p) => !['cdn', 'clients', 'stocks'].includes(p)));

/**
 * Paths in the staged tree that must not be served: dotfiles, TOML,
 * SQL, package manifests, and any root file outside the allowlist.
 *
 * @param {string} outDir
 * @returns {string[]} offending paths relative to outDir
 */
export function forbiddenFiles(outDir) {
  const bad = [];
  for (const file of walk(outDir)) {
    const rel = relative(outDir, file).split(sep).join('/');
    const atRoot = !rel.includes('/');
    if (FORBIDDEN_ANYWHERE.test(rel) || (atRoot && !ROOT_ALLOWED.has(rel))) bad.push(rel);
  }
  return bad;
}

/**
 * Manifest entries with no staged file. Stock paths are stored as-is
 * (stocks/...); tenant paths are relative to clients/.
 *
 * @param {string} outDir
 * @returns {string[]}
 */
export function missingManifestPaths(outDir) {
  const manifest = JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8'));
  return manifest
    .map((e) => e.path)
    .filter((p) => !existsSync(join(outDir, p.startsWith('stocks/') ? p : join('clients', p))));
}

/**
 * Replace the staged manifest.json with a minified copy: about 165 KB
 * less to parse on every isolate's first asset request. The repository
 * keeps the readable form. The staged file is a hard link to the
 * repository copy, so unlink it before writing.
 *
 * @param {string} outDir
 */
function minifyManifest(outDir) {
  const file = join(outDir, 'manifest.json');
  const minified = JSON.stringify(JSON.parse(readFileSync(file, 'utf8')));
  rmSync(file);
  writeFileSync(file, minified);
}

/**
 * @param {{ root?: string, out?: string }} [opts]
 * @returns {{ out: string, forbidden: string[], missing: string[] }}
 */
export function buildPublic({ root = ROOT, out = join(ROOT, 'public') } = {}) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const p of PUBLIC_PATHS) stage(join(root, p), join(out, p));
  minifyManifest(out);
  return { out, forbidden: forbiddenFiles(out), missing: missingManifestPaths(out) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const i = process.argv.indexOf('--out');
  const res = buildPublic(i === -1 ? {} : { out: resolve(process.argv[i + 1]) });
  const problems = [...res.forbidden.map((f) => `forbidden: ${f}`), ...res.missing.map((f) => `missing: ${f}`)];
  if (problems.length > 0) {
    for (const p of problems) process.stderr.write(`${p}\n`);
    process.exit(1);
  }
  process.stdout.write(`staged ${relative(ROOT, res.out) || '.'} (${PUBLIC_PATHS.length} roots)\n`);
}
