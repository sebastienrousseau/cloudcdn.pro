// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * GET /live/<set>/<name>.svg
 *
 * The drawings on the GitHub and Gitea profile pages. They are generated
 * in their own repositories, some every three hours, so they are read
 * from there instead of being published as files here.
 *
 * GitHub's raw file server answers a share of requests with 503, which
 * leaves broken images on the page. This route tries again, then a second
 * source, then the last copy that worked. Only the sets below can be
 * read: the caller never chooses a host, a repository or a branch.
 */

import { applyTenantHeaders } from "../api/storage/_content-policy.js";

const SETS = new Map([
  ["sebastienrousseau", ["sebastienrousseau/sebastienrousseau", "main"]],
  ["sebastienrousseau-data", ["sebastienrousseau/sebastienrousseau", "profile-data"]],
  ["beonux", ["beonux/.github", "main"]],
]);
// Words joined by "-", "." or "-.". Every join is required, so a name can
// be read only one way and a crafted one cannot make the match slow.
const NAME = /^[a-z0-9]+(?:(?:-\.?|\.)[a-z0-9]+)*\.svg$/;
const MAX_NAME = 80;
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 4_000;
const FRESH_S = 300;
const KEEP_S = 30 * 86_400;

/** The addresses to try, in order, or null when the path is not served. */
export function sources(segments) {
  const [set, name, ...rest] = segments;
  const source = SETS.get(set);
  if (!source || rest.length || !name || name.length > MAX_NAME || !NAME.test(name)) return null;
  const [repo, branch] = source;
  const raw = `https://raw.githubusercontent.com/${repo}/${branch}/assets/${name}`;
  return [raw, raw, `https://cdn.jsdelivr.net/gh/${repo}@${branch}/assets/${name}`];
}

/** One attempt: the SVG text, "missing" for a real 404, or null. */
async function attempt(address) {
  try {
    // "manual": a redirect is a failure here, and Workers refuses "error".
    const response = await fetch(address, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "manual" });
    if (response.status === 404) return "missing";
    if (!response.ok) return null;
    const text = await response.text();
    return text.length <= MAX_BYTES && text.includes("<svg") ? text : null;
  } catch {
    return null;
  }
}

async function read(addresses) {
  for (const address of addresses) {
    const result = await attempt(address);
    if (result !== null) return result;
  }
  return null;
}

function image(text, state, maxAge) {
  const headers = new Headers({
    "Content-Type": "image/svg+xml; charset=utf-8",
    "Cache-Control": `public, max-age=${maxAge}`,
    "Access-Control-Allow-Origin": "*",
    "X-Robots-Tag": "noindex",
    "X-Live": state,
  });
  applyTenantHeaders(headers);
  return new Response(text, { status: 200, headers });
}

function plain(status, text, cacheControl) {
  return new Response(text, { status, headers: { "Content-Type": "text/plain", "Cache-Control": cacheControl } });
}

/** The stored copy with its age in seconds, or null. */
async function stored(key) {
  const hit = await caches.default.match(key);
  if (!hit) return null;
  const age = (Date.now() - Number(hit.headers.get("X-Stored"))) / 1000;
  return { text: await hit.text(), age };
}

function store(key, text) {
  return caches.default.put(key, new Response(text, {
    headers: { "Cache-Control": `public, max-age=${KEEP_S}`, "X-Stored": String(Date.now()) },
  }));
}

export async function onRequestGet({ request, params, waitUntil }) {
  const segments = [params.path || []].flat();
  const addresses = sources(segments);
  if (!addresses) return plain(404, "Not Found", "public, max-age=60");
  // Built from the checked segments, so a query string cannot split it.
  const key = new Request(new URL(`/live-copy/${segments.join("/")}`, request.url));
  const copy = await stored(key);
  if (copy && copy.age < FRESH_S) return image(copy.text, "copy", FRESH_S);

  const text = await read(addresses);
  if (text === "missing") return plain(404, "Not Found", "public, max-age=60");
  if (text !== null) {
    waitUntil(store(key, text));
    return image(text, "fetched", FRESH_S);
  }
  return copy ? image(copy.text, "last-good", 60) : plain(502, "Bad Gateway", "no-store");
}

export const onRequestHead = async (context) => {
  const response = await onRequestGet(context);
  return new Response(null, response);
};
