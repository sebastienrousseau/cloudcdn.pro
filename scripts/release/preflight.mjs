// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DEFAULT_SIGNER = 'sebastienrousseau@users.noreply.github.com';
const REQUIRED_SECTIONS = [
  '## Highlights ⭐️',
  "## What's Changed",
  '## Checksums',
  '**Full Changelog**:',
];

function fail(message) {
  console.error(`release preflight: ${message}`);
  process.exit(1);
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

/**
 * Verify an OpenSSH detached `.sig` signature against an allowed-signers file.
 *
 * @param {string} artifactPath
 * @param {string} signaturePath
 * @param {string} [allowedSignersPath]
 * @param {string} [principal]
 * @returns {boolean}
 */
export function verifyArtifactSignature(
  artifactPath,
  signaturePath,
  allowedSignersPath = 'KEYS.asc',
  principal = DEFAULT_SIGNER,
) {
  if (!existsSync(signaturePath) || !existsSync(allowedSignersPath)) {
    return false;
  }
  const payload = readFileSync(artifactPath);
  try {
    execFileSync(
      'ssh-keygen',
      ['-Y', 'verify', '-f', allowedSignersPath, '-I', principal, '-n', 'file', '-s', signaturePath],
      { input: payload, stdio: 'pipe' },
    );
    return true;
  } catch {
    return false;
  }
}

function verifyVersionsAndTag(tag, expectedCommit) {
  if (!/^v0\.0\.[1-9]\d*$/.test(tag)) fail(`invalid CloudCDN tag: ${tag}`);
  const version = tag.slice(1);
  const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
  const packageLock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  if (packageJson.version !== version) fail(`package.json is ${packageJson.version}, expected ${version}`);
  if (packageLock.packages[''].version !== version) fail(`package-lock.json is not ${version}`);
  if (git('cat-file', '-t', tag) !== 'tag') fail(`${tag} is not an annotated tag`);
  try {
    execFileSync('git', ['verify-tag', tag], { stdio: 'pipe' });
  } catch {
    fail(`${tag} does not have a valid cryptographic signature`);
  }
  const subject = git('tag', '-l', tag, '--format=%(contents:subject)');
  if (subject !== `cloudcdn.pro ${tag}`) fail(`tag message is ${JSON.stringify(subject)}`);
  const target = git('rev-list', '-n', '1', tag);
  if (target !== expectedCommit) fail(`${tag} targets ${target}, expected ${expectedCommit}`);
  return target;
}

function verifyNotesAndArtifacts(notesPath, artifacts) {
  const notes = readFileSync(notesPath, 'utf8');
  for (const marker of REQUIRED_SECTIONS) {
    if (!notes.includes(marker)) fail(`${notesPath} is missing ${marker}`);
  }
  const payloadArtifacts = artifacts.filter((item) => !item.endsWith('.sig'));
  if (payloadArtifacts.length === 0) fail('at least one payload artifact is required');
  for (const artifact of payloadArtifacts) {
    const digest = createHash('sha256').update(readFileSync(artifact)).digest('hex');
    const checksum = `${digest}  ${basename(artifact)}`;
    if (!notes.includes(checksum)) fail(`${notesPath} is missing checksum: ${checksum}`);
    const sigPath = `${artifact}.sig`;
    if (!verifyArtifactSignature(artifact, sigPath)) {
      fail(`detached OpenSSH signature verification failed for ${sigPath}`);
    }
  }
}

function runCli() {
  const [tag, expectedCommit, notesPath, ...artifacts] = process.argv.slice(2);
  if (!tag || !expectedCommit || !notesPath || artifacts.length === 0) {
    console.error('usage: npm run release:preflight -- <tag> <commit> <notes> <artifact...>');
    process.exit(2);
  }
  const target = verifyVersionsAndTag(tag, expectedCommit);
  verifyNotesAndArtifacts(notesPath, artifacts);
  console.log(`release preflight passed for ${tag} at ${target}`);
}

const isMain =
  process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
if (isMain) {
  runCli();
}
