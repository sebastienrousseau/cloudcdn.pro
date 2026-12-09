#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * generate-dist-catalogue.mjs
 *
 * Reads scripts/dist/packages-catalogue.json (curated metadata plus entries
 * synchronised from GitHub Releases) and emits
 * cdn/en/dist/_dist.json with each package augmented by:
 *
 *   - The latest version from every declared registry (crates.io / npm /
 *     PyPI / GitHub Releases), fetched in parallel.
 *   - A primary version (chosen by registry priority) for display.
 *   - The registry endpoint URLs so the page can deep-link to each.
 *
 * The output is committed alongside the catalogue so the page can serve
 * statically; a Cron-triggered Action will eventually run this on a
 * schedule to keep versions fresh without a developer commit.
 *
 * Usage:
 *   node scripts/dist/generate-dist-catalogue.mjs
 *
 * @module scripts/dist/generate-dist-catalogue
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SPEC_PATH = resolve(__dirname, 'packages-catalogue.json');
const OUT_PATH = resolve(__dirname, '../../cdn/en/dist/_dist.json');
const CLIENTS_DIR = resolve(__dirname, '../../clients');

// Registry priority when choosing the displayed "primary" version of a
// package that's published to more than one registry.
const REGISTRY_PRIORITY = ['npm', 'crates.io', 'pypi', 'github-releases'];

const REGISTRY_ENDPOINTS = {
  npm:               (n) => `https://registry.npmjs.org/${encodeURIComponent(n)}`,
  'crates.io':       (n) => `https://crates.io/api/v1/crates/${n}`,
  pypi:              (n) => `https://pypi.org/pypi/${n}/json`,
  'github-releases': (r) => `https://api.github.com/repos/${r}/releases/latest`,
};

const REGISTRY_PAGES = {
  npm:               (n) => `https://www.npmjs.com/package/${n}`,
  'crates.io':       (n) => `https://crates.io/crates/${n}`,
  pypi:              (n) => `https://pypi.org/project/${n}/`,
  'github-releases': (r) => `https://github.com/${r}/releases/latest`,
};

const USER_AGENT = 'cloudcdn-dist-catalogue (+https://cloudcdn.pro)';
const FETCH_TIMEOUT_MS = 12_000;
const PER_PKG_CONCURRENCY = 8;

export function normaliseReleaseVersion(raw) {
  if (!raw) return null;
  const value = String(raw);
  const semantic = value.match(/(?:^|[/_-])v?(\d+(?:\.\d+)+(?:[-+][0-9A-Za-z.-]+)?)$/);
  return semantic?.[1] ?? value.replace(/^v/, '');
}

