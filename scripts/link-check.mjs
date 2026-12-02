#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Repository Markdown link and heading-anchor verifier (`lint:links`).
 *
 * Scans root, `docs/`, `mcp/`, and `pkg/` Markdown documents, strips fenced
 * code blocks, resolves relative file links, and verifies `#heading-anchor`
 * fragments against GitHub-Flavored Markdown slug rules.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FENCE_RE = /^[ \t]*(```|~~~)[\s\S]*?^[ \t]*\1[ \t]*$/gm;
const INLINE_CODE_RE = /`[^`\n]*`/g;
const LINK_RE = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
const HEADING_RE = /^#{1,6}\s+(.+?)\s*$/gm;
const HTML_ID_RE = /\bid=["']([^"']+)["']/g;
const EXTERNAL_SCHEMES = ['http:', 'https:', 'mailto:', 'tel:', 'data:'];

export function githubSlug(headingText) {
  return headingText
    .replace(/`([^`]*)`/g, '$1')
    .replace(/<[^>]+>/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-');
}

export function extractAnchors(markdown) {
  const clean = markdown.replace(FENCE_RE, '');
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

function checkTarget(sourceFile, rawTarget, anchorCache) {
  if (!rawTarget || isExternalLink(rawTarget)) return null;
  const [relPath, fragment] = rawTarget.split('#', 2);
  const targetPath = relPath ? resolve(dirname(sourceFile), relPath) : sourceFile;
  if (!existsSync(targetPath)) {
    return `${sourceFile}: broken target "${rawTarget}"`;
  }
  if (!fragment || statSync(targetPath).isDirectory()) return null;
  if (!targetPath.endsWith('.md')) return null;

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
    // Skip files or blocks explicitly suppressing MD051 only for custom TOCs?
    // Better: verify all real targets cleanly.
    const stripped = raw.replace(FENCE_RE, '').replace(INLINE_CODE_RE, '');
    for (const match of stripped.matchAll(LINK_RE)) {
      const problem = checkTarget(file, match[1].trim(), anchorCache);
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
