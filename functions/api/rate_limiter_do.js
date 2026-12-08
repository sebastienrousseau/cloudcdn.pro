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
 * (check-and-count), `POST /increment-many` (several windows for one key,
 * charged atomically, for `checkRateLimits`) and `POST /peek` (read-only,
 * for `peekRateLimit`).
 * A DO Worker deployed before `/peek` existed answers it 404, and
 * `peekRateLimit` then falls back to the KV counter, so redeploy
 * `workers/rate-limiter` to get the atomic read.
 */

const MAX_TIERS = 8;
const ALARM_SLACK_MS = 1000;

const json = (body, status = 200) => Response.json(body, { status });

/** Window for `limit`/`windowMs`, rolled over when expired. */
function currentWindow(stored, now, windowMs) {
  const live = stored && now - stored.start < windowMs;
  return live ? { start: stored.start, count: stored.count, windowMs } : { start: now, count: 0, windowMs };
}

function verdict(win, limit) {
  return {
    limit,
    remaining: Math.max(limit - win.count, 0),
    resetAt: Math.floor((win.start + win.windowMs) / 1000),
  };
}

// Returns { limit, windowMs } or { error: Response }.
function parseLimits(body) {
  const limit = Number.isFinite(body?.limit) ? body.limit : 0;
  const windowMs = Number.isFinite(body?.windowSeconds) ? body.windowSeconds * 1000 : 0;
  if (limit <= 0 || windowMs <= 0) {
    return { error: json({ error: 'limit and windowSeconds must be positive' }, 400) };
  }
  return { limit, windowMs };
}

function parseTier(t) {
  const ok = t && typeof t.name === 'string' && /^[a-z0-9_-]{1,32}$/i.test(t.name)
    && Number.isFinite(t.limit) && t.limit > 0
    && Number.isFinite(t.windowSeconds) && t.windowSeconds > 0;
  return ok ? { name: t.name, limit: t.limit, windowMs: t.windowSeconds * 1000 } : null;
}

function parseTiers(body) {
  const raw = body?.tiers;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_TIERS) return null;
  const tiers = raw.map(parseTier);
  return tiers.includes(null) ? null : tiers;
}

async function readJson(request) {
  try {
    return { body: await request.json() };
  } catch {
    return { error: json({ error: 'invalid body' }, 400) };
  }
}

export class RateLimiterDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const { pathname } = new URL(request.url);
    const route = request.method === 'POST' ? ROUTES[pathname] : undefined;
    if (!route) return new Response('not found', { status: 404 });
    const { body, error } = await readJson(request);
    if (error) return error;
    return route.call(this, body);
  }

  // Read-only view of the counter: lets a caller ask "is this key locked?"
  // without spending an attempt (password login checks the per-account
  // failure lockout before it verifies the password).
  peek(body) {
    const parsed = parseLimits(body);
    if (parsed.error) return parsed.error;
    const { limit, windowMs } = parsed;
    return this.state.blockConcurrencyWhile(async () => {
      const win = currentWindow(await this.state.storage.get('window'), Date.now(), windowMs);
      return json({ allowed: win.count < limit, ...verdict(win, limit), count: win.count });
    });
  }

  // Single window, stored under 'window' (one DO instance per key).
  increment(body) {
    const parsed = parseLimits(body);
    if (parsed.error) return parsed.error;
    const { limit, windowMs } = parsed;
    // blockConcurrencyWhile serialises this entire decision against any other
    // concurrent fetch on the same DO instance — the atomicity primitive.
    return this.state.blockConcurrencyWhile(async () => {
      const win = currentWindow(await this.state.storage.get('window'), Date.now(), windowMs);
      if (win.count >= limit) return json({ allowed: false, ...verdict(win, limit) });
      const opened = win.count === 0;
      win.count += 1;
      await this.state.storage.put('window', win);
      // Self-clean once the window ends. Armed when a window opens only:
      // re-arming on every request was a storage write per call.
      if (opened) await this.state.storage.setAlarm(win.start + windowMs + ALARM_SLACK_MS);
      return json({ allowed: true, ...verdict(win, limit) });
    });
  }

  // Several windows for one key (e.g. per-minute, per-hour, per-day for
  // one IP) decided atomically in one call. All tiers are checked before
  // any is charged, so a denied request never spends another tier.
  incrementMany(body) {
    const tiers = parseTiers(body);
    if (!tiers) return json({ error: `tiers must be 1-${MAX_TIERS} of {name, limit, windowSeconds}` }, 400);
    return this.state.blockConcurrencyWhile(() => this.chargeTiers(tiers));
  }

  async chargeTiers(tiers) {
    const now = Date.now();
    const wins = await Promise.all(
      tiers.map(async (t) => currentWindow(await this.state.storage.get(`w:${t.name}`), now, t.windowMs)),
    );
    const denied = tiers.findIndex((t, i) => wins[i].count >= t.limit);
    if (denied !== -1) {
      return json({ allowed: false, tier: tiers[denied].name, ...verdict(wins[denied], tiers[denied].limit) });
    }
    const opened = wins.filter((w) => w.count === 0);
    for (const w of wins) w.count += 1;
    await this.state.storage.put(Object.fromEntries(tiers.map((t, i) => [`w:${t.name}`, wins[i]])));
    if (opened.length > 0) await this.armAlarm(Math.min(...opened.map((w) => w.start + w.windowMs)));
    const tightest = tiers.map((t, i) => verdict(wins[i], t.limit)).sort((a, b) => a.remaining - b.remaining)[0];
    return json({ allowed: true, ...tightest });
  }

  async armAlarm(windowEnd) {
    const at = windowEnd + ALARM_SLACK_MS;
    const current = await this.state.storage.getAlarm();
    if (current === null || current === undefined || current > at) await this.state.storage.setAlarm(at);
  }

  async alarm() {
    // Drop every expired window, then re-arm for the next one to end, so
    // the namespace never grows and reads never pay for stale rows.
    const now = Date.now();
    const expired = [];
    let next = Infinity;
    for (const [key, win] of await this.state.storage.list()) {
      const end = win.start + (win.windowMs ?? 0);
      if (end <= now) expired.push(key);
      else next = Math.min(next, end);
    }
    if (expired.length > 0) await this.state.storage.delete(expired);
    if (next !== Infinity) await this.state.storage.setAlarm(next + ALARM_SLACK_MS);
  }
}

const ROUTES = {
  '/increment': RateLimiterDO.prototype.increment,
  '/increment-many': RateLimiterDO.prototype.incrementMany,
  '/peek': RateLimiterDO.prototype.peek,
};
