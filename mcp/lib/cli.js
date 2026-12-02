// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Command-line option handling and shell completion scripts for `cloudcdn-mcp`.
 *
 * When invoked with no flags (the normal MCP host path), `runCli` returns
 * `{ handled: false, exitCode: 0 }` so `index.js` boots `StdioServerTransport`.
 * When invoked with `--help`, `--version`, or `--completions <bash|zsh|fish>`,
 * it writes directly to the supplied output stream and signals completion.
 *
 * @module @sebastienrousseau/cloudcdn-mcp/cli
 */

import { createRequire } from 'node:module';

const { version } = createRequire(import.meta.url)('../package.json');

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
    '  COMPREPLY=( $(compgen -W "-h --help -V --version --completions" -- "$cur") )',
    '}',
    'complete -F _cloudcdn_mcp_completions cloudcdn-mcp',
    '',
  ].join('\n'),
  zsh: [
    '#compdef cloudcdn-mcp',
    '_cloudcdn_mcp() {',
    '  _arguments \\',
    "    '(-h --help)'{-h,--help}'[Show usage and environment variables]' \\",
    "    '(-V --version)'{-V,--version}'[Print package version]' \\",
    "    '--completions=[Generate shell completion script]:shell:(bash zsh fish)'",
    '}',
    '_cloudcdn_mcp "$@"',
    '',
  ].join('\n'),
  fish: [
    '# fish completions for cloudcdn-mcp',
    "complete -c cloudcdn-mcp -s h -l help -d 'Show usage and environment variables'",
    "complete -c cloudcdn-mcp -s V -l version -d 'Print package version'",
    "complete -c cloudcdn-mcp -l completions -x -a 'bash zsh fish' -d 'Generate shell completion script'",
    '',
  ].join('\n'),
});

/**
 * Render the `--help` banner for `cloudcdn-mcp`.
 *
 * @returns {string} Formatted help text with trailing newline.
 */
export function renderHelp() {
  return [
    `cloudcdn-mcp ${version}`,
    'Model Context Protocol (MCP) server for CloudCDN (stdio transport).',
    '',
    'Usage:',
    '  cloudcdn-mcp [options]',
    '',
    'Options:',
    '  -h, --help                 Show this help message and exit',
    '  -V, --version              Print version and exit',
    '      --completions <shell>  Generate completion script (bash, zsh, fish)',
    '',
    'Environment:',
    '  CLOUDCDN_URL               Base URL (default: https://cloudcdn.pro)',
    '  CLOUDCDN_ACCOUNT_KEY       Control-plane AccountKey secret',
    '  CLOUDCDN_ACCESS_KEY        Storage-plane AccessKey secret',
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

/**
 * Emit a shell completion script or report an invalid shell argument.
 *
 * @param {string | undefined} shell Requested shell name.
 * @param {{ stdout: { write: (s: string) => unknown }, stderr: { write: (s: string) => unknown } }} io Streams.
 * @returns {{ handled: true, exitCode: number }}
 */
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
  if (first === '-h' || first === '--help') {
    io.stdout.write(renderHelp());
    return { handled: true, exitCode: 0 };
  }
  if (first === '-V' || first === '--version') {
    io.stdout.write(`${version}\n`);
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
