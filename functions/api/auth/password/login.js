// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * POST /api/auth/password/login
 *
 * Email + password login. Verifies via the auth-hasher Worker. Same
 * brute-force protection as the dashboard password gate
 * (5 attempts per IP per 15 min via the existing checkRateLimit helper),
 * plus a per-account lockout (5 failures per email per 15 min) that is
 * checked BEFORE the password, so a locked account refuses even the
 * correct password until the window passes.
 *
 * Request body:
 *   { email: string, password: string }
 *
 * Response 200:
 *   { user: {…}, account: {…}, session: { expiresAt } }
 *   Set-Cookie: __Host-cdn_session=…
 *
 * Error codes:
 *   400 invalid_input
 *   401 invalid_credentials
 *   429 rate_limited
 *   503 infra_missing | rate_limit_unavailable (limiter store down)
 */

import { checkRateLimit, peekRateLimit } from "../../_shared.js";
import {
  hasAccountsDB, getDB, verifyPassword, mintSession,
  sessionCookieHeader, loggedInIndicatorCookie, auditEvent,
  authRateLimit, limiterUnavailable,
  LOGIN_RATE_LIMIT, LOGIN_RATE_WINDOW, AUTH_CORS, jsonError,
} from "../_lib.js";

// Per-email failure lockout — defends against distributed credential
// stuffing where a botnet spreads attempts across many IPs (each staying
// under the per-IP cap). Independent of source IP.
const ACCOUNT_FAIL_LIMIT = 5;
const ACCOUNT_FAIL_WINDOW = 15 * 60;

// Static hash for the unknown-user timing equaliser. We never accept it
// as valid; it only burns comparable CPU so timing doesn't leak existence.
const DUMMY_HASH = "$argon2id$v=19$m=65536,t=3,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { ...AUTH_CORS, "Access-Control-Max-Age": "86400" } });
}

function clientIp(request) {
  return request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || null;
}

async function ipLimited(env, ip) {
  if (!ip) return null;
  return authRateLimit(env, `login:${ip}`, LOGIN_RATE_LIMIT, LOGIN_RATE_WINDOW,
    "Too many login attempts. Try again in 15 minutes.");
}

// Lockout BEFORE the password check: while the account is locked, even
// the correct password is refused (and no hash is verified). Fails
// closed: a lockout we cannot read is treated as unavailable.
async function accountLocked(env, email) {
  const lock = await peekRateLimit(env, `login-fail:${email}`, ACCOUNT_FAIL_LIMIT, ACCOUNT_FAIL_WINDOW, { failClosed: true });
  if (lock.allowed) return null;
  return lock.unavailable ? limiterUnavailable() : lockedResponse();
}

// Same 429 shape as the per-IP limit, and the same body whether the
// password would have been right or wrong: a locked account leaks
// nothing about the guess.
function lockedResponse() {
  return jsonError(429, "rate_limited", "Too many failed login attempts for this account. Try again in 15 minutes.", {
    retryAfter: ACCOUNT_FAIL_WINDOW,
  });
}

async function readCredentials(request) {
  let body;
  try { body = await request.json(); }
  catch { return { error: jsonError(400, "invalid_input", "Request body must be JSON.") }; }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return { error: jsonError(400, "invalid_input", "Email and password required.") };
  return { email, password };
}

async function findUser(db, email) {
  return db
    .prepare(
      `SELECT u.id AS user_id, u.email, u.name, u.email_verified_at,
              pc.hashed_password
       FROM users u
       JOIN password_credentials pc ON pc.user_id = u.id
       WHERE lower(u.email) = lower(?1) AND u.deleted_at IS NULL`
    )
    .bind(email).first();
}

// Wrong password: count the failure against the email. Successful logins
// never increment, so a user who fat-fingers a few times then succeeds
// is not locked out.
async function failedLogin(env, request, row, email) {
  const emailRl = await checkRateLimit(env, `login-fail:${email}`, ACCOUNT_FAIL_LIMIT, ACCOUNT_FAIL_WINDOW);
  await auditEvent(env, {
    userId: row.user_id, action: "user.login.fail", request,
    meta: { failedAttemptsInWindow: emailRl.limit ? (emailRl.limit - (emailRl.remaining ?? 0)) : null },
  });
  if (!emailRl.allowed) return lockedResponse();
  return jsonError(401, "invalid_credentials", "Email or password incorrect.");
}

async function successResponse(env, request, row, ip) {
  const db = getDB(env);
  // Pick the account the user owns (Phase 0 = exactly one per user).
  const accountRow = await db
    .prepare(`SELECT id, name, plan, monthly_cap_usd FROM accounts WHERE owner_user_id = ?1 AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`)
    .bind(row.user_id).first();
  const accountId = accountRow?.id || null;

  const userAgent = (request.headers.get("user-agent") || "").slice(0, 256);
  const { token, expiresAt } = await mintSession(env, { userId: row.user_id, accountId, ip, userAgent });

  /* v8 ignore next 2 — best-effort last_login_at bump; the catch is
     defensive against transient D1 errors and isn't worth a dedicated
     test (failure mode is "we don't update a timestamp"). */
  await db.prepare(`UPDATE users SET last_login_at = ?1 WHERE id = ?2`)
    .bind(Math.floor(Date.now() / 1000), row.user_id).run().catch(() => {});

  await auditEvent(env, { accountId, userId: row.user_id, action: "user.login", request });

  const res = new Response(JSON.stringify({
    user: { id: row.user_id, email: row.email, name: row.name, emailVerifiedAt: row.email_verified_at },
    account: accountRow ? { id: accountRow.id, name: accountRow.name, plan: accountRow.plan, monthlyCapUsd: accountRow.monthly_cap_usd } : null,
    session: { expiresAt },
  }), {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...AUTH_CORS },
  });
  res.headers.append("Set-Cookie", sessionCookieHeader(token, expiresAt));
  res.headers.append("Set-Cookie", loggedInIndicatorCookie(expiresAt));
  return res;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const ip = clientIp(request);

  if (!hasAccountsDB(env) || !env.AUTH_HASHER) {
    return jsonError(503, "infra_missing", "Auth bindings not configured.");
  }

  const limited = await ipLimited(env, ip);
  if (limited) return limited;

  const creds = await readCredentials(request);
  if (creds.error) return creds.error;
  const { email, password } = creds;

  const locked = await accountLocked(env, email);
  if (locked) return locked;

  const row = await findUser(getDB(env), email);
  if (!row) {
    try { await verifyPassword(env, password, DUMMY_HASH); } catch { /* timing equaliser only; result is irrelevant */ }
    return jsonError(401, "invalid_credentials", "Email or password incorrect.");
  }

  if (!(await verifyPassword(env, password, row.hashed_password))) {
    return failedLogin(env, request, row, email);
  }
  return successResponse(env, request, row, ip);
}
