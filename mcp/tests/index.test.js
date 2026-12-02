// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const connectFn = vi.fn().mockResolvedValue(undefined);
const originalArgv = process.argv.slice();
const originalExitCode = process.exitCode;

vi.mock('../server.js', () => ({
  createServer: () => ({ connect: connectFn }),
}));

vi.mock('@modelcontextprotocol/sdk/server/stdio.js', () => ({
  StdioServerTransport: class StdioServerTransport {
    constructor() {
      this.kind = 'stdio';
    }
  },
}));

beforeEach(() => {
  connectFn.mockClear();
  process.argv = originalArgv.slice(0, 2);
  process.exitCode = undefined;
  vi.resetModules();
});

afterEach(() => {
  process.argv = originalArgv.slice();
  process.exitCode = originalExitCode;
});

describe('index entry point', () => {
  it('builds the server and wires it to a stdio transport when no flags are passed', async () => {
    await import('../index.js');
    expect(connectFn).toHaveBeenCalledTimes(1);
    const transport = connectFn.mock.calls[0][0];
    expect(transport.kind).toBe('stdio');
  });

  it('handles CLI flags and sets process.exitCode without starting stdio transport', async () => {
    const writeSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    process.argv = [originalArgv[0], originalArgv[1], '--version'];
    await import('../index.js');
    expect(connectFn).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(0);
    expect(writeSpy).toHaveBeenCalledTimes(1);
    writeSpy.mockRestore();
  });
});
