// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Command-line option handling, generated manpage, and shell completions for
 * `cloudcdn-mcp`.
 *
 * `CLI_OPTIONS` and `CLI_ENV_VARS` are the single source of truth from which
 * `--help`, `--manpage` (`troff` `man(7)`), and `--completions <bash|zsh|fish>`
 * are derived, preventing flag drift.
 *
 * @module @sebastienrousseau/cloudcdn-mcp/cli
 */

import { createRequire } from 'node:module';

const { version } = createRequire(import.meta.url)('../package.json');

export const CLI_OPTIONS = Object.freeze([
  { short: '-h', long: '--help', arg: '', summary: 'Show usage and environment variables' },
  { short: '-V', long: '--version', arg: '', summary: 'Print package version and exit' },
  { short: '', long: '--manpage', arg: '', summary: 'Emit roff man(1) manual page to stdout' },
  { short: '', long: '--completions', arg: '<shell>', summary: 'Emit completion script (bash, zsh, fish)' },
]);

export const CLI_ENV_VARS = Object.freeze([
  { name: 'CLOUDCDN_BASE_URL', summary: 'Base URL (default: https://cloudcdn.pro; CLOUDCDN_URL also accepted)' },
  { name: 'CLOUDCDN_ACCOUNT_KEY', summary: 'Control-plane AccountKey secret' },
  { name: 'CLOUDCDN_ACCESS_KEY', summary: 'Read-only AccessKey (assets, insights, transform, AI vision)' },
  { name: 'CLOUDCDN_STORAGE_KEY', summary: 'Storage key, sent as AccessKey (storage list/upload/delete)' },
  { name: 'CLOUDCDN_PURGE_KEY', summary: 'Cache-purge key, sent as x-api-key' },
  { name: 'CLOUDCDN_MCP_ALLOW_WRITES', summary: 'Set to 1 to enable tools that change state (default: read-only)' },
  { name: 'CLOUDCDN_MCP_SECRETS_DIR', summary: 'Where created token/webhook secrets are saved (0600 files)' },
]);

const BASH_WORDS = CLI_OPTIONS.flatMap((o) => [o.short, o.long]).filter(Boolean).join(' ');

const COMPLETION_SCRIPTS = Object.freeze({
  bash: [
    '# bash completion for cloudcdn-mcp',
    '_cloudcdn_mcp_completions() {',
    '  local cur prev',
    '  cur="${COMP_WORDS[COMP_CWORD]}"',
    '  prev="${COMP_WORDS[COMP_CWORD-1]}"',
    '  if [[ "$prev" == "--completions" ]]; then',
    '    COMPREPLY=( $(compgen -W "bash zsh fish" -- "$cur") )',
    '    return 0',
    '  fi',
    `  COMPREPLY=( $(compgen -W "${BASH_WORDS}" -- "$cur") )`,
    '}',
    'complete -F _cloudcdn_mcp_completions cloudcdn-mcp',
    '',
  ].join('\n'),
  zsh: [
    '#compdef cloudcdn-mcp',
    '_cloudcdn_mcp() {',
    '  _arguments \\',
    "    '(-h --help)'{-h,--help}'[Show usage and environment variables]' \\",
    "    '(-V --version)'{-V,--version}'[Print package version and exit]' \\",
    "    '--manpage[Emit roff man(1) manual page to stdout]' \\",
    "    '--completions=[Emit completion script (bash, zsh, fish)]:shell:(bash zsh fish)'",
    '}',
    '_cloudcdn_mcp "$@"',
    '',
  ].join('\n'),
  fish: [
    '# fish completions for cloudcdn-mcp',
    "complete -c cloudcdn-mcp -s h -l help -d 'Show usage and environment variables'",
    "complete -c cloudcdn-mcp -s V -l version -d 'Print package version and exit'",
    "complete -c cloudcdn-mcp -l manpage -d 'Emit roff man(1) manual page to stdout'",
    "complete -c cloudcdn-mcp -l completions -x -a 'bash zsh fish' -d 'Emit completion script (bash, zsh, fish)'",
    '',
  ].join('\n'),
});

function formatHelpOption(opt) {
  const left = opt.short ? `${opt.short}, ${opt.long}` : `    ${opt.long}`;
  const withArg = opt.arg ? `${left} ${opt.arg}` : left;
  return `  ${withArg.padEnd(25)}${opt.summary}`;
}

/**
 * Render the `--help` banner derived from `CLI_OPTIONS` and `CLI_ENV_VARS`.
 *
 * @returns {string} Formatted help text with trailing newline.
 */
