// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Routing vocabulary shared by functions/_middleware.js and the
 * reserved-slug guard in functions/api/_reserved.js. Single source of
 * truth: a locale or region added here is routed by the middleware and
 * reserved against tenant slugs in the same change.
 */

// Cloudflare continent code -> region name. The /global/<region>/ geo
// route was removed in v0.0.32 (no region directories ever existed);
// the names stay reserved so it can return without a slug collision.
export const CONTINENT_MAP = Object.freeze({
  EU: "europe",
  AS: "asia",
  NA: "north-america",
  SA: "south-america",
  AF: "africa",
  OC: "oceania",
  AN: "antarctica",
});

// Supported language codes — /{lang}/ serves /cdn/{lang}/index.html
export const LOCALES = new Set([
  "en", "ar", "bn", "cs", "de", "es", "fr", "ha", "he", "hi", "id",
  "it", "ja", "ko", "nl", "pl", "pt", "ro", "ru", "sv", "th",
  "tl", "tr", "uk", "vi", "yo", "zh", "zh-tw",
]);
