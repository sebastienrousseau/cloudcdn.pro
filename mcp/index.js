#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * CloudCDN MCP Server — entry point.
 *
 * Boots the server and attaches it to a stdio transport. This is the code
 * path that `npx @sebastienrousseau/cloudcdn-mcp` (or the `cloudcdn-mcp` binary)
 * executes when an MCP host (Claude Desktop, Cursor, Windsurf, etc.)
 * launches it, and also serves `--help`, `--version`, and
 * `--completions <bash|zsh|fish>`.
 *
 * For programmatic embedding — custom transport, hosted MCP gateway,
 * integration tests — import `createServer` from `@sebastienrousseau/cloudcdn-mcp/server`
 * directly and skip this file.
 *
 * @module @sebastienrousseau/cloudcdn-mcp
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { runCli } from './lib/cli.js';
import { createServer } from './server.js';

const cliResult = runCli(process.argv.slice(2), {
  stdout: process.stdout,
  stderr: process.stderr,
});

if (cliResult.handled) {
  process.exitCode = cliResult.exitCode;
} else {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
