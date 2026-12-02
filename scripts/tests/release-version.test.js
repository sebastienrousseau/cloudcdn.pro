// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, expect, it } from 'vitest';

import { latestReleasedVersion, nextVersion } from '../release/next-version.mjs';

describe('nextVersion', () => {
  it('increments repository iterations by 0.0.1', () => {
    expect(nextVersion('0.0.1')).toBe('0.0.2');
    expect(nextVersion('0.0.10')).toBe('0.0.11');
    expect(nextVersion('0.0.999')).toBe('0.1.0');
  });

  it('rejects incomplete or decorated versions', () => {
    expect(() => nextVersion('0.0')).toThrow('invalid version');
    expect(() => nextVersion('v0.0.1')).toThrow('invalid version');
  });

  it('picks the highest v0.0.* release tag and ignores legacy v0.1.0 MCP tags', () => {
    expect(latestReleasedVersion(['v0.0.2', 'v0.0.10', 'v0.0.9', 'v0.1.0', 'mcp/v0.1.1'], '0.0.1')).toBe('0.0.10');
    expect(latestReleasedVersion([], '0.0.10')).toBe('0.0.10');
  });
});
