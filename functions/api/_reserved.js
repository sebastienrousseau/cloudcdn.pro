// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Tenant slugs no self-service account may claim (finding A-01/S-03).
 *
 * A slug becomes a storage prefix (`clients/<slug>/`, `/<slug>/`) and an
 * edge hostname, so a slug that matches a legacy tenant, a locale, a
 * `/global/*` region or a route prefix would hand its holder another
 * tenant's assets or a public route. Every zone-creation path and the
 * storage authoriser consult `isReservedSlug` before trusting a slug.
 *
 * Legacy tenants come from `_legacy-tenants.json`, generated from
 * `git ls-files clients` by scripts/generate-legacy-tenants.mjs.
 */

import legacyTenants from './_legacy-tenants.json' with { type: 'json' };
import { CONTINENT_MAP, LOCALES } from './_routing.js';

// Repository directories and route prefixes served by the edge.
const ROUTE_NAMES = [
  'stocks', 'shared', 'cdn', 'functions', 'api', 'dashboard', 'dist',
  'content', 'global', 'clients', 'node_modules', '.git', '.github',
  'scripts', 'mcp', 'stock', 'sign-up', 'onboarding', 'api-reference',
  'well-known', '.well-known', 'workers', 'migrations', 'docs', 'admin',
  'www', 'static', 'assets', 'favicon.ico', 'problems', 'live',
];

function readOnlySet(values) {
  const set = new Set(values);
  const deny = () => { throw new TypeError('Reserved name sets are read-only'); };
  for (const method of ['add', 'delete', 'clear']) {
    Object.defineProperty(set, method, { value: deny });
  }
  return Object.freeze(set);
}

export const LEGACY_TENANTS = readOnlySet(legacyTenants.map((n) => n.toLowerCase()));

export const RESERVED_NAMES = readOnlySet([
  ...ROUTE_NAMES,
  ...LOCALES,
  ...Object.values(CONTINENT_MAP),
]);

function normalise(slug) {
  return typeof slug === 'string' ? slug.trim().toLowerCase() : '';
}

/** True when `slug` names an existing legacy `clients/*` tenant. */
export function isLegacyTenant(slug) {
  return LEGACY_TENANTS.has(normalise(slug));
}

/** True when `slug` is a reserved route/locale/region or a legacy tenant. */
export function isReservedSlug(slug) {
  const s = normalise(slug);
  return s !== '' && (RESERVED_NAMES.has(s) || LEGACY_TENANTS.has(s));
}
