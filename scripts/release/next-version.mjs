#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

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

export function latestReleasedVersion(tagLines, fallbackVersion) {
  const versions = tagLines
    .map((line) => line.trim())
    .filter((tag) => /^v0\.0\.[1-9]\d*$/.test(tag))
    .map((tag) => tag.slice(1))
    .sort((a, b) => Number(b.split('.')[2]) - Number(a.split('.')[2]));
  return versions[0] || fallbackVersion;
}

if (process.argv[1]?.endsWith('next-version.mjs')) {
  const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
  const rawTags = execFileSync('git', ['tag', '-l', 'v0.0.*'], { encoding: 'utf8' }).split('\n');
  const current = latestReleasedVersion(rawTags, packageJson.version);
  console.log(process.argv.includes('--current') ? current : nextVersion(current));
}
