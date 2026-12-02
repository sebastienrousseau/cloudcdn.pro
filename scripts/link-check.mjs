#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Repository Markdown link and heading-anchor verifier (`lint:links`).
 *
 * Scans root, `docs/`, `mcp/`, and `pkg/` Markdown documents, strips fenced
 * code blocks line-by-line, resolves relative file links within the repository
 * root, checks filename case-sensitivity, and verifies `#heading-anchor`
 * fragments against GitHub-Flavored Markdown slug rules.
 */

import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const INLINE_CODE_RE = /`[^`\n]*`/g;
const LINK_RE = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const HEADING_RE = /^#{1,6}\s+(.+?)\s*$/gm;
const HTML_ID_RE = /\bid=["']([^"']+)["']/g;
const EXTERNAL_SCHEMES = ['http:', 'https:', 'mailto:', 'tel:', 'data:'];

function stripFencedBlocks(markdown) {
  const out = [];
  let fence = null;
  for (const line of markdown.split('\n')) {
    const trimmed = line.trimStart();
    const marker = trimmed.startsWith('```') ? '```' : (trimmed.startsWith('~~~') ? '~~~' : null);
    if (!fence && marker) {
      fence = marker;
    } else if (fence && marker === fence) {
      fence = null;
    } else if (!fence) {
      out.push(line);
    }
  }
  return out.join('\n');
}

function stripAngleTags(input) {
  let out = '';
  let depth = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '<') {
      depth++;
    } else if (ch === '>' && depth > 0) {
      depth--;
    } else if (depth === 0) {
      out += ch;
    }
  }
  return out;
}

export function githubSlug(headingText) {
  return stripAngleTags(headingText.replace(/`([^`]*)`/g, '$1'))
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-');
}

export function extractAnchors(markdown) {
  const clean = stripFencedBlocks(markdown);
  const counts = new Map();
  const anchors = new Set();
  for (const match of clean.matchAll(HEADING_RE)) {
    const base = githubSlug(match[1]);
    if (!base) continue;
    const seen = counts.get(base) || 0;
    counts.set(base, seen + 1);
    anchors.add(seen === 0 ? base : `${base}-${seen}`);
  }
  for (const match of clean.matchAll(HTML_ID_RE)) {
    anchors.add(match[1]);
  }
  return anchors;
}

function collectMarkdownFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      collectMarkdownFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push(full);
    }
  }
  return out;
}

function discoverDocs(repoRoot) {
  const files = readdirSync(repoRoot)
    .filter((name) => name.endsWith('.md'))
    .map((name) => join(repoRoot, name));
  for (const sub of ['docs', 'pkg']) {
    const dir = join(repoRoot, sub);
    if (existsSync(dir)) collectMarkdownFiles(dir, files);
  }
  const mcpReadme = join(repoRoot, 'mcp', 'README.md');
  if (existsSync(mcpReadme)) files.push(mcpReadme);
  return files.sort();
}

function isExternalLink(rawTarget) {
  return EXTERNAL_SCHEMES.some((scheme) => rawTarget.startsWith(scheme));
}

function resolveTargetFile(repoRoot, sourceFile, relPath, rawTarget) {
  const targetPath = relPath
    ? (relPath.startsWith('/') ? resolve(repoRoot, `.${relPath}`) : resolve(dirname(sourceFile), relPath))
    : sourceFile;
  if (targetPath !== repoRoot && !targetPath.startsWith(`${repoRoot}${sep}`)) {
    return { error: `${sourceFile}: link escapes repository root "${rawTarget}"`, targetPath: null };
  }
  if (!existsSync(targetPath)) {
    return { error: `${sourceFile}: broken target "${rawTarget}"`, targetPath: null };
  }
  const expectedCanonical = `${realpathSync.native(repoRoot)}${targetPath.slice(repoRoot.length)}`;
  if (realpathSync.native(targetPath) !== expectedCanonical) {
    return { error: `${sourceFile}: case mismatch for "${rawTarget}"`, targetPath: null };
  }
  return { error: null, targetPath };
}

function checkTarget(repoRoot, sourceFile, rawTarget, anchorCache) {
  if (!rawTarget || isExternalLink(rawTarget)) return null;
  const [relPath, fragment] = rawTarget.split('#', 2);
  const { error, targetPath } = resolveTargetFile(repoRoot, sourceFile, relPath, rawTarget);
  if (error || !fragment || statSync(targetPath).isDirectory() || !targetPath.endsWith('.md')) {
    return error;
  }
  let anchors = anchorCache.get(targetPath);
  if (!anchors) {
    anchors = extractAnchors(readFileSync(targetPath, 'utf8'));
    anchorCache.set(targetPath, anchors);
  }
  return anchors.has(fragment) ? null : `${sourceFile}: missing anchor "#${fragment}" in "${rawTarget}"`;
}

export function checkMarkdownLinks(repoRoot = ROOT) {
  const files = discoverDocs(repoRoot);
  const anchorCache = new Map();
  const errors = [];

  for (const file of files) {
    const raw = readFileSync(file, 'utf8');
    const stripped = stripFencedBlocks(raw).replace(INLINE_CODE_RE, '');
    for (const match of stripped.matchAll(LINK_RE)) {
      const problem = checkTarget(repoRoot, file, match[1].trim(), anchorCache);
      if (problem) errors.push(problem);
    }
  }
  return { filesChecked: files.length, errors };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { filesChecked, errors } = checkMarkdownLinks(ROOT);
  if (errors.length > 0) {
    for (const err of errors) process.stderr.write(`${err}\n`);
    process.exit(1);
  }
  process.stdout.write(`link-check: ${filesChecked} Markdown files verified with 0 broken links\n`);
}
