// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { createRequire } from 'node:module';
import { describe, it, expect } from 'vitest';
import { renderCompletion, renderHelp, renderManpage, runCli } from '../lib/cli.js';

const { version } = createRequire(import.meta.url)('../package.json');

function makeIo() {
  let out = '';
  let err = '';
  return {
    stdout: { write: (chunk) => { out += chunk; } },
    stderr: { write: (chunk) => { err += chunk; } },
    get out() { return out; },
    get err() { return err; },
  };
}

describe('cli helpers', () => {
  it('leaves empty argv unhandled so stdio server boots', () => {
    const io = makeIo();
    expect(runCli([], io)).toEqual({ handled: false, exitCode: 0 });
    expect(io.out).toBe('');
    expect(io.err).toBe('');
  });

  it.each(['-h', '--help'])('prints usage help for %s', (flag) => {
    const io = makeIo();
    expect(runCli([flag], io)).toEqual({ handled: true, exitCode: 0 });
    expect(io.out).toBe(renderHelp());
    expect(io.out).toContain(`cloudcdn-mcp ${version}`);
    expect(io.out).toContain('--manpage');
    expect(io.out).toContain('--completions <shell>');
  });

  it.each(['-V', '--version'])('prints package version for %s', (flag) => {
    const io = makeIo();
    expect(runCli([flag], io)).toEqual({ handled: true, exitCode: 0 });
    expect(io.out).toBe(`${version}\n`);
  });

  it('emits roff man(1) manual page for --manpage', () => {
    const io = makeIo();
    expect(runCli(['--manpage'], io)).toEqual({ handled: true, exitCode: 0 });
    expect(io.out).toBe(renderManpage());
    expect(io.out).toContain('.TH CLOUDCDN-MCP 1');
    expect(io.out).toContain('.SH OPTIONS');
    expect(io.out).toContain('CLOUDCDN_ACCOUNT_KEY');
  });

  it('documents the storage, purge, write-mode and secrets variables', () => {
    const io = makeIo();
    runCli(['--manpage'], io);
    for (const name of ['CLOUDCDN_STORAGE_KEY', 'CLOUDCDN_PURGE_KEY', 'CLOUDCDN_MCP_ALLOW_WRITES', 'CLOUDCDN_MCP_SECRETS_DIR']) {
      expect(io.out).toContain(name);
    }
  });

  it.each(['bash', 'zsh', 'fish'])('renders %s completions via two-arg and = syntax', (shell) => {
    const twoArg = makeIo();
    expect(runCli(['--completions', shell], twoArg)).toEqual({ handled: true, exitCode: 0 });
    expect(twoArg.out).toContain('cloudcdn-mcp');
    expect(twoArg.out).toContain('manpage');
    expect(twoArg.out).toBe(renderCompletion(shell));

    const eqArg = makeIo();
    expect(runCli([`--completions=${shell}`], eqArg)).toEqual({ handled: true, exitCode: 0 });
    expect(eqArg.out).toBe(twoArg.out);
  });

  it('rejects missing or unsupported shells in --completions', () => {
    expect(renderCompletion('tcsh')).toBeNull();

    const missing = makeIo();
    expect(runCli(['--completions'], missing)).toEqual({ handled: true, exitCode: 1 });
    expect(missing.err).toContain('unsupported shell "<missing>"');

    const bad = makeIo();
    expect(runCli(['--completions=tcsh'], bad)).toEqual({ handled: true, exitCode: 1 });
    expect(bad.err).toContain('unsupported shell "tcsh"');
  });

  it('rejects unknown CLI flags with exit code 1', () => {
    const io = makeIo();
    expect(runCli(['--bogus'], io)).toEqual({ handled: true, exitCode: 1 });
    expect(io.err).toContain('unknown option "--bogus"');
  });
});
