#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Public API SemVer breakage & strict JSDoc checker (`check:semver`).
 *
 * Uses only Node.js built-ins (no `mcp/node_modules` imports) so it runs in
 * root-only CI workflows (`node-ci.yml`) as well as full MCP jobs:
 * 1. Compares `cdn/en/api-reference/openapi.json` routes and HTTP methods
 *    against the latest `v0.0.*` Git tag (when present).
 * 2. Compares `@sebastienrousseau/cloudcdn-mcp` exports, CLI flags, tools, and
 *    resource URIs against `mcp/api-surface.json`.
 * 3. Verifies every `export function` in `mcp/`'s public entry modules carries
 *    a preceding `/** ... *\/` JSDoc block (`missing_docs` warnings denied).
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLI_OPTIONS } from '../mcp/lib/cli.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SURFACE_PATH = join(ROOT, 'mcp', 'api-surface.json');
const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'];
const TOOL_CALL_RE = /\bserver\.tool\(\s*['"]([^'"]+)['"]/g;
const RESOURCE_URI_RE = /\bserver\.resource\(\s*['"][^'"]+['"]\s*,\s*['"]([^'"]+)['"]/g;
const EXPORT_FN_LINE_RE = /^export\s+(?:async\s+)?function\s+([A-Za-z0-9_]+)/;

function extractMatchesInDir(dir, regex) {
  const found = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.js')) continue;
    const text = readFileSync(join(dir, name), 'utf8');
    for (const match of text.matchAll(regex)) {
      found.push(match[1]);
    }
  }
  return found.sort();
}

export function collectMcpSurface(repoRoot = ROOT) {
  const pkg = JSON.parse(readFileSync(join(repoRoot, 'mcp', 'package.json'), 'utf8'));
  const toolsDir = join(repoRoot, 'mcp', 'lib', 'tools');
  const resourcesDir = join(repoRoot, 'mcp', 'lib', 'resources');
  return {
    exports: Object.keys(pkg.exports || {}).sort(),
    bin: Object.keys(pkg.bin || {}).sort(),
    cliFlags: CLI_OPTIONS.flatMap((o) => [o.short, o.long]).filter(Boolean).sort(),
    tools: extractMatchesInDir(toolsDir, TOOL_CALL_RE),
    resources: extractMatchesInDir(resourcesDir, RESOURCE_URI_RE),
  };
}

export function extractOpenApiOperations(spec) {
  const ops = new Set();
  for (const [route, item] of Object.entries(spec.paths || {})) {
    for (const method of HTTP_METHODS) {
      if (item && typeof item === 'object' && Object.hasOwn(item, method)) {
        ops.add(`${method.toUpperCase()} ${route}`);
      }
    }
  }
  return ops;
}

export function diffSurfaces(baseline, current) {
  const missing = [];
  for (const key of ['exports', 'bin', 'cliFlags', 'tools', 'resources']) {
    const curSet = new Set(current[key] || []);
    for (const item of baseline[key] || []) {
      if (!curSet.has(item)) {
        missing.push(`mcp.${key} removed "${item}"`);
      }
    }
  }
  return missing;
}

export function checkJsDocExports(sourceText, label) {
  const warnings = [];
  const lines = sourceText.split('\n');
  let prevNonEmpty = '';
  for (const line of lines) {
    const trimmed = line.trim();
    const match = EXPORT_FN_LINE_RE.exec(trimmed);
    if (match && !prevNonEmpty.endsWith('*/')) {
      warnings.push(`${label}: missing_docs on exported function "${match[1]}"`);
    }
    if (trimmed) prevNonEmpty = trimmed;
  }
  return warnings;
}

function readPreviousOpenApi(repoRoot) {
  try {
    const tags = execFileSync('git', ['tag', '-l', 'v0.0.*', '--sort=-version:refname'], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim().split('\n').filter(Boolean);
    if (tags.length === 0) return null;
    const raw = execFileSync('git', ['show', `${tags[0]}:cdn/en/api-reference/openapi.json`], {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 4 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function runSemverCheck(repoRoot = ROOT) {
  const errors = [];
  const currentMcp = collectMcpSurface(repoRoot);
  const surfaceFile = join(repoRoot, 'mcp', 'api-surface.json');
  if (!existsSync(surfaceFile)) {
    errors.push('mcp/api-surface.json is missing');
  } else {
    const baselineMcp = JSON.parse(readFileSync(surfaceFile, 'utf8'));
    errors.push(...diffSurfaces(baselineMcp, currentMcp));
  }

  for (const rel of ['mcp/server.js', 'mcp/lib/api-client.js', 'mcp/lib/cli.js']) {
    const text = readFileSync(join(repoRoot, rel), 'utf8');
    errors.push(...checkJsDocExports(text, rel));
  }

  const curSpec = JSON.parse(readFileSync(join(repoRoot, 'cdn/en/api-reference/openapi.json'), 'utf8'));
  const prevSpec = readPreviousOpenApi(repoRoot);
  if (prevSpec && prevSpec.info?.version === curSpec.info?.version) {
    const curOps = extractOpenApiOperations(curSpec);
    for (const op of extractOpenApiOperations(prevSpec)) {
      if (!curOps.has(op)) errors.push(`openapi removed operation "${op}" without version bump`);
    }
  }
  return { errors, tools: currentMcp.tools.length, resources: currentMcp.resources.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--write')) {
    writeFileSync(SURFACE_PATH, `${JSON.stringify(collectMcpSurface(ROOT), null, 2)}\n`);
    process.stdout.write('wrote mcp/api-surface.json\n');
  } else {
    const res = runSemverCheck(ROOT);
    if (res.errors.length > 0) {
      for (const e of res.errors) process.stderr.write(`${e}\n`);
      process.exit(1);
    }
    process.stdout.write(`semver-check: 0 breaking API changes (${res.tools} MCP tools, ${res.resources} resources, JSDoc clean)\n`);
  }
}
