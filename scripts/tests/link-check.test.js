// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { checkMarkdownLinks, extractAnchors, githubSlug } from '../link-check.mjs';

describe('link-check', () => {
  it('passes across all repository Markdown files', () => {
    const result = checkMarkdownLinks();
    expect(result.filesChecked).toBeGreaterThanOrEqual(35);
    expect(result.errors).toEqual([]);
  });

  it('computes GitHub heading slugs and duplicate suffixes', () => {
    expect(githubSlug('Tools (50)')).toBe('tools-50');
    const anchors = extractAnchors('# Intro\n## Item\n## Item\n<a id="custom"></a>\n');
    expect(anchors.has('intro')).toBe(true);
    expect(anchors.has('item')).toBe(true);
    expect(anchors.has('item-1')).toBe(true);
    expect(anchors.has('custom')).toBe(true);
  });

  it('detects missing target files and missing heading anchors', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cloudcdn-links-'));
    try {
      writeFileSync(join(dir, 'README.md'), '# Title\n\nSee [bad](nope.md) and [bad anchor](#missing).\n');
      const result = checkMarkdownLinks(dir);
      expect(result.errors).toHaveLength(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
