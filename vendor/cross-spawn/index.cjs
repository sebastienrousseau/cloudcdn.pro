// SPDX-License-Identifier: Apache-2.0 OR MIT
'use strict';

// Minimal in-house replacement for `cross-spawn@^7.0.0`.
//
// Upstream 7.0.x is flagged by GHSA-ghv9-86vm-4v8m (CWE-78 command injection
// on Windows batch files) and its 7.1.x patch falls inside the local 7-day
// npm min-release-age window. Only eslint and @modelcontextprotocol/sdk
// reach it here, solely for `spawn(cmd, args, opts)` and `spawn.sync(...)`.
// Delegating directly to `node:child_process` and rejecting `.bat`/`.cmd`
// targets without explicit `shell: true` eliminates batch interpolation and
// drops five transitive dependencies from the lockfile.

const cp = require('node:child_process');

const BATCH_EXT_RE = /\.(?:bat|cmd)$/i;

function normalize(command, args, options) {
  if (typeof command !== 'string' || command.length === 0) {
    throw new TypeError('command must be a non-empty string');
  }
  const hasArgs = Array.isArray(args);
  const normArgs = hasArgs ? args.map(String) : [];
  const normOpts = (hasArgs ? options : args) || {};
  if (BATCH_EXT_RE.test(command.trim()) && !normOpts.shell) {
    const err = new Error(`Refusing to spawn batch file without shell option: ${command}`);
    err.code = 'EINVAL';
    throw err;
  }
  return { command, args: normArgs, options: normOpts };
}

function spawn(command, args, options) {
  const parsed = normalize(command, args, options);
  return cp.spawn(parsed.command, parsed.args, parsed.options);
}

function spawnSync(command, args, options) {
  const parsed = normalize(command, args, options);
  return cp.spawnSync(parsed.command, parsed.args, parsed.options);
}

spawn.spawn = spawn;
spawn.sync = spawnSync;

module.exports = spawn;
