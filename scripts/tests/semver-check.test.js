// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect } from 'vitest';
import {
  checkJsDocExports,
  collectMcpSurface,
  diffSurfaces,
  extractOpenApiOperations,
  runSemverCheck,
} from '../semver-check.mjs';

describe('semver-check', () => {
  it('verifies current MCP surface, JSDoc exports, and OpenAPI compatibility', () => {
    const result = runSemverCheck();
    expect(result.errors).toEqual([]);
    expect(result.tools).toBe(42);
    expect(result.resources).toBe(6);
  });

  it('flags removed MCP exports, flags, tools, or resources', () => {
    const cur = collectMcpSurface();
    const baseline = { ...cur, tools: [...cur.tools, 'removed_tool'] };
    expect(diffSurfaces(baseline, cur)).toEqual(['mcp.tools removed "removed_tool"']);
  });

  it('flags undocumented exported functions under missing_docs', () => {
    const bad = 'export function undocumented() {}\n/** ok */\nexport async function documented() {}\n';
    expect(checkJsDocExports(bad, 'sample.js')).toEqual([
      'sample.js: missing_docs on exported function "undocumented"',
    ]);
  });

  it('extracts HTTP method + route pairs from OpenAPI paths', () => {
    const ops = extractOpenApiOperations({
      paths: { '/api/health': { get: {}, head: {} } },
    });
    expect([...ops]).toEqual(['GET /api/health', 'HEAD /api/health']);
  });
});
