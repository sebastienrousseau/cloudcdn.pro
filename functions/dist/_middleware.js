// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * /dist/* — the public software catalogue and its release artifacts.
 *
 * The catalogue used to sit behind the dashboard login, but its data
 * (`_dist.json`) and every installer were already public, so the login
 * only hid a page. Everything under /dist/ is served from /cdn/en/dist/.
 *
 * Directory paths keep their trailing slash and never get index.html
 * appended: Pages 308-redirects explicit index.html paths to the
 * directory form, which would bounce the browser to /cdn/en/dist/ and
 * then back to /dist/ through the root middleware's canonicalisation.
 */
export async function onRequest(context) {
  const { request, env } = context;
  const rewritten = new URL(request.url);
  rewritten.pathname = '/cdn/en' + rewritten.pathname;
  return env.ASSETS.fetch(new Request(rewritten.toString(), request));
}
