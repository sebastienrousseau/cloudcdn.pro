// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { log, appendAuditLog, legacyErrorJson, checkRateLimit } from './_shared.js';
import { authenticateToken } from './tokens.js';
import { safeEqual } from './_secrets.js';
import { isAccountPrincipal, ownedSlugs, foreignPurgeTargets } from './_tenancy.js';

/**
 * Cache invalidation endpoint.
 *
 * POST /api/purge
 * Body: { "urls": ["https://cloudcdn.pro/path/to/asset.webp"] }
 *   or: { "purge_everything": true }
 *   or: { "tags": ["project-bankingonai", "type-banner"] }
 *
 * Auth: PURGE_KEY (x-api-key) or a legacy KV token with "purge:write"
 * purge anything. A D1 account key needs an explicit "purge:write"
 * scope and may only target URLs on its own zone slugs or the
 * "project-<slug>" tag of a slug it owns (403 otherwise), under a
 * per-account daily counter on top of the global one.
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Content-Type": "application/json",
};

const MAX_URLS = 30;
const MAX_TAGS = 30;
const MAX_PURGES_PER_DAY = 100;
const MAX_TENANT_PURGES_PER_DAY = 20;
const ALLOWED_PREFIX = "https://cloudcdn.pro/";
const TAG_PATTERN = /^[a-zA-Z0-9-]+$/;

function today() {
  return new Date().toISOString().slice(0, 10);
}

async function authenticatePurge(request, env) {
  if (safeEqual(request.headers.get("x-api-key"), env.PURGE_KEY)) return { kind: "admin" };
  return authenticateToken(env, request, "purge:write");
}

function validateUrls(urls) {
  if (urls.length === 0) return legacyErrorJson(400, "urls array is empty");
  if (urls.length > MAX_URLS) return legacyErrorJson(400, `Too many URLs: max ${MAX_URLS} per request`);
  const invalid = urls.filter((u) => !u.startsWith(ALLOWED_PREFIX));
  if (invalid.length > 0) {
    return legacyErrorJson(400, `All URLs must start with ${ALLOWED_PREFIX}`, { extra: { invalid } });
  }
  return null;
}

function validateTags(tags) {
  if (tags.length === 0) return legacyErrorJson(400, "tags array is empty");
  if (tags.length > MAX_TAGS) return legacyErrorJson(400, `Too many tags: max ${MAX_TAGS} per request`);
  const invalidTags = tags.filter((t) => typeof t !== "string" || !TAG_PATTERN.test(t));
  if (invalidTags.length > 0) {
    return legacyErrorJson(400, "Tags must be alphanumeric with hyphens only", { extra: { invalid: invalidTags } });
  }
  return null;
}

/**
 * Build the Cloudflare purge payload. Exactly one mode is allowed.
 * @returns {{ payload?: object, error?: Response }}
 */
function buildPayload(body) {
  const modes = [body.purge_everything === true, Array.isArray(body.urls), Array.isArray(body.tags)];
  if (modes.filter(Boolean).length > 1) {
    return { error: legacyErrorJson(400, "Only one of purge_everything, urls, or tags may be specified per request") };
  }
  if (body.purge_everything === true) return { payload: { purge_everything: true } };
  if (Array.isArray(body.urls)) {
    const error = validateUrls(body.urls);
    return error ? { error } : { payload: { files: body.urls } };
  }
  if (Array.isArray(body.tags)) {
    const error = validateTags(body.tags);
    return error ? { error } : { payload: { tags: body.tags } };
  }
  return { error: legacyErrorJson(400, 'Request must include "urls" array, "tags" array, or "purge_everything": true') };
}

/**
 * Confine an account principal to its own slugs and its daily budget.
 * Returns an error Response, or null when the purge may proceed.
 */
async function authorizeTenantPurge(env, principal, payload) {
  if (!isAccountPrincipal(principal)) return null;
  const foreign = foreignPurgeTargets(payload, await ownedSlugs(env, principal));
  if (foreign.length > 0) {
    return legacyErrorJson(403, "Forbidden: purge targets outside this account's zones", { extra: { forbidden: foreign } });
  }
  const key = `rl:purge:account:${principal.accountId}:${today()}`;
  const rl = await checkRateLimit(env, key, MAX_TENANT_PURGES_PER_DAY, 60 * 60 * 24 * 2);
  if (!rl.allowed) {
    return legacyErrorJson(
      429,
      `Rate limit exceeded: max ${MAX_TENANT_PURGES_PER_DAY} purges per day per account`,
      { limit: MAX_TENANT_PURGES_PER_DAY, retryAfter: 86400 }
    );
  }
  return null;
}

