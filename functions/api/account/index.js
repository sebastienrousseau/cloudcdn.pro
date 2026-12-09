// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * DELETE /api/account  — delete the signed-in user and the accounts
 * they own, with every linked row (`_erase.js`).
 *
 * Body: { "confirm": "<the account's email address>" }. Typing the
 * address guards against a stray click; the session cookie is
 * SameSite=Lax, so another site cannot send this DELETE with it.
 *
 * Refuses with 409 while an owned account has other members, since
 * deleting it would remove their access too.
 */

import {
  hasAccountsDB, getDB, getCurrentSession,
  clearedSessionCookieHeader, clearedLoggedInIndicatorCookie,
  AUTH_CORS, jsonError, authJson,
} from "../auth/_lib.js";
import { eraseUser, otherMemberCount, ownedAccountIds } from "../auth/_erase.js";
import { currentBillingPeriod } from "./_quota.js";

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: { ...AUTH_CORS, "Access-Control-Allow-Methods": "DELETE, OPTIONS", "Access-Control-Max-Age": "86400" },
  });
}

async function readConfirmation(request) {
  try {
    const body = await request.json();
    return typeof body?.confirm === "string" ? body.confirm.trim() : "";
  } catch {
    return null;
  }
}

// The cached month-to-date usage figure is keyed by account id.
async function forgetUsageCache(env, accountIds) {
  if (!env.RATE_KV) return;
  const period = currentBillingPeriod();
  await Promise.all(accountIds.map((id) =>
    env.RATE_KV.delete(`usage:${id}:${period}`).catch(() => {})));
}

function deletedResponse() {
  const res = authJson({ deleted: true });
  res.headers.append("Set-Cookie", clearedSessionCookieHeader());
  res.headers.append("Set-Cookie", clearedLoggedInIndicatorCookie());
  return res;
}

export async function onRequestDelete(context) {
  const { request, env } = context;
  if (!hasAccountsDB(env)) return jsonError(503, "infra_missing", "Auth bindings not configured.");
  const current = await getCurrentSession(env, request);
  if (!current) return jsonError(401, "unauthenticated", "Sign in first.");

  const confirm = await readConfirmation(request);
  if (confirm === null) return jsonError(400, "invalid_input", "Request body must be JSON.");
  if (confirm.toLowerCase() !== String(current.user.email).toLowerCase()) {
    return jsonError(400, "confirmation_mismatch", "Type your account's email address to confirm.");
  }

  const db = getDB(env);
  const userId = current.user.id;
  try {
    if (await otherMemberCount(db, userId) > 0) {
      return jsonError(409, "account_has_members",
        "Remove the other members of your account before deleting it.");
    }
    const accountIds = await ownedAccountIds(db, userId);
    await eraseUser(db, { userId, email: current.user.email });
    await forgetUsageCache(env, accountIds);
  } catch {
    return jsonError(500, "internal", "Could not delete the account. Nothing was removed; please retry.");
  }
  return deletedResponse();
}
