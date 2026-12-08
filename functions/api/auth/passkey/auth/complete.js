// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * POST /api/auth/passkey/auth/complete
 *
 * Completes a WebAuthn authentication ceremony. Verifies the assertion
 * against the stored public key, bumps sign_count, mints a session.
 *
 * Request body (from navigator.credentials.get()):
 *   {
 *     credentialId,        // base64url
 *     challenge,           // signed challenge token from /auth/begin
 *     authenticatorData,   // base64url
 *     signature,           // base64url
 *     clientDataJSON,      // base64url
 *   }
 *
 * Response 200: { user, account, session, verification }
 *   Set-Cookie: __Host-cdn_session=…
 *
 * On verification failure: 401 invalid_assertion.
 */

import {
  hasAccountsDB, getDB, mintSession,
  sessionCookieHeader, loggedInIndicatorCookie,
  auditEvent, AUTH_CORS, jsonError,
} from "../../_lib.js";
import {
  challengeSecret, verifyChallenge, CHALLENGE_TYPE_AUTH,
  expectedOrigin, rpId, getPasskeyByCredentialId, bumpPasskeyUsage,
} from "../_lib.js";
import { verifyPasskeyLogin } from "../../../_webauthn.js";

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { ...AUTH_CORS, "Access-Control-Max-Age": "86400" } });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const ip = request.headers.get("cf-connecting-ip") || null;

  if (!hasAccountsDB(env)) return jsonError(503, "infra_missing", "Auth bindings not configured.");

  let body;
  try { body = await request.json(); }
  catch { return jsonError(400, "invalid_input", "Request body must be JSON."); }

  const credentialId = body?.response?.id;
  if (!credentialId || !body.response.response) {
    return jsonError(400, "invalid_input", "response (the PublicKeyCredential JSON) is required.");
  }

  const cred = await getPasskeyByCredentialId(env, credentialId);
  if (!cred) return jsonError(401, "unknown_credential", "Passkey not recognised.");

  // Signature, rpId hash, origin, user presence, a challenge we signed,
  // and a counter that never goes backwards.
  const result = await verifyPasskeyLogin({
    response: body.response, origin: expectedOrigin(request), rpId: rpId(request),
    isChallengeValid: (c) => verifyChallenge(challengeSecret(env), c, CHALLENGE_TYPE_AUTH),
    stored: { publicKeyB64: cred.publicKey, counter: cred.signCount },
  });
  if (!result.ok) return jsonError(401, "invalid_assertion", result.reason);
  const verifyMode = "verified";

  const usage = await bumpPasskeyUsage(env, credentialId, result.newCounter);

  // Find the user's primary account (Phase 0: exactly one per user).
  const db = getDB(env);
  const accountRow = await db
    .prepare(`SELECT id, name, plan, monthly_cap_usd FROM accounts WHERE owner_user_id = ?1 AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`)
    .bind(cred.userId).first();
  const accountId = accountRow?.id || null;

  const userAgent = (request.headers.get("user-agent") || "").slice(0, 256);
  const { token, expiresAt } = await mintSession(env, { userId: cred.userId, accountId, ip, userAgent });

  /* v8 ignore next 2 — best-effort last_login_at bump; the catch is
     defensive against transient D1 errors. */
  await db.prepare(`UPDATE users SET last_login_at = ?1 WHERE id = ?2`)
    .bind(Math.floor(Date.now() / 1000), cred.userId).run().catch(() => {});

  await auditEvent(env, { accountId, userId: cred.userId, action: "user.login", request, meta: { via: "passkey", verification: verifyMode } });

  const responseHeaders = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store", ...AUTH_CORS });
  responseHeaders.append("Set-Cookie", sessionCookieHeader(token, expiresAt));
  responseHeaders.append("Set-Cookie", loggedInIndicatorCookie(expiresAt));
  responseHeaders.set("X-Passkey-Verification", verifyMode);
  if (!usage.ok) responseHeaders.set("X-Passkey-Counter-Save", `failed: ${usage.error}`);

  return new Response(JSON.stringify({
    user: cred.user,
    account: accountRow ? { id: accountRow.id, name: accountRow.name, plan: accountRow.plan, monthlyCapUsd: accountRow.monthly_cap_usd } : null,
    session: { expiresAt },
    verification: verifyMode,
  }), { status: 200, headers: responseHeaders });
}
