// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * CloudCDN API client — a small `fetch` wrapper used by every MCP tool.
 *
 * Reads configuration from environment variables (the MCP host populates
 * them via the `env` block in its config file):
 *
 *   CLOUDCDN_BASE_URL       — API base URL (default: https://cloudcdn.pro;
 *                             CLOUDCDN_URL is accepted as an alias)
 *   CLOUDCDN_ACCESS_KEY     — AccessKey header, read-only key (assets,
 *                             insights, transform, AI vision)
 *   CLOUDCDN_STORAGE_KEY    — AccessKey header, storage key (storage list,
 *                             upload, delete; ACCESS_KEY is refused there)
 *   CLOUDCDN_ACCOUNT_KEY    — AccountKey header (core, pipeline, audit, …)
 *   CLOUDCDN_PURGE_KEY      — x-api-key header (cache purge)
 *   CLOUDCDN_ANALYTICS_KEY  — x-api-key header (analytics endpoints)
 *
 * Public surface:
 *
 *   get(path, opts)           — GET
 *   post(path, body, opts)    — POST  (JSON body if not a typed array)
 *   patch(path, body, opts)   — PATCH
 *   put(path, body, opts)     — PUT
 *   del(path, opts)           — DELETE
 *   head(path, opts)          — HEAD
 *   BASE_URL                  — resolved base URL (read-only)
 *
 * Each helper returns `{ ok: boolean, status: number, data: unknown }`.
 * For non-JSON responses, `data` is `{ contentType, contentLength, url }`
 * and the body is cancelled unread (binary endpoints like /api/transform),
 * unless `opts.responseType` is `'text'`.
 *
 * Transport policy: every attempt carries a 15 s timeout; redirects are
 * never followed (a 3xx comes back as `ok: false`); idempotent verbs
 * (GET, HEAD, PUT, DELETE) are retried up to twice on network errors,
 * 429 and 5xx with jittered backoff, honouring `Retry-After` up to 10 s;
 * the base URL must be https unless it points at the loopback host.
 *
 * @module @sebastienrousseau/cloudcdn-mcp/api-client
 */

/**
 * Pick the API base URL. CLOUDCDN_URL (the name the stratos CLI and
 * older docs use) is accepted as an alias; CLOUDCDN_BASE_URL wins.
 *
 * @param {Record<string, string | undefined>} env
 * @returns {string}
 */
export function resolveBaseUrl(env) {
  return env.CLOUDCDN_BASE_URL || env.CLOUDCDN_URL || 'https://cloudcdn.pro';
}

const BASE_URL = resolveBaseUrl(process.env);

const TIMEOUT_MS = 15_000;
const MAX_RETRIES = 2;
const BACKOFF_BASE_MS = 250;
const RETRY_AFTER_CAP_MS = 10_000;
const IDEMPOTENT = new Set(['GET', 'HEAD', 'PUT', 'DELETE']);
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Validate a base URL: https anywhere, plain http only for the loopback
 * host (local `wrangler pages dev`). Keys travel in headers, so a
 * cleartext remote base URL would leak them.
 *
 * @param {string} raw - Candidate base URL.
 * @returns {string} The same URL when it is acceptable.
 * @throws {Error} When the URL is unparseable or not allowed.
 */
export function checkBaseUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`CLOUDCDN_BASE_URL is not a valid URL: ${raw}`);
  }
  const loopbackHttp = url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname);
  if (url.protocol !== 'https:' && !loopbackHttp) {
    throw new Error(`CLOUDCDN_BASE_URL must use https (plain http is only allowed for localhost): ${raw}`);
  }
  return raw;
}

/**
 * Percent-encode a relative path segment by segment, keeping the `/`
 * separators. Dot segments are refused: `new URL()` would resolve them
 * and send an authenticated request to a different endpoint.
 *
 * @param {string} path - Relative path such as `clients/acme/v1/logo.svg`.
 * @returns {string} Encoded path without a leading slash.
 * @throws {Error} When the path holds a `.` or `..` segment.
 */
