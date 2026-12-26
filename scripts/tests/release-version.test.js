// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, expect, it } from 'vitest';

import {
  latestReleasedVersion,
  nextVersion,
  openReleaseBranch,
  releaseState,
} from '../release/next-version.mjs';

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

describe('releaseState', () => {
  // Reproduces the stale reopen: v0.0.21-v0.0.24 were merged but never
  // tagged, so a tags-only lookup answered 0.0.21 and the bots reopened
  // "prepare v0.0.21" after it had shipped.
  it('counts the version merged to main when tags lag behind', () => {
    const state = releaseState({
      tags: ['v0.0.19', 'v0.0.20', 'v0.1.0'],
      packageVersion: '0.0.24',
      openBranches: [],
    });
    expect(state).toEqual({ current: '0.0.24', next: '0.0.25', open: null });
  });

  // Reproduces PR #309: bot branches up to feat/v0.0.52 were merged between
  // releases without shipping those versions, so counting merged branch
  // names answered 0.0.53 while main carried 0.0.43.
  it('ignores the numbers of merged branches that never shipped', () => {
    const state = releaseState({
      tags: ['v0.0.40', 'v0.0.41'],
      packageVersion: '0.0.43',
      mergedBranches: ['feat/v0.0.43', 'feat/v0.0.52', 'feat/v0.0.51'],
      openBranches: [],
    });
    expect(state).toEqual({ current: '0.0.43', next: '0.0.44', open: null });
  });

  it('prefers a newer tag over an older package version', () => {
    const state = releaseState({ tags: ['v0.0.30'], packageVersion: '0.0.29', openBranches: [] });
    expect(state.next).toBe('0.0.31');
  });

  it('reports an open release PR so bots do not open a second one', () => {
    const state = releaseState({
      tags: ['v0.0.20'],
      packageVersion: '0.0.24',
      openBranches: ['dependabot/npm/x', 'feat/v0.0.25'],
    });
    expect(state.open).toBe('feat/v0.0.25');
  });

  it('uses the package version when no release is tagged', () => {
    expect(releaseState({ tags: [], packageVersion: '0.0.7', openBranches: [] }))
      .toEqual({ current: '0.0.7', next: '0.0.8', open: null });
    expect(releaseState({ tags: [], packageVersion: '0.1.0', openBranches: [] }).next).toBe('0.1.1');
  });
});

describe('openReleaseBranch', () => {
  it('returns null without an open feat/v0.0.* branch', () => {
    expect(openReleaseBranch(['feat/v0.1.1', 'fix/x'])).toBeNull();
  });
});
