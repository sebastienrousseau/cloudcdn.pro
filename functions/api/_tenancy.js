// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Tenant confinement helpers for account principals (D1 API keys).
 *
 * Admin principals (AccessKey, STORAGE_KEY, PURGE_KEY, admin session,
 * legacy KV tokens) are unrestricted: `ownedSlugs` returns null for
 * them and every predicate below treats null as "everything".
 */

import { accountStorageSlugs, storageZoneSlug } from './storage/_auth.js';

const CDN_ORIGIN = 'https://cloudcdn.pro';
const PROJECT_TAG_PREFIX = 'project-';

export function isAccountPrincipal(principal) {
  return principal?.kind === 'account';
}

/**
 * Owned zone slugs for an account principal, or null for admins.
 * @returns {Promise<Set<string>|null>}
 */
export async function ownedSlugs(env, principal) {
  if (!isAccountPrincipal(principal)) return null;
  return (await accountStorageSlugs(env, principal)) || new Set();
}

export function assetVisible(asset, slugs) {
  return slugs === null || slugs.has(storageZoneSlug(asset.path));
}

export function filterOwnedAssets(manifest, slugs) {
  return slugs === null ? manifest : manifest.filter((a) => assetVisible(a, slugs));
}

/**
 * Zone slug a purge URL targets, or null when the URL is not a
 * canonical cloudcdn.pro URL. Non-canonical input (dot segments,
 * userinfo, other hosts) is refused rather than normalised, so the
 * string sent to Cloudflare is exactly the one that was checked.
 */
export function purgeUrlSlug(raw) {
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (url.origin !== CDN_ORIGIN || url.href !== raw) return null;
  return storageZoneSlug(url.pathname);
}

export function purgeTagSlug(tag) {
  return tag.startsWith(PROJECT_TAG_PREFIX) ? tag.slice(PROJECT_TAG_PREFIX.length) : null;
}

/**
 * Items of a validated purge payload that fall outside `slugs`.
 * `purge_everything` is never allowed for a tenant.
 * @returns {string[]} the refused items (empty when allowed)
 */
export function foreignPurgeTargets(payload, slugs) {
  if (payload.purge_everything) return ['purge_everything'];
  const owned = (slug) => slug !== null && slugs.has(slug);
  if (payload.files) return payload.files.filter((u) => !owned(purgeUrlSlug(u)));
  return payload.tags.filter((t) => !owned(purgeTagSlug(t)));
}
