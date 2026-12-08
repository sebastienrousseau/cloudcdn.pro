// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * POST /api/logs/ticket — a single-use, 60-second ticket for opening
 * /api/logs/tail?ticket=<t> from a client that cannot send the session
 * cookie on a WebSocket. Needs the session cookie; refused from other
 * origins so a third-party page cannot mint one with the visitor's
 * cookie.
 *
 *   curl -s -X POST -b "__Host-cdn_session=$TOKEN" https://cloudcdn.pro/api/logs/ticket
 *   websocat "wss://cloudcdn.pro/api/logs/tail?ticket=<ticket>"
 */

import { hasAccountsDB, getCurrentSession, AUTH_CORS, jsonError } from "../auth/_lib.js";
import { checkRateLimit } from "../_shared.js";
import { issueTailTicket, originAllowed } from "./tail.js";

export async function onRequestPost({ request, env }) {
  if (!hasAccountsDB(env) || !env.RATE_KV) return jsonError(503, "infra_missing", "Auth bindings not configured.");
  if (!originAllowed(request)) return jsonError(403, "origin_not_allowed", "Tickets are issued only to cloudcdn.pro.");
  const current = await getCurrentSession(env, request);
  if (!current) return jsonError(401, "unauthenticated", "Sign in first.");
  // Each ticket is a KV put and delete; KV writes have a daily quota.
  const rl = await checkRateLimit(env, `rl:logs-ticket:${current.user.id}`, 10, 60, { failClosed: true });
  if (!rl.allowed) {
    return rl.unavailable
      ? jsonError(503, "rate_limit_unavailable", "Try again shortly.")
      : jsonError(429, "rate_limited", "At most 10 tickets a minute. Wait and retry.");
  }
  const body = await issueTailTicket(env, current.session.tokenHash);
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { ...AUTH_CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
