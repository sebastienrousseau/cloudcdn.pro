// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * The response envelope for every /api/* response (D-05, D-04).
 *
 * Errors leave as RFC 9457 Problem Details (application/problem+json)
 * whatever shape the handler built: the handler's own members stay as
 * extension members, so `error`, `HttpCode` and `Message` keep working
 * for existing clients, and `type`, `title`, `status`, `detail` and
 * `instance` are added. `instance` and `X-Request-ID` carry the trace id,
 * which is also the Analytics Engine row's trace id, so a pasted request
 * id finds the request.
 */

import { API_VERSION } from "./api/_shared.js";

export const PROBLEM_BASE = "https://cloudcdn.pro/problems/";
const MAX_BODY = 64 * 1024;
const MAX_TEXT_DETAIL = 500;

const TITLES = {
  400: "Bad Request", 401: "Unauthorized", 402: "Payment Required", 403: "Forbidden",
  404: "Not Found", 405: "Method Not Allowed", 406: "Not Acceptable", 408: "Request Timeout",
  409: "Conflict", 410: "Gone", 411: "Length Required", 412: "Precondition Failed",
  413: "Content Too Large", 415: "Unsupported Media Type", 416: "Range Not Satisfiable",
  422: "Unprocessable Content", 425: "Too Early", 426: "Upgrade Required",
  428: "Precondition Required", 429: "Too Many Requests", 431: "Request Header Fields Too Large",
  451: "Unavailable For Legal Reasons", 500: "Internal Server Error", 501: "Not Implemented",
  502: "Bad Gateway", 503: "Service Unavailable", 504: "Gateway Timeout",
};

/** `InvalidParameter`, `invalid_input` → `invalid-parameter`, `invalid-input`. */
export function problemSlug(code) {
  return String(code)
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// The machine code and the human message from any of the handler shapes:
// { error: { code, message } }, { error: "<message>" }, { Message }.
function errorParts(body) {
  const err = body.error;
  if (err && typeof err === "object") return { code: err.code, message: err.message };
  if (typeof err === "string") return { code: null, message: err };
  return { code: null, message: typeof body.Message === "string" ? body.Message : null };
}

function detailFor(body, title) {
  const { message } = errorParts(body);
  const extra = typeof body.detail === "string" && body.detail !== message ? body.detail : null;
  if (message && extra) return `${message} (${extra})`;
  return message || extra || title;
}

/** The problem object for a parsed handler body (an object, or null). */
export function toProblem(body, status, traceId) {
  const members = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const title = TITLES[status] || "Error";
  const { code } = errorParts(members);
  const slug = code ? problemSlug(code) : "";
  const problem = {
    type: slug ? PROBLEM_BASE + slug : "about:blank",
    title,
    status,
    detail: detailFor(members, title),
    instance: `urn:cloudcdn:trace:${traceId}`,
  };
  const ext = { ...members };
  for (const k of Object.keys(problem)) delete ext[k];
  if ("requestId" in ext) ext.requestId = traceId;
  return { ...problem, ...ext };
}

async function readBody(response) {
  const type = response.headers.get("Content-Type") || "";
  const text = await response.text();
  if (type.includes("json")) {
    try { return JSON.parse(text); } catch { return null; }
  }
  if (type.startsWith("text/plain") && text.trim()) {
    return { Message: text.trim().slice(0, MAX_TEXT_DETAIL) };
  }
  return null;
}

function untouchable(response) {
  const h = response.headers;
  return response.status < 400
    || (h.get("Content-Type") || "").includes("application/problem+json")
    || h.has("Content-Encoding")
    || Number(h.get("Content-Length")) > MAX_BODY;
}

/** An error response rebuilt as Problem Details; anything else unchanged. */
export async function problemize(response, traceId, method = "GET") {
  if (untouchable(response)) return response;
  const problem = toProblem(await readBody(response), response.status, traceId);
  const headers = new Headers(response.headers);
  headers.set("Content-Type", "application/problem+json");
  headers.delete("Content-Length");
  return new Response(method === "HEAD" ? null : JSON.stringify(problem), {
    status: response.status, statusText: response.statusText, headers,
  });
}

function sharedCacheable(cacheControl) {
  const cc = (cacheControl || "").toLowerCase();
  return /\bpublic\b|\bs-maxage=/.test(cc) && !/\bno-store\b|\bprivate\b/.test(cc);
}

/** Problem Details for errors, plus X-Request-ID and X-API-Version. */
export async function finishApiResponse(response, trace, method) {
  if (response.status < 200) return response;
  const out = await problemize(response, trace.traceId, method);
  const headers = out === response ? new Headers(response.headers) : out.headers;
  if (!headers.has("X-API-Version")) headers.set("X-API-Version", API_VERSION);
  if (sharedCacheable(headers.get("Cache-Control"))) {
    headers.delete("X-Request-ID");
  } else {
    headers.set("X-Request-ID", trace.traceId);
  }
  if (out !== response) return out;
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
