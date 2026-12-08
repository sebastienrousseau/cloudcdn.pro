// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * GET /problems/<code>
 *
 * The `type` URI of an API error (RFC 9457 Problem Details) resolves to
 * the Errors section of the API reference, which explains every member.
 */

const SLUG = /^[a-z0-9-]{1,64}$/;
export const ERRORS_DOC = "/api-reference/#description/errors";

export function onRequestGet({ params }) {
  if (!SLUG.test(String(params.slug || ""))) {
    return new Response("Not Found", { status: 404, headers: { "Content-Type": "text/plain" } });
  }
  return new Response(null, {
    status: 302,
    headers: { Location: ERRORS_DOC, "Cache-Control": "public, max-age=86400" },
  });
}

export const onRequestHead = onRequestGet;
