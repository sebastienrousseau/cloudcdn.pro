#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Resolves the repository release iteration for the bot workflows.
// The current version is the highest of the latest v0.0.* tag and the
// newest merged feat/v0.0.* release branch, so an untagged merged
// release is never targeted again. --open prints the open release
// branch (empty when none): a bot must not open a second release PR.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const TAG = /^v0\.0\.([1-9]\d*)$/;
const BRANCH = /^feat\/v0\.0\.([1-9]\d*)$/;

export function nextVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) throw new Error(`invalid version: ${version}`);

  const parts = match.slice(1).map(Number);
  parts[2] += 1;
  if (parts[2] === 1000) {
    parts[1] += 1;
    parts[2] = 0;
  }
  return parts.join('.');
}

function highestPatch(names, pattern) {
  const patches = names
    .map((name) => pattern.exec(name.trim()))
    .filter(Boolean)
    .map((match) => Number(match[1]));
  return patches.length ? Math.max(...patches) : 0;
}

export function latestReleasedVersion(tagLines, fallbackVersion) {
  const patch = highestPatch(tagLines, TAG);
  return patch ? `0.0.${patch}` : fallbackVersion;
}

export function openReleaseBranch(openBranches) {
  return openBranches.map((name) => name.trim()).find((name) => BRANCH.test(name)) || null;
}

export function releaseState({ tags, mergedBranches, openBranches, fallback }) {
  const patch = Math.max(highestPatch(tags, TAG), highestPatch(mergedBranches, BRANCH));
  const current = patch ? `0.0.${patch}` : fallback;
  return { current, next: nextVersion(current), open: openReleaseBranch(openBranches) };
}

function prBranches(state) {
  const args = ['pr', 'list', '--base', 'main', '--state', state, '--limit', '1000',
    '--json', 'headRefName', '--jq', '.[].headRefName'];
  if (process.env.GITHUB_REPOSITORY) args.push('--repo', process.env.GITHUB_REPOSITORY);
  return execFileSync('gh', args, { encoding: 'utf8' }).split('\n').filter(Boolean);
}

/* v8 ignore start -- CLI wrapper: needs git tags and the GitHub API */
if (process.argv[1]?.endsWith('next-version.mjs')) {
  const state = releaseState({
    tags: execFileSync('git', ['tag', '-l', 'v0.0.*'], { encoding: 'utf8' }).split('\n'),
    mergedBranches: prBranches('merged'),
    openBranches: prBranches('open'),
    fallback: JSON.parse(readFileSync('package.json', 'utf8')).version,
  });
  if (process.argv.includes('--current')) console.log(state.current);
  else if (process.argv.includes('--open')) console.log(state.open || '');
  else console.log(state.next);
}
/* v8 ignore stop */