async function callCloudflare(env, cfPayload) {
  const cfUrl = `https://api.cloudflare.com/client/v4/zones/${env.CLOUDFLARE_ZONE_ID}/purge_cache`;
  let cfResponse;
  try {
    cfResponse = await fetch(cfUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(cfPayload),
    });
  } catch (err) {
    log.error("PURGE_ERROR", err.message);
    return { error: legacyErrorJson(502, "Failed to reach Cloudflare API") };
  }
  return { cfResult: await cfResponse.json() };
}

async function recordSuccess(env, request, body, rateLimitKey, currentCount) {
  await env.RATE_KV.put(rateLimitKey, String(currentCount + 1), {
    expirationTtl: 60 * 60 * 24 * 2,
  });
  // Audit only successful purges — failures are operational noise.
  await appendAuditLog(env, request, 'purge.execute', {
    mode: body.purge_everything ? 'everything' : (body.urls ? 'urls' : 'tags'),
    /* v8 ignore next -- validation upstream guarantees exactly one of
       purge_everything / urls / tags is set, so the `|| 0` fallback is
       a defensive guard that never fires */
    count: body.purge_everything ? null : (body.urls?.length || body.tags?.length || 0),
  });
}

/**
 * Global daily budget shared by every caller.
 * @returns {Promise<{ rateLimitKey?: string, currentCount?: number, error?: Response }>}
 */
async function readGlobalBudget(env) {
  const rateLimitKey = `purge:count:${today()}`;
  const currentCount = parseInt(await env.RATE_KV.get(rateLimitKey) || "0", 10);
  if (currentCount < MAX_PURGES_PER_DAY) return { rateLimitKey, currentCount };
  return {
    error: legacyErrorJson(
      429,
      `Rate limit exceeded: max ${MAX_PURGES_PER_DAY} purges per day`,
      { limit: MAX_PURGES_PER_DAY, retryAfter: 86400 }
    ),
  };
}

/** Auth, required env, and the global budget, in that order. */
async function preflight(request, env) {
  const principal = await authenticatePurge(request, env);
  if (!principal) return { error: legacyErrorJson(401, "Unauthorized") };
  if (!env.CLOUDFLARE_ZONE_ID || !env.CLOUDFLARE_API_TOKEN) {
    return { error: legacyErrorJson(500, "Server misconfigured: missing CLOUDFLARE_ZONE_ID or CLOUDFLARE_API_TOKEN") };
  }
  const budget = await readGlobalBudget(env);
  return budget.error ? budget : { principal, ...budget };
}

async function readJson(request) {
  try {
    return { body: await request.json() };
  } catch {
    return { error: legacyErrorJson(400, "Invalid JSON body") };
  }
}

export async function onRequestPost(context) {
  const { env, request } = context;

  const pre = await preflight(request, env);
  if (pre.error) return pre.error;
  const { body, error: bodyError } = await readJson(request);
  if (bodyError) return bodyError;

  const { payload: cfPayload, error } = buildPayload(body);
  if (error) return error;
  const denied = await authorizeTenantPurge(env, pre.principal, cfPayload);
  if (denied) return denied;

  const { cfResult, error: cfError } = await callCloudflare(env, cfPayload);
  if (cfError) return cfError;
  if (cfResult.success) await recordSuccess(env, request, body, pre.rateLimitKey, pre.currentCount);
  return purgeResponse(body, cfResult, pre.currentCount);
}

function purgeResponse(body, cfResult, currentCount) {
  return new Response(
    JSON.stringify({
      success: cfResult.success,
      purged: body.purge_everything ? "everything" : (body.urls || body.tags),
      remaining_today: cfResult.success
        ? MAX_PURGES_PER_DAY - (currentCount + 1)
        : MAX_PURGES_PER_DAY - currentCount,
      cloudflare: cfResult,
    }, null, 2),
    { status: cfResult.success ? 200 : 502, headers: CORS_HEADERS }
  );
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS_HEADERS,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, x-api-key",
      "Access-Control-Max-Age": "86400",
    },
  });
}
