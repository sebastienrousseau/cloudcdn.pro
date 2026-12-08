// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Resolve a caller-supplied asset path against our own origin, refusing
// anything that could land on another host. WHATWG URL parsing treats
// `\` as `/` and drops tabs and newlines, so `/\evil.com` or
// `/\t/evil.com` resolve to evil.com; checking the parsed origin closes
// every such trick, and the character checks keep the path unambiguous.

// eslint-disable-next-line no-control-regex -- refuses control characters
const UNSAFE_CHARS = /[\\\u0000-\u001f\u007f]|%5c/i;

function isPlainAbsolutePath(path) {
  return typeof path === 'string' && path.startsWith('/') && !path.includes('//');
}

function hasDotSegment(path) {
  return path.split(/[?#]/, 1)[0].split('/').some((s) => s === '.' || s === '..');
}

function parseSameOrigin(path, origin) {
  try {
    const url = new URL(path, origin);
    return url.origin === new URL(origin).origin ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * @param {unknown} path  caller-supplied path such as /clients/a/v1/logo.svg
 * @param {string} origin  our own origin, e.g. new URL(request.url).origin
 * @returns {string|null}  absolute same-origin URL, or null if refused
 */
export function sameOriginAssetUrl(path, origin) {
  if (!isPlainAbsolutePath(path) || UNSAFE_CHARS.test(path) || hasDotSegment(path)) return null;
  return parseSameOrigin(path, origin);
}
