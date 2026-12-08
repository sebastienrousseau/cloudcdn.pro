// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Compare a caller-supplied credential with a configured secret in time
 * that depends only on the secret's length, never on how many leading
 * characters of the guess are right. Synchronous on purpose: the auth
 * helpers that call it are synchronous, and making them async would
 * turn every unawaited `if (!authenticate(...))` into a fail-open.
 *
 * An empty or missing secret never matches.
 *
 * @param {unknown} provided
 * @param {unknown} expected
 * @returns {boolean}
 */
export function safeEqual(provided, expected) {
  if (!comparable(provided, expected)) return false;
  return xorFold(provided, expected) === 0;
}

function comparable(provided, expected) {
  return typeof provided === 'string' && typeof expected === 'string' && expected !== '';
}

// Walk the whole secret every time; a length mismatch is folded in, not
// returned early.
function xorFold(provided, expected) {
  let diff = provided.length ^ expected.length;
  const span = provided.length || 1;
  for (let i = 0; i < expected.length; i++) {
    diff |= (provided.charCodeAt(i % span) || 0) ^ expected.charCodeAt(i);
  }
  return diff;
}