/** Pull the latest version from a single registry. Returns null on miss. */
async function fetchLatestVersion({ type, name, repo }) {
  const lookup = type === 'github-releases' ? repo : name;
  const url = REGISTRY_ENDPOINTS[type]?.(lookup);
  if (!url) return null;
  const headers = { 'user-agent': USER_AGENT };
  // GitHub API is happier with an Accept header for the releases endpoint.
  if (type === 'github-releases') {
    headers.Accept = 'application/vnd.github+json';
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
  }

  let res;
  try {
    res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch (err) {
    return { type, name: lookup, ok: false, error: err.message };
  }

  if (!res.ok) return { type, name: lookup, ok: false, status: res.status };

  const data = await res.json();
  let version = null;
  if (type === 'npm')               version = data['dist-tags']?.latest ?? null;
  else if (type === 'crates.io')    version = data.crate?.newest_version ?? data.crate?.max_version ?? null;
  else if (type === 'pypi')         version = data.info?.version ?? null;
  else if (type === 'github-releases') {
    const raw = data.tag_name ?? data.name ?? null;
    version = normaliseReleaseVersion(raw);
  }
  return {
    type,
    name: lookup,
    ok: !!version,
    version,
    page: REGISTRY_PAGES[type]?.(lookup) ?? null,
  };
}

/** Choose the primary result following REGISTRY_PRIORITY, else any hit. */
function pickPrimary(results) {
  for (const rt of REGISTRY_PRIORITY) {
    const hit = results.find((r) => r?.ok && r.type === rt);
    if (hit) return hit;
  }
  return results.find((r) => r?.ok) ?? null;
}

/**
 * A failed lookup (rate limit, outage, no token) keeps the version the
 * last run published, marked stale, instead of blanking the package.
 */
function withPrevious(result, prev) {
  if (result?.ok || !prev?.ok || !prev.version) return result;
  return { ...result, ok: true, stale: true, version: prev.version, page: prev.page ?? null };
}

/**
 * The served path of the first logo that exists, by tenant name: the
 * slug, the repository name (without .github.io), then its family (the
 * part before the first hyphen, as for bankstatementparser-writer-ofx).
 */
export function resolveLogo(pkg, clientsDir = CLIENTS_DIR) {
  if (pkg.logo) return pkg.logo;
  const repoName = String(pkg.repo || '').split('/').pop().toLowerCase().replace(/\.github\.io$/, '');
  const names = [pkg.slug, repoName, repoName.split('-')[0]];
  const hit = names.find((n) => n && existsSync(resolve(clientsDir, n, 'v1', 'logos', `${n}.svg`)));
  return hit ? `/${hit}/v1/logos/${hit}.svg` : undefined;
}

/** One registry's entry in the output: its spec plus the lookup result. */
function registryEntry(reg, result) {
  const r = result || {};
  const error = r.error ?? (r.status ? `HTTP ${r.status}` : null);
  const entry = { ...reg, version: r.version ?? null, ok: !!r.ok, page: r.page ?? null, error };
  if (r.stale) entry.stale = true;
  return entry;
}

/** Augment a single package with per-registry version info + primary. */
async function augment(pkg, previous, clientsDir) {
  const registries = pkg.registries || [];
  const fetched = await Promise.all(registries.map(fetchLatestVersion));
  const results = fetched.map((r, i) => withPrevious(r, previous?.registries?.[i]));
  const primary = pickPrimary(results);
  const logo = resolveLogo(pkg, clientsDir);

  return {
    ...pkg,
    ...(logo ? { logo } : {}),
    primary_version: primary?.version ?? null,
    primary_registry: primary?.type ?? null,
    registries: registries.map((r, i) => registryEntry(r, results[i])),
  };
}

/** The packages of the last published output, by slug; empty when absent. */
function readPrevious(outFile) {
  if (!existsSync(outFile)) return new Map();
  const prev = JSON.parse(readFileSync(outFile, 'utf-8'));
  return new Map((prev.packages || []).map((p) => [p.slug, p]));
}

/** Run an async map with a bounded concurrency. */
async function mapConcurrent(items, fn, concurrency) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(new Array(Math.min(concurrency, items.length)).fill(0).map(async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  }));
  return out;
}

/**
 * Read the catalogue, fetch every version in parallel (bounded), and
 * write the augmented output.
 *
 * @param {string} [specPathOverride]
 * @param {string} [outPathOverride]
 * @param {string} [clientsDirOverride]
 * @returns {Promise<{ packages: number, registries: number }>}
 */
export async function main(specPathOverride, outPathOverride, clientsDirOverride) {
  const specFile = specPathOverride || SPEC_PATH;
  const outFile = outPathOverride || OUT_PATH;
  const spec = JSON.parse(readFileSync(specFile, 'utf-8'));

  const previous = readPrevious(outFile);
  const clientsDir = clientsDirOverride || CLIENTS_DIR;
  const augmented = await mapConcurrent(
    spec.packages, (pkg) => augment(pkg, previous.get(pkg.slug), clientsDir), PER_PKG_CONCURRENCY);

  const out = {
    generated_at: new Date().toISOString(),
    featured: spec.featured ?? null,
    categories: spec.categories,
    packages: augmented,
  };

  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, JSON.stringify(out, null, 2) + '\n');

  const regCount = augmented.reduce((s, p) => s + (p.registries?.length ?? 0), 0);
  console.log(`wrote ${outFile}`);
  console.log(`  ${augmented.length} packages, ${regCount} registry lookups`);
  const missing = augmented.filter((p) => !p.primary_version);
  if (missing.length > 0) {
    console.log(`  WARNING: ${missing.length} package(s) have no primary version:`);
    for (const p of missing) console.log(`    - ${p.slug}`);
  }
  return { packages: augmented.length, registries: regCount };
}

const isMain = process.argv[1] && (
  process.argv[1].endsWith('generate-dist-catalogue.mjs') ||
  process.argv[1] === fileURLToPath(import.meta.url)
);
if (isMain) main().catch((err) => {
  console.error(err);
  process.exit(1);
});
