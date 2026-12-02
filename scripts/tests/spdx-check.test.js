// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { auditSpdx, hasSpdxHeaders, shouldCheckFile } from '../spdx-check.mjs';

describe('spdx-check', () => {
  it('selects source files and excludes generated, vendored, and asset paths', () => {
    expect(shouldCheckFile('functions/api/health.js')).toBe(true);
    expect(shouldCheckFile('cdn/en/dashboard/_login.js')).toBe(true);
    expect(shouldCheckFile('docs/ASSURANCE-CASE.md')).toBe(true);
    expect(shouldCheckFile('Makefile')).toBe(true);
    expect(shouldCheckFile('cdn/en/index.html')).toBe(false);
    expect(shouldCheckFile('cdn/en/api-reference/clients/javascript.js')).toBe(false);
    expect(shouldCheckFile('LICENSE-MIT')).toBe(false);
    expect(shouldCheckFile('cloudcdn-paths.d.ts')).toBe(false);
  });

  it('requires both SPDX-FileCopyrightText and SPDX-License-Identifier within 6 lines', () => {
    expect(
      hasSpdxHeaders(
        '#!/usr/bin/env node\n// SPDX-FileCopyrightText: 2026 Sebastien Rousseau\n// SPDX-License-Identifier: Apache-2.0 OR MIT\n'
      )
    ).toBe(true);
    expect(hasSpdxHeaders('// SPDX-License-Identifier: Apache-2.0 OR MIT\n')).toBe(false);
  });

  it('flags files missing SPDX headers in a temporary workspace and passes the repository', () => {
    const dir = mkdtempSync(join(tmpdir(), 'spdx-check-'));
    try {
      mkdirSync(join(dir, 'functions'), { recursive: true });
      mkdirSync(join(dir, 'vendor'), { recursive: true });
      writeFileSync(join(dir, 'functions/bad.js'), 'export const x = 1;\n');
      writeFileSync(join(dir, 'vendor/ignored.js'), 'export const y = 2;\n');
      const failed = auditSpdx(dir);
      expect(failed.missing).toEqual(['functions/bad.js']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }

    const repoAudit = auditSpdx();
    expect(repoAudit.checked).toBeGreaterThan(350);
    expect(repoAudit.missing).toEqual([]);
  });
});
