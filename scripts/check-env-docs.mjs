#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT
/**
 * Fail when functions/ reads an environment variable or binding that
 * neither SECRETS.md nor wrangler.toml names, so operators can always
 * find what a deploy needs. Reads `env.X`, `env?.X` and the
 * `*Env: "X"` name strings the OAuth provider table uses.
 *
 * Usage: node scripts/check-env-docs.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = '[A-Z][A-Z0-9_]+';
const ENV_READ = new RegExp(`\\benv\\??\\.(${NAME})`, 'g');
const ENV_STRING = new RegExp(`[A-Za-z]+Env:\\s*["'](${NAME})["']`, 'g');

function* sourceFiles(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) yield* sourceFiles(full);
    else if (/\.m?js$/.test(e.name) && !/\.test\.m?js$/.test(e.name)) yield full;
  }
}

function matches(text, re) {
  return [...text.matchAll(re)].map((m) => m[1]);
}

/** @param {string} root @returns {Set<string>} */
export function usedEnvNames(root) {
  const names = new Set();
  for (const file of sourceFiles(join(root, 'functions'))) {
    const text = readFileSync(file, 'utf8');
    for (const n of [...matches(text, ENV_READ), ...matches(text, ENV_STRING)]) names.add(n);
  }
  return names;
}

/** @param {string} root @returns {Set<string>} */
export function documentedNames(root) {
  const secrets = readFileSync(join(root, 'SECRETS.md'), 'utf8');
  const toml = readFileSync(join(root, 'wrangler.toml'), 'utf8');
  return new Set([
    ...matches(secrets, new RegExp(`\`(${NAME})\``, 'g')),
    ...matches(toml, new RegExp(`^(${NAME})\\s*=`, 'gm')),
    ...matches(toml, new RegExp(`^\\s*(?:binding|name)\\s*=\\s*"(${NAME})"`, 'gm')),
  ]);
}

/** @param {string} root @returns {string[]} sorted undocumented names */
export function undocumentedEnv(root) {
  const documented = documentedNames(root);
  return [...usedEnvNames(root)].filter((n) => !documented.has(n)).sort();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const missing = undocumentedEnv(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
  if (missing.length > 0) {
    process.stderr.write(`env-docs: document these in SECRETS.md: ${missing.join(', ')}\n`);
    process.exit(1);
  }
  process.stdout.write('env-docs: every env name functions/ reads is documented\n');
}
