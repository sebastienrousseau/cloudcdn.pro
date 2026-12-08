// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Content-Security-Policy for pages the middleware serves (S-18).
 *
 * BASELINE_CSP starts from `default-src 'self'`, so any directive not
 * listed (frames, workers, media, manifests) is same-origin only.
 * style-src keeps 'unsafe-inline' for the inline style attributes on the
 * public pages. Violations are reported to /api/csp-report, which counts
 * them in Analytics Engine.
 *
 * Route overrides live here rather than in _headers: responses that come
 * from a Function or a rewrite never get the _headers rules for their
 * public path, so a CSP there silently never applied.
 */

const REPORT = "report-to csp-endpoint";
const STRICT_TAIL =
  "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests";

export const REPORTING_ENDPOINTS = 'csp-endpoint="/api/csp-report"';

export const BASELINE_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  STRICT_TAIL,
  REPORT,
].join("; ");

// Turnstile (sign-up bot check) loads a script and an iframe from
// challenges.cloudflare.com and calls back to it.
const TURNSTILE = "https://challenges.cloudflare.com";
const TURNSTILE_CSP = [
  "default-src 'self'",
  `script-src 'self' ${TURNSTILE}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  `connect-src 'self' ${TURNSTILE}`,
  `frame-src ${TURNSTILE}`,
  STRICT_TAIL,
  REPORT,
].join("; ");

// /api-reference embeds Scalar's explorer from jsDelivr, which injects
// inline scripts and styles at runtime and fetches fonts and source maps
// from several https origins. The page renders a public spec only. The
// page pins one Scalar release with SRI; scripts may load from that
// release's folder only (keep in step with cdn/en/api-reference/).
const SCALAR_RELEASE = "https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.86.0/dist/browser/";
export const API_REFERENCE_CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${SCALAR_RELEASE}`,
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com",
  "font-src 'self' data: https:",
  "img-src 'self' data: https:",
  "connect-src 'self' https:",
  "worker-src 'self' blob:",
  STRICT_TAIL,
  REPORT,
].join("; ");

// /dashboard/* holds a signed-in session: the baseline plus blob: and
// data: images for upload previews, and Trusted Types, so the browser
// refuses any string written to an HTML or script sink except through
// the "dashboard-html" policy in cdn/en/dashboard/app.js.
export const DASHBOARD_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "require-trusted-types-for 'script'",
  "trusted-types dashboard-html",
  STRICT_TAIL,
  REPORT,
].join("; ");

const TURNSTILE_ROUTES = /^\/(sign-up|onboarding)\/?$/;

/** The policy a page needs instead of the baseline, or null. */
export function routeCsp(path) {
  return TURNSTILE_ROUTES.test(path) ? TURNSTILE_CSP : null;
}
