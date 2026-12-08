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
// Callers may pass either an env object (preferred — enables DO detection) or
// a bare KV namespace (legacy signature, retained for backwards compatibility
// in tests). The helper sniffs the shape and dispatches accordingly.
//
// Re-exported from _shared.js, which is where callers import it from.

function looksLikeKv(x) {
  return !!x && typeof x.get === 'function' && typeof x.put === 'function';
}

function hasDo(env) {
  return !!env.RATE_LIMITER && typeof env.RATE_LIMITER.idFromName === 'function';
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

export async function checkRateLimit(envOrKv, key, limit, windowSeconds) {
  // Permissive when nothing is wired up — keeps local dev painless.
  if (!envOrKv) return { allowed: true };

  // Legacy signature: caller passed a KV namespace directly.
  if (looksLikeKv(envOrKv)) {
    return checkRateLimitKv(envOrKv, key, limit, windowSeconds);
  }

  // Modern signature: caller passed env. Prefer the DO when available.
  if (hasDo(envOrKv)) {
    const viaDo = await callDo(envOrKv, '/increment', key, limit, windowSeconds);
    if (viaDo) return viaDo;
  }

  return checkRateLimitKv(envOrKv.RATE_KV, key, limit, windowSeconds);
}

/**
 * Read a counter without spending from it: { allowed, limit, remaining }.
 * `allowed: false` means the key is already at its limit (locked). Used
 * to refuse a locked account BEFORE checking its password, so a correct
 * guess cannot slip through a lockout.
 */
export async function peekRateLimit(env, key, limit, windowSeconds) {
  if (!env) return { allowed: true };
  if (hasDo(env)) {
    const viaDo = await callDo(env, '/peek', key, limit, windowSeconds);
    if (viaDo) return viaDo;
  }
  return peekRateLimitKv(env.RATE_KV, key, limit);
}

async function peekRateLimitKv(kv, key, limit) {
  if (!kv) return { allowed: true };
  try {
    const count = parseInt(await kv.get(key) || '0', 10);
    return { allowed: count < limit, limit, remaining: Math.max(limit - count, 0) };
  } catch {
    return { allowed: true };
  }
}

async function checkRateLimitKv(kv, key, limit, windowSeconds) {
  if (!kv) return { allowed: true };
  // KV failures (most commonly: free-tier daily put-quota exhaustion) must
  // not 5xx user requests. Fail open — the worst case is a brief lapse in
  // rate-limit enforcement, which is strictly preferable to a hard outage.
  // The Durable Object limiter (RATE_LIMITER binding) avoids this class of
  // failure entirely; activate it in wrangler.toml when quota becomes a
  // real concern.
  try {
    const count = parseInt(await kv.get(key) || '0', 10);
    if (count >= limit) return { allowed: false, limit, remaining: 0 };
    await kv.put(key, String(count + 1), { expirationTtl: windowSeconds });
    return { allowed: true, limit, remaining: limit - count - 1 };
  } catch {
    return { allowed: true };
  }
}
