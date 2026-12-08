// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Storage path canonicalisation shared by every Storage API verb.
//
// A segment is decoded exactly once. Anything that could still change
// meaning further down (a leftover percent-escape, a backslash, a query
// or fragment character, a control character) is refused, as is any
// dot-led segment, so `%252e%252e` can no longer survive as `%2e%2e` and
// be normalised into `..` by `fetch()`.

// eslint-disable-next-line no-control-regex -- refuses control characters
const UNSAFE = /[\\%?#\u0000-\u001f\u007f]/;
const BLOCKED = new Set(['node_modules']);

function decodeSegments(segments) {
  try {
    return segments.map((s) => decodeURIComponent(String(s)));
  } catch {
    return null;
  }
}

function segmentIsSafe(segment, index, all) {
  if (segment === '') return index === all.length - 1 && index > 0; // trailing slash only
  if (segment.startsWith('.') || BLOCKED.has(segment)) return false;
  return !UNSAFE.test(segment);
}

/**
 * Resolve route segments to a repository-relative storage path.
 * Returns '' for the storage root and null for anything unsafe.
 *
 * @param {string[]} segments
 * @returns {string|null}
 */
export function resolveStoragePath(segments) {
  if (!Array.isArray(segments) || segments.every((s) => s === '')) return '';
  const decoded = decodeSegments(segments);
  if (!decoded) return null;
  const parts = decoded.flatMap((s) => s.split('/'));
  if (!parts.every(segmentIsSafe)) return null;
  return parts.join('/');
}

/**
 * Build the GitHub Contents API URL for a storage path, encoding each
 * segment and failing loudly if URL parsing would move the path.
 *
 * @param {string} repo  owner/name
 * @param {string} physicalPath  a path already accepted by resolveStoragePath
 * @returns {string}
 */
export function githubContentsUrl(repo, physicalPath) {
  const encoded = physicalPath.split('/').map(encodeURIComponent).join('/');
  const expected = `/repos/${repo}/contents/${encoded}`;
  const url = new URL(`https://api.github.com${expected}`);
  if (url.pathname !== expected) throw new Error('storage path canonicalisation mismatch');
  return url.href;
}
