// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Durable Object — atomic rate limiter.
 *
 * The legacy KV-backed rate limit (functions/api/_shared.js#checkRateLimit) is
 * read-then-write and therefore racy under burst concurrency. This DO holds
 * the counter in transactional storage and decides allow/deny inside a single
 * actor invocation, so two concurrent requests cannot both observe `count <
 * limit` and proceed past the cap.
 *
 * Wire-up — this is the part that bit us in May 2026:
 *
 * Cloudflare Pages **cannot** host a Durable Object class. Pages Functions
 * can only *bind* to a DO that's already provisioned by a separate Workers
 * project; `[[migrations]]` in a Pages `wrangler.toml` is a no-op because
 * the Pages git-integration deploy ignores it.
 *
 * The standalone Worker that hosts this class is scaffolded in
 * `workers/rate-limiter/` and re-exports `RateLimiterDO` from this file
 * (single source of truth). Activation:
 *
 *   1. `cd workers/rate-limiter && npx wrangler deploy` — one-time; runs
 *      the `v1` migration and provisions the DO namespace.
 *
 *   2. Uncomment the `[[durable_objects.bindings]]` stanza in the repo-root
 *      `wrangler.toml` (the one with `script_name = "cloudcdn-rate-limiter"`).
 *
 *   3. No code change on the Pages side. `checkRateLimit` (`_rate_limit.js`,
 *      re-exported by `_shared.js`) auto-detects `env.RATE_LIMITER` and
 *      routes through this DO when present; otherwise it falls back to the
 *      KV path, which fails open by default and closed for callers that
 *      pass `{ failClosed: true }` (auth and AI endpoints).
 *
 * The HTTP surface is internal — the DO only ever receives requests from
 * `checkRateLimit` and uses the URL path as the dispatch: `POST /increment`
 * (check-and-count) and `POST /peek` (read-only, for `peekRateLimit`).
 * A DO Worker deployed before `/peek` existed answers it 404, and
 * `peekRateLimit` then falls back to the KV counter, so redeploy
 * `workers/rate-limiter` to get the atomic read.
 */

// Returns { limit, windowMs } or { error: Response }.
async function parseLimits(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return { error: Response.json({ error: 'invalid body' }, { status: 400 }) };
  }
  const limit = Number.isFinite(body?.limit) ? body.limit : 0;
  const windowMs = Number.isFinite(body?.windowSeconds) ? body.windowSeconds * 1000 : 0;
  if (limit <= 0 || windowMs <= 0) {
    return { error: Response.json({ error: 'limit and windowSeconds must be positive' }, { status: 400 }) };
  }
  return { limit, windowMs };
}

export class RateLimiterDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const isPeek = url.pathname === '/peek';
    if ((url.pathname !== '/increment' && !isPeek) || request.method !== 'POST') {
      return new Response('not found', { status: 404 });
    }

    const parsed = await parseLimits(request);
    if (parsed.error) return parsed.error;
    const { limit, windowMs } = parsed;

    // blockConcurrencyWhile serialises this entire decision against any other
    // concurrent fetch on the same DO instance — the atomicity primitive.
    return this.state.blockConcurrencyWhile(() => (isPeek
      ? this.peek(limit, windowMs)
      : this.increment(limit, windowMs)));
  }

  async currentWindow(windowMs) {
    const now = Date.now();
    const stored = (await this.state.storage.get('window')) || null;
    // Roll the window over if we've crossed the boundary.
    const start = stored && now - stored.start < windowMs ? stored.start : now;
    const count = stored && stored.start === start ? stored.count : 0;
    return { start, count, resetAt: Math.floor((start + windowMs) / 1000) };
  }

  // Read-only view of the counter: lets a caller ask "is this key locked?"
  // without spending an attempt (password login checks the per-account
  // failure lockout before it verifies the password).
  async peek(limit, windowMs) {
    const { count, resetAt } = await this.currentWindow(windowMs);
    return Response.json({
      allowed: count < limit,
      limit,
      remaining: Math.max(limit - count, 0),
      resetAt,
      count,
    });
  }

  async increment(limit, windowMs) {
    const { start, count: priorCount, resetAt } = await this.currentWindow(windowMs);
    if (priorCount >= limit) {
      return Response.json({ allowed: false, limit, remaining: 0, resetAt });
    }

    const nextCount = priorCount + 1;
    await this.state.storage.put('window', { start, count: nextCount });
    // Self-clean: drop the row once the window expires so the namespace
    // doesn't grow unbounded over time.
    await this.state.storage.setAlarm(start + windowMs + 1000);

    return Response.json({ allowed: true, limit, remaining: limit - nextCount, resetAt });
  }

  async alarm() {
    // Window expired — drop the counter so the next request starts fresh
    // without paying a storage hit on the read path.
    await this.state.storage.delete('window');
  }
}
