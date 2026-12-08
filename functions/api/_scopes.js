// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Exact scope matching for API keys.
 *
 * A key grants a scope only when it lists that scope verbatim, or when
 * it lists one of the two coarse scopes minted for signup "Default" keys
 * and the scope is in that coarse scope's closed expansion below. No
 * scope acts as a wildcard: control-plane scopes (purge, pipeline, ai,
 * zones, webhooks) must always be granted explicitly.
 */

const COARSE_SCOPES = new Map([
  ['read', Object.freeze(['assets:read', 'insights:read', 'storage:read'])],
  ['write', Object.freeze(['storage:write'])],
]);

/**
 * Expand a stored scope list into the set of scopes it grants.
 * @param {unknown} scopes - Scope list as stored on the key.
 * @returns {Set<string>}
 */
export function effectiveScopes(scopes) {
  const granted = new Set();
  if (!Array.isArray(scopes)) return granted;
  for (const scope of scopes) {
    granted.add(scope);
    for (const implied of COARSE_SCOPES.get(scope) || []) granted.add(implied);
  }
  return granted;
}

/**
 * True when `scopes` grants `required` under exact matching.
 * @param {unknown} scopes
 * @param {string} required
 */
export function hasScope(scopes, required) {
  return effectiveScopes(scopes).has(required);
}
