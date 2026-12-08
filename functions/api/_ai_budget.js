// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// ── Workers AI quota guard ──
// Workers AI free tier ≈ 10k neurons/day. When exhausted, calls throw 429-style
// errors. We track usage per UTC day and trip a short-lived circuit
// breaker so downstream requests can switch to a degraded path immediately
// without re-issuing failing AI calls.
//
// Counter store. With a USAGE_METER binding the daily counter lives in a
// UsageMeterDO instance named `ai-neurons:<YYYY-MM-DD>` and every charge
// is one atomic addIfBelow (no lost updates, never past capacity). The
// KV read-modify-write is only the fallback when that binding is absent.
//
// Failure policy: fail closed. A counter we cannot read reports the
// budget exhausted (callers serve their degraded path), and a charge the
// meter refuses or cannot record trips the breaker. With no binding at
// all (local dev) the budget stays open.
//
// Re-exported from _shared.js, which is where callers import it from.

import { log } from './_shared.js';
import { addUsageIfBelow, readUsage } from './usage_meter_do.js';

// Approximated per-call costs (neurons). Real costs vary by token count;
// these are conservative averages chosen to avoid under-counting bursts.
export const AI_COST = {
  embed_bge_base: 0.05,
  llama_8b_fast: 6,
};

const AI_DAILY_BUDGET_DEFAULT = 9000;
const AI_CB_TTL_SEC_DEFAULT = 60;

function utcDay() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function aiBudgetKeys() {
  const day = utcDay();
  return { usageKey: `ai:neurons:${day}`, breakerKey: 'ai:cb:open', meterName: `ai-neurons:${day}` };
}

function positiveIntEnv(raw, fallback) {
  const n = raw ? parseInt(raw, 10) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function aiBudgetCapacity(env) {
  return positiveIntEnv(env?.AI_DAILY_BUDGET, AI_DAILY_BUDGET_DEFAULT);
}

function aiBudgetBreakerTtl(env) {
  return positiveIntEnv(env?.AI_CB_TTL_SEC, AI_CB_TTL_SEC_DEFAULT);
}

async function readUsed(env, kv, keys) {
  if (env.USAGE_METER) {
    const snap = await readUsage(env, keys.meterName);
    if (!snap) throw new Error('usage meter unavailable');
    return Number(snap.units) || 0;
  }
  return kv ? parseFloat(await kv.get(keys.usageKey)) || 0 : 0;
}

async function readBreaker(kv, keys) {
  return kv ? (await kv.get(keys.breakerKey)) === '1' : false;
}

/**
 * Returns current quota state without mutating it.
 * Cheap enough to call on every AI-dependent request.
 */
export async function aiBudgetState(env) {
  const kv = env?.RATE_KV;
  const capacity = aiBudgetCapacity(env);
  if (!kv && !env?.USAGE_METER) return { used: 0, capacity, circuitOpen: false, exhausted: false };
  const keys = aiBudgetKeys();
  try {
    const [used, circuitOpen] = await Promise.all([readUsed(env, kv, keys), readBreaker(kv, keys)]);
    return { used, capacity, circuitOpen, exhausted: circuitOpen || used >= capacity };
  } catch {
    // Store transient: we cannot tell how much budget is left, so treat
    // it as spent rather than let AI calls run unmetered.
    return { used: 0, capacity, circuitOpen: false, exhausted: true, unavailable: true };
  }
}

async function chargeViaMeter(env, neurons) {
  const { meterName } = aiBudgetKeys();
  let result = null;
  try {
    result = await addUsageIfBelow(env, meterName, neurons, aiBudgetCapacity(env));
  } catch { /* meter unreachable — handled below */ }
  if (!result) return aiBudgetTrip(env, 'meter_unavailable');
  if (!result.accepted) return aiBudgetTrip(env, 'budget_exhausted');
}

async function chargeViaKv(kv, neurons) {
  const { usageKey } = aiBudgetKeys();
  try {
    const prior = parseFloat(await kv.get(usageKey)) || 0;
    // 2-day TTL handles cross-day requests in flight at midnight UTC.
    await kv.put(usageKey, String(prior + neurons), { expirationTtl: 86400 * 2 });
  } catch { /* swallow */ }
}

/**
 * Charge neurons against today's budget. Never throws: callers await it
 * after a successful AI call. Through the meter the add is atomic and
 * refused past capacity; a refused or failed charge trips the breaker.
 */
export async function aiBudgetCharge(env, neurons) {
  if (!(neurons > 0)) return;
  if (env?.USAGE_METER) {
    await chargeViaMeter(env, neurons);
    return;
  }
  if (env?.RATE_KV) await chargeViaKv(env.RATE_KV, neurons);
}

/**
 * Open the circuit so subsequent requests in the next window skip the AI
 * call entirely. Called when a request observes a quota error directly.
 */
export async function aiBudgetTrip(env, reason = 'quota') {
  const kv = env?.RATE_KV;
  if (!kv) return;
  const { breakerKey } = aiBudgetKeys();
  try {
    await kv.put(breakerKey, '1', { expirationTtl: aiBudgetBreakerTtl(env) });
  } catch { /* swallow */ }
  log.warn('ai_circuit_open', 'Workers AI circuit breaker tripped', { reason });
}

/**
 * Heuristically detect Workers AI quota / capacity errors so we can trip the
 * breaker on them specifically rather than on every transient failure.
 *
 * Workers AI surfaces quota issues through several shapes: thrown Errors with
 * status 429, AiError instances with codes 3040/7006/9001, or messages
 * containing "capacity", "quota", "rate", or "too many".
 */
const QUOTA_STATUSES = new Set([429, '429', 3040, 7006, 9001]);
const QUOTA_PHRASES = ['quota', 'capacity', 'too many', 'rate limit', 'exceeded'];

export function isAiQuotaError(err) {
  if (!err) return false;
  const status = err.status ?? err.statusCode ?? err.code;
  if (QUOTA_STATUSES.has(status)) return true;
  const msg = String(err.message || err).toLowerCase();
  return QUOTA_PHRASES.some((phrase) => msg.includes(phrase));
}
