// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Announce a retiring endpoint without changing its response:
 * RFC 9745 `Deprecation` (an @epoch date), RFC 8594 `Sunset` (an HTTP
 * date) and, when there is one, a `Link` to the successor. Used for the
 * 90-day notice docs/POLICIES.md requires before any removal.
 *
 * @param {Response} response
 * @param {{ deprecatedAt: string, sunset: string, successor?: string }} notice  ISO dates
 * @returns {Response}
 */
export function withDeprecation(response, { deprecatedAt, sunset, successor }) {
  const res = new Response(response.body, response);
  res.headers.set('Deprecation', `@${Math.floor(Date.parse(deprecatedAt) / 1000)}`);
  res.headers.set('Sunset', new Date(sunset).toUTCString());
  if (successor) res.headers.set('Link', `<${successor}>; rel="successor-version"`);
  return res;
}
