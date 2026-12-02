// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyArtifactSignature } from '../release/preflight.mjs';

describe('release preflight detached OpenSSH signatures', () => {
  it('verifies authentic .sig files and rejects tampered payloads or missing files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cloudcdn-sig-'));
    try {
      const keyPath = join(dir, 'id_ed25519');
      execFileSync('ssh-keygen', ['-q', '-t', 'ed25519', '-N', '', '-f', keyPath], { stdio: 'pipe' });
      const pubKey = readFileSync(`${keyPath}.pub`, 'utf8').trim();
      const signersPath = join(dir, 'KEYS.asc');
      const principal = 'sebastienrousseau@users.noreply.github.com';
      writeFileSync(signersPath, `${principal} ${pubKey}\n`);

      const artifactPath = join(dir, 'manifest.json');
      writeFileSync(artifactPath, '{"ok":true}\n');
      execFileSync('ssh-keygen', ['-Y', 'sign', '-f', keyPath, '-n', 'file', artifactPath], {
        stdio: 'pipe',
      });

      const sigPath = `${artifactPath}.sig`;
      expect(verifyArtifactSignature(artifactPath, sigPath, signersPath, principal)).toBe(true);

      writeFileSync(artifactPath, '{"ok":false}\n');
      expect(verifyArtifactSignature(artifactPath, sigPath, signersPath, principal)).toBe(false);
      expect(verifyArtifactSignature(artifactPath, join(dir, 'missing.sig'), signersPath, principal)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