export function encodePath(path) {
  return String(path).replace(/^\/+/, '').split('/').map((segment) => {
    if (segment === '.' || segment === '..') {
      throw new Error(`Path may not contain a dot segment: ${path}`);
    }
    return encodeURIComponent(segment);
  }).join('/');
}

/**
 * Resolves the auth headers for a request, based on which auth name the
 * caller picked. Each entry is a thunk so the env vars are read at call
 * time (not at module load) — keeps tests reliable.
 *
 * @type {Record<'access'|'storage'|'account'|'purge'|'analytics'|'none', () => Record<string, string>>}
 */
const AUTH_HEADERS = {
  access: () => header('AccessKey', process.env.CLOUDCDN_ACCESS_KEY),
  storage: () => header('AccessKey', process.env.CLOUDCDN_STORAGE_KEY),
  account: () => header('AccountKey', process.env.CLOUDCDN_ACCOUNT_KEY),
  purge: () => header('x-api-key', process.env.CLOUDCDN_PURGE_KEY),
  analytics: () => header('x-api-key', process.env.CLOUDCDN_ANALYTICS_KEY),
  none: () => ({}),
};

function header(name, value) {
  return value ? { [name]: value } : {};
}

/**
 * Builds an absolute URL with serialized query params.
 *
 * Undefined and null param values are silently dropped — that lets call
 * sites pass `{ project, format }` even when one of them is unset.
 *
 * @param {string} path - Relative API path (e.g. `/api/assets`).
 * @param {Record<string, unknown>} [params] - Query string parameters.
 * @returns {string} Fully qualified URL.
 */
