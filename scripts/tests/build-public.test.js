// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Pages must deploy an allowlisted public/ tree, not the repository
// root (which served /wrangler.toml, /package.json and /AGENTS.md).

import { describe, it, expect, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPublic, forbiddenFiles, PUBLIC_PATHS } from '../build-public.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'build-public-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function put(root, rel, body = 'x') {
  mkdirSync(join(root, rel, '..'), { recursive: true });
  writeFileSync(join(root, rel), body);
}

function fixture() {
  const root = join(tmp, 'repo');
  for (const p of PUBLIC_PATHS.filter((x) => x.includes('.') || x.startsWith('_'))) put(root, p);
  put(root, 'manifest.json', JSON.stringify([{ path: 'acme/logo.svg' }, { path: 'stocks/images/a.webp' }]));
  put(root, 'cdn/en/index.html');
  put(root, 'cdn/en/.DS_Store');
  put(root, 'clients/acme/logo.svg');
  put(root, 'stocks/images/a.webp');
  for (const f of ['wrangler.toml', 'package.json', 'AGENTS.md', '.cfignore', 'scripts/x.mjs', 'functions/api/a.js']) put(root, f);
  return root;
}

describe('build-public', () => {
  const root = fixture();
  const out = join(tmp, 'public');
  const res = buildPublic({ root, out });

  it('stages only the allowlisted roots', () => {
    expect(res.forbidden).toEqual([]);
    expect(res.missing).toEqual([]);
    expect(existsSync(join(out, 'cdn/en/index.html'))).toBe(true);
    expect(readFileSync(join(out, 'clients/acme/logo.svg'), 'utf8')).toBe('x');
    for (const f of ['wrangler.toml', 'package.json', 'AGENTS.md', '.cfignore', 'scripts', 'functions', 'cdn/en/.DS_Store']) {
      expect(existsSync(join(out, f)), f).toBe(false);
    }
  });

  it('ships the manifest minified without touching the repository copy', () => {
    const pretty = JSON.stringify(JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')), null, 2);
    writeFileSync(join(root, 'manifest.json'), pretty);
    const staged = buildPublic({ root, out: join(tmp, 'public-min') }).out;
    const shipped = readFileSync(join(staged, 'manifest.json'), 'utf8');
    expect(shipped).toBe(JSON.stringify(JSON.parse(pretty)));
    expect(readFileSync(join(root, 'manifest.json'), 'utf8')).toBe(pretty);
  });

  it('reports a manifest entry with no file', () => {
    rmSync(join(out, 'clients/acme/logo.svg'));
    const again = buildPublic({ root, out: join(tmp, 'public2') });
    expect(again.missing).toEqual([]);
    rmSync(join(root, 'stocks/images/a.webp'));
    expect(buildPublic({ root, out: join(tmp, 'public3') }).missing).toEqual(['stocks/images/a.webp']);
  });

  it('flags files that must never be served', () => {
    const bad = join(tmp, 'bad');
    for (const f of ['README.md', 'cdn/.env', 'clients/a/wrangler.toml', 'stocks/package.json', 'cdn/x.sql', 'cdn/.well-known/security.txt', 'manifest.json']) put(bad, f);
    expect(forbiddenFiles(bad).sort()).toEqual(['README.md', 'cdn/.env', 'cdn/x.sql', 'clients/a/wrangler.toml', 'stocks/package.json']);
  });
});
