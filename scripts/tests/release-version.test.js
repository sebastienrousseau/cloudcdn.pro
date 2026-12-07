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
  it('counts merged release branches when tags lag behind', () => {
    const state = releaseState({
      tags: ['v0.0.19', 'v0.0.20', 'v0.1.0'],
      mergedBranches: ['feat/v0.0.21', 'feat/v0.0.24', 'feat/v0.0.22', 'feat/v0.0.23'],
      openBranches: [],
      fallback: '0.0.1',
    });
    expect(state).toEqual({ current: '0.0.24', next: '0.0.25', open: null });
  });

  it('ignores legacy and non-release branches', () => {
    const state = releaseState({
      tags: ['v0.0.20'],
      mergedBranches: ['feat/v0.1.1', 'feat/v2-followups', 'dependabot/npm/x', 'feat/v0.0.9'],
      openBranches: [],
      fallback: '0.0.1',
    });
    expect(state.current).toBe('0.0.20');
    expect(state.next).toBe('0.0.21');
  });

  it('prefers a newer tag over older merged branches', () => {
    const state = releaseState({
      tags: ['v0.0.30'],
      mergedBranches: ['feat/v0.0.29'],
      openBranches: [],
      fallback: '0.0.1',
    });
    expect(state.next).toBe('0.0.31');
  });

  it('reports an open release PR so bots do not open a second one', () => {
    const state = releaseState({
      tags: ['v0.0.20'],
      mergedBranches: ['feat/v0.0.24'],
      openBranches: ['dependabot/npm/x', 'feat/v0.0.25'],
      fallback: '0.0.1',
    });
    expect(state.open).toBe('feat/v0.0.25');
  });

  it('falls back to package.json when nothing is known', () => {
    expect(releaseState({ tags: [], mergedBranches: [], openBranches: [], fallback: '0.0.7' }))
      .toEqual({ current: '0.0.7', next: '0.0.8', open: null });
  });
});

describe('openReleaseBranch', () => {
  it('returns null without an open feat/v0.0.* branch', () => {
    expect(openReleaseBranch(['feat/v0.1.1', 'fix/x'])).toBeNull();
  });
});