function buildUrl(path, params = {}) {
  const url = new URL(path, checkBaseUrl(BASE_URL));
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) {
      url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

function buildInit(method, { auth = 'none', body, headers: extra } = {}) {
  const headers = { ...(AUTH_HEADERS[auth]?.() || {}), ...extra };
  const init = { method, headers, redirect: 'manual' };
  if (body !== undefined) {
    if (body instanceof ArrayBuffer || body instanceof Uint8Array) {
      init.body = body;
    } else {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
  }
  return init;
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

function backoffMs(attempt) {
  return BACKOFF_BASE_MS * 2 ** attempt + Math.floor(Math.random() * BACKOFF_BASE_MS);
}

/**
 * Milliseconds a `Retry-After` header asks for (delta-seconds or an
 * HTTP date), or null when absent or unparseable.
 */
function retryAfterMs(res) {
  const value = res.headers.get('retry-after');
  if (!value) return null;
  if (/^\d+$/.test(value.trim())) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}

function isRetryableStatus(status) {
  return status === 429 || status >= 500;
}

/**
 * Wait before retrying `res`; resolves false when the server asked for a
 * longer pause than the cap, in which case the caller should stop.
 */
async function waitForRetry(res, attempt) {
  const asked = retryAfterMs(res);
  if (asked !== null && asked > RETRY_AFTER_CAP_MS) return false;
  await sleep(asked ?? backoffMs(attempt));
  return true;
}

async function discard(res) {
  try { await res.body?.cancel(); } catch { /* already consumed */ }
}

/**
 * Fetch with timeout and, for idempotent verbs, bounded retries.
 *
 * @param {string} url
 * @param {RequestInit} init
 * @returns {Promise<Response>}
 */
async function fetchWithRetry(url, init) {
  const retries = IDEMPOTENT.has(init.method) ? MAX_RETRIES : 0;
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (err) {
      if (attempt >= retries) throw err;
      await sleep(backoffMs(attempt));
      continue;
    }
    if (attempt >= retries || !isRetryableStatus(res.status)) return res;
    if (!(await waitForRetry(res, attempt))) return res;
    await discard(res);
  }
}

// application/json and structured +json types such as the API's
// application/problem+json errors (RFC 9457), parameters allowed.
const JSON_TYPE = /^application\/(?:[\w.-]+\+)?json\s*(?:;|$)/i;
function isJsonType(contentType) {
  return JSON_TYPE.test(contentType);
}

async function readResponse(res, url, responseType) {
  if (res.status >= 300 && res.status < 400) {
    await discard(res);
    return { ok: false, status: res.status, data: { error: 'redirect_refused', location: res.headers.get('location') } };
  }
  const contentType = res.headers.get('content-type') || '';
  if (isJsonType(contentType)) {
    return { ok: res.ok, status: res.status, data: await res.json() };
  }
  if (responseType === 'text') {
    return { ok: res.ok, status: res.status, data: await res.text() };
  }
  // Non-JSON — return metadata only (binary responses are not buffered).
  await discard(res);
  return {
    ok: res.ok,
    status: res.status,
    data: { contentType, contentLength: res.headers.get('content-length'), url },
  };
}

/**
 * Issues a request and returns the structured response shape used by every
 * MCP tool handler. Internal — call {@link get}/{@link post}/etc. instead.
 *
 * @param {string} method - HTTP verb.
 * @param {string} path - Relative API path.
 * @param {object} [opts]
 * @param {'access'|'storage'|'account'|'purge'|'analytics'|'none'} [opts.auth='none'] - Auth profile.
 * @param {Record<string, unknown>} [opts.params] - Query string parameters.
 * @param {unknown} [opts.body] - Request body (JSON-serialized unless ArrayBuffer/Uint8Array).
 * @param {Record<string, string>} [opts.headers] - Extra request headers.
 * @param {'text'} [opts.responseType] - Read a non-JSON body as text.
 * @returns {Promise<{ ok: boolean, status: number, data: unknown }>}
 */
async function request(method, path, opts = {}) {
  const url = buildUrl(path, opts.params);
  const res = await fetchWithRetry(url, buildInit(method, opts));
  return readResponse(res, url, opts.responseType);
}

/**
 * GET — no request body.
 * @param {string} path
 * @param {Parameters<typeof request>[2]} [opts]
 * @returns {Promise<{ ok: boolean, status: number, data: unknown }>}
 */
export function get(path, opts) {
  return request('GET', path, opts);
}

/**
 * POST — JSON-serialised body unless a typed array is given.
 * @param {string} path
 * @param {unknown} body
 * @param {Parameters<typeof request>[2]} [opts]
 * @returns {Promise<{ ok: boolean, status: number, data: unknown }>}
 */
export function post(path, body, opts = {}) {
  return request('POST', path, { ...opts, body });
}

/**
 * PATCH — JSON-serialised body unless a typed array is given.
 * @param {string} path
 * @param {unknown} body
 * @param {Parameters<typeof request>[2]} [opts]
 * @returns {Promise<{ ok: boolean, status: number, data: unknown }>}
 */
export function patch(path, body, opts = {}) {
  return request('PATCH', path, { ...opts, body });
}

/**
 * PUT — JSON body by default, raw bytes if `body` is an ArrayBuffer / Uint8Array.
 * @param {string} path
 * @param {unknown} body
 * @param {Parameters<typeof request>[2]} [opts]
 * @returns {Promise<{ ok: boolean, status: number, data: unknown }>}
 */
export function put(path, body, opts = {}) {
  return request('PUT', path, { ...opts, body });
}

/**
 * DELETE — no request body.
 * @param {string} path
 * @param {Parameters<typeof request>[2]} [opts]
 * @returns {Promise<{ ok: boolean, status: number, data: unknown }>}
 */
export function del(path, opts) {
  return request('DELETE', path, opts);
}

/**
 * HEAD — no request body, no response body.
 * @param {string} path
 * @param {Parameters<typeof request>[2]} [opts]
 * @returns {Promise<{ ok: boolean, status: number, data: unknown }>}
 */
export function head(path, opts) {
  return request('HEAD', path, opts);
}

export { BASE_URL };