export function renderHelp() {
  const optLines = CLI_OPTIONS.map(formatHelpOption);
  const envLines = CLI_ENV_VARS.map((e) => `  ${e.name.padEnd(25)}${e.summary}`);
  return [
    `cloudcdn-mcp ${version}`,
    'Model Context Protocol (MCP) server for CloudCDN (stdio transport).',
    '',
    'Usage:',
    '  cloudcdn-mcp [options]',
    '',
    'Options:',
    ...optLines,
    '',
    'Environment:',
    ...envLines,
    '',
  ].join('\n');
}

function escapeRoff(text) {
  return text.replace(/\\/g, '\\\\').replace(/-/g, '\\-');
}

/**
 * Generate the `cloudcdn-mcp(1)` roff manual page from `CLI_OPTIONS` and `CLI_ENV_VARS`.
 *
 * @returns {string} Valid `man(7)` roff source with trailing newline.
 */
export function renderManpage() {
  const optBlocks = CLI_OPTIONS.flatMap((opt) => {
    const sig = [opt.short, opt.long].filter(Boolean).join(', ') + (opt.arg ? ` ${opt.arg}` : '');
    return ['.TP', `.B ${escapeRoff(sig)}`, escapeRoff(opt.summary)];
  });
  const envBlocks = CLI_ENV_VARS.flatMap((env) => [
    '.TP',
    `.B ${escapeRoff(env.name)}`,
    escapeRoff(env.summary),
  ]);
  return [
    `.TH CLOUDCDN-MCP 1 "2026" "cloudcdn-mcp ${escapeRoff(version)}" "User Commands"`,
    '.SH NAME',
    'cloudcdn\\-mcp \\- Model Context Protocol (MCP) server for CloudCDN',
    '.SH SYNOPSIS',
    '.B cloudcdn\\-mcp',
    '[\\fIOPTIONS\\fR]',
    '.SH DESCRIPTION',
    '.B cloudcdn\\-mcp',
    'exposes CloudCDN storage, zone, asset, transform, purge, AI, webhook, token, and analytics operations over MCP stdio transport.',
    '.SH OPTIONS',
    ...optBlocks,
    '.SH ENVIRONMENT',
    ...envBlocks,
    '.SH AUTHOR',
    'Sebastien Rousseau <https://sebastienrousseau.com/>',
    '.SH LICENSE',
    'Apache\\-2.0 OR MIT',
    '',
  ].join('\n');
}

/**
 * Return the shell completion script for `bash`, `zsh`, or `fish`.
 *
 * @param {string} shell Target shell identifier.
 * @returns {string | null} Completion script text, or `null` if unsupported.
 */
export function renderCompletion(shell) {
  return Object.hasOwn(COMPLETION_SCRIPTS, shell) ? COMPLETION_SCRIPTS[shell] : null;
}

function handleCompletions(shell, io) {
  const script = shell ? renderCompletion(shell) : null;
  if (!script) {
    const label = shell || '<missing>';
    io.stderr.write(`cloudcdn-mcp: unsupported shell "${label}" (expected bash, zsh, or fish)\n`);
    return { handled: true, exitCode: 1 };
  }
  io.stdout.write(script);
  return { handled: true, exitCode: 0 };
}

const DIRECT_FLAGS = Object.freeze({
  '-h': renderHelp,
  '--help': renderHelp,
  '-V': () => `${version}\n`,
  '--version': () => `${version}\n`,
  '--manpage': renderManpage,
});

/**
 * Handle CLI flags before starting the MCP stdio server.
 *
 * @param {string[]} argv Command-line arguments after the script path.
 * @param {{ stdout: { write: (s: string) => unknown }, stderr: { write: (s: string) => unknown } }} io Output streams.
 * @returns {{ handled: boolean, exitCode: number }}
 */
export function runCli(argv, io) {
  if (argv.length === 0) {
    return { handled: false, exitCode: 0 };
  }
  const first = argv[0];
  if (Object.hasOwn(DIRECT_FLAGS, first)) {
    io.stdout.write(DIRECT_FLAGS[first]());
    return { handled: true, exitCode: 0 };
  }
  if (first === '--completions') {
    return handleCompletions(argv[1], io);
  }
  if (first.startsWith('--completions=')) {
    return handleCompletions(first.slice('--completions='.length), io);
  }
  io.stderr.write(`cloudcdn-mcp: unknown option "${first}" (try --help)\n`);
  return { handled: true, exitCode: 1 };
}
