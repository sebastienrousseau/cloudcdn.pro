// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// ── Rate Limiting ──
//
// Two backends, picked at runtime:
//
//   1. Durable Object (preferred) — atomic increment-if-below via
//      blockConcurrencyWhile. Bind a `RATE_LIMITER` DO namespace
//      (see functions/api/rate_limiter_do.js) to get this path.
//
//   2. KV fallback — read-then-write, NOT atomic. Under burst concurrency
//      bursts can exceed the limit by a small multiple. Kept as the default
//      so existing deployments continue to work without a DO migration.
//
// Both backends return the same shape: { allowed, limit, remaining, resetAt? }.
//
// Failure policy. By default a store error lets the request through (a
// brief lapse in enforcement beats a hard outage for cheap endpoints).
// Security-sensitive callers (login, OTP, sign-up, passkey begin, AI)
// pass { failClosed: true } and get { allowed: false, unavailable: true }
// when no store can answer, which they turn into a 503. With NO binding
// configured at all (wrangler pages dev, unit tests) both modes stay
// permissive, except under STRICT_AUTH, where failClosed refuses too.
//
// Callers may pass either an env object (preferred — enables DO detection) or
// a bare KV namespace (legacy signature, retained for backwards compatibility
// in tests). The helper sniffs the shape and dispatches accordingly.
//
// Re-exported from _shared.js, which is where callers import it from.

import { strictAuth } from './_shared.js';

const OPEN = Object.freeze({ allowed: true });
const UNAVAILABLE = Object.freeze({ allowed: false, unavailable: true });

function looksLikeKv(x) {
  return !!x && typeof x.get === 'function' && typeof x.put === 'function';
}

function hasDo(env) {
  return !!env.RATE_LIMITER && typeof env.RATE_LIMITER.idFromName === 'function';
}

// What to answer when no store could decide.
function storeDown(failClosed) {
  return failClosed ? { ...UNAVAILABLE } : { ...OPEN };
}

// No limiter binding at all: local dev / tests stay permissive unless
// STRICT_AUTH says this is a deployment that must enforce.
function noBindings(env, failClosed) {
  return storeDown(failClosed && strictAuth(env));
}

// POST to the per-key DO. Returns the parsed body, or null when the DO
// is unavailable or answers non-2xx (the caller then falls back to KV).
async function callDo(env, path, key, limit, windowSeconds) {
  try {
    const stub = env.RATE_LIMITER.get(env.RATE_LIMITER.idFromName(key));
    const res = await stub.fetch(`https://rate-limiter.internal${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ limit, windowSeconds }),
    });
    return res.ok ? await res.json() : null;
  } catch { return null; /* DO unavailable — fall through */ }
}

// Shared dispatch for check (/increment) and peek (/peek): DO first,
// then the KV implementation, with the failure policy above.
async function viaStores(env, { path, kvFn, key, limit, windowSeconds, failClosed }) {
  if (!hasDo(env) && !env.RATE_KV) return noBindings(env, failClosed);
  if (hasDo(env)) {
    const viaDo = await callDo(env, path, key, limit, windowSeconds);
    if (viaDo) return viaDo;
  }
  return kvFn(env.RATE_KV, key, limit, windowSeconds, failClosed);
}

export async function checkRateLimit(envOrKv, key, limit, windowSeconds, { failClosed = false } = {}) {
  // Permissive when nothing is wired up — keeps local dev painless.
  if (!envOrKv) return { ...OPEN };

  // Legacy signature: caller passed a KV namespace directly.
  if (looksLikeKv(envOrKv)) {
    return checkRateLimitKv(envOrKv, key, limit, windowSeconds, failClosed);
  }

  return viaStores(envOrKv, { path: '/increment', kvFn: checkRateLimitKv, key, limit, windowSeconds, failClosed });
}

/**
 * Several windows for one key (e.g. per-minute, per-hour and per-day for
 * one IP): { allowed, limit, remaining, resetAt, tier? }, with `tier`
 * naming the window that denied. With the Durable Object this is one
 * atomic call that charges no tier when any is exhausted. Without it, or
 * when the DO is an older deploy without /increment-many, each tier is
 * checked in turn under `<key>:<tier name>`.
 *
 * @param {object} env
 * @param {string} key
 * @param {{ name: string, limit: number, windowSeconds: number }[]} tiers
 * @param {{ failClosed?: boolean }} [opts]
 */
export async function checkRateLimits(env, key, tiers, { failClosed = false } = {}) {
  if (env && hasDo(env)) {
    const viaDo = await callDoMany(env, key, tiers);
    if (viaDo) return viaDo;
  }
  let tightest = { ...OPEN };
  for (const t of tiers) {
    const rl = await checkRateLimit(env, `${key}:${t.name}`, t.limit, t.windowSeconds, { failClosed });
    if (!rl.allowed) return { ...rl, tier: t.name };
    if (tightest.remaining === undefined || rl.remaining < tightest.remaining) tightest = rl;
  }
  return tightest;
}

async function callDoMany(env, key, tiers) {
  try {
    const stub = env.RATE_LIMITER.get(env.RATE_LIMITER.idFromName(key));
    const res = await stub.fetch('https://rate-limiter.internal/increment-many', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tiers }),
    });
    return res.ok ? await res.json() : null;
  } catch { return null; /* DO unavailable — fall back per tier */ }
}

/**
 * Read a counter without spending from it: { allowed, limit, remaining }.
 * `allowed: false` means the key is already at its limit (locked). Used
 * to refuse a locked account BEFORE checking its password, so a correct
 * guess cannot slip through a lockout. Same { failClosed } policy as
 * checkRateLimit.
 */
export async function peekRateLimit(env, key, limit, windowSeconds, { failClosed = false } = {}) {
  if (!env) return { ...OPEN };
  return viaStores(env, { path: '/peek', kvFn: peekRateLimitKv, key, limit, windowSeconds, failClosed });
}

async function peekRateLimitKv(kv, key, limit, _windowSeconds, failClosed) {
  if (!kv) return storeDown(failClosed);
  try {
    const count = parseInt(await kv.get(key) || '0', 10);
    return { allowed: count < limit, limit, remaining: Math.max(limit - count, 0) };
  } catch {
    return storeDown(failClosed);
  }
}

async function checkRateLimitKv(kv, key, limit, windowSeconds, failClosed) {
  // Only reached without KV when a DO is bound but failed.
  if (!kv) return storeDown(failClosed);
  // KV failures (most commonly: free-tier daily put-quota exhaustion)
  // fail open by default, so cheap endpoints don't 5xx; failClosed
  // callers get `unavailable` instead. The Durable Object limiter
  // (RATE_LIMITER binding) avoids this class of failure entirely.
  try {
    const count = parseInt(await kv.get(key) || '0', 10);
    if (count >= limit) return { allowed: false, limit, remaining: 0 };
    await kv.put(key, String(count + 1), { expirationTtl: windowSeconds });
    return { allowed: true, limit, remaining: limit - count - 1 };
  } catch {
    return storeDown(failClosed);
  }
}
