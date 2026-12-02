// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import esmSpawn, { spawn as namedSpawn, sync as namedSync } from '../../vendor/cross-spawn/index.js';

const require = createRequire(import.meta.url);
const cjsSpawn = require('../../vendor/cross-spawn/index.cjs');

describe('vendor/cross-spawn', () => {
  it('exposes identical CJS and ESM entry points', () => {
    expect(esmSpawn).toBe(cjsSpawn);
    expect(namedSpawn).toBe(cjsSpawn.spawn);
    expect(namedSync).toBe(cjsSpawn.sync);
  });

  it('executes synchronous commands with and without an args array', () => {
    const withArgs = cjsSpawn.sync(process.execPath, ['-e', 'process.stdout.write("ok")'], {
      encoding: 'utf8',
    });
    expect(withArgs.status).toBe(0);
    expect(withArgs.stdout).toBe('ok');

    const withoutArgs = cjsSpawn.sync(process.execPath, { encoding: 'utf8', input: '' });
    expect(withoutArgs.status).toBe(0);
  });

  it('executes asynchronous commands and captures stdout', async () => {
    const output = await new Promise((resolve, reject) => {
      const child = esmSpawn(process.execPath, ['-e', 'process.stdout.write("async-ok")']);
      let buf = '';
      child.stdout.on('data', (chunk) => {
        buf += chunk.toString('utf8');
      });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0) resolve(buf);
        else reject(new Error(`exit ${code}`));
      });
    });
    expect(output).toBe('async-ok');
  });

  it('rejects empty commands and unguarded batch files (GHSA-ghv9-86vm-4v8m)', () => {
    expect(() => cjsSpawn.sync('')).toThrow(TypeError);
    expect(() => cjsSpawn.sync(null)).toThrow(TypeError);
    expect(() => cjsSpawn.sync('evil.bat', ['arg'])).toThrow(/Refusing to spawn batch file/);
    expect(() => cjsSpawn('deploy.CMD', ['arg'])).toThrow(/Refusing to spawn batch file/);
    try {
      cjsSpawn.sync('script.cmd');
    } catch (err) {
      expect(err.code).toBe('EINVAL');
    }
  });
});
