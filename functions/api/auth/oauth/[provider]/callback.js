// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * GET /api/auth/oauth/<provider>/callback
 * POST /api/auth/oauth/apple/callback  (Apple uses response_mode=form_post)
 *
 * Completes the OAuth authorisation code flow. Checks the state matches
 * the browser's __Host-oauth_state cookie (constant time), consumes the
 * CSRF state, exchanges the code (+ PKCE verifier) for an access token,
 * fetches user info, find-or-creates the user + account +
 * oauth_identity in D1, mints a session cookie, and redirects:
 *   - new users  → /onboarding (with cdn_signup_reveal cookie set so
 *                   the wizard can show the freshly-minted API key)
 *   - returning  → /dashboard/
 *
 * An email match that cannot be linked safely (either side unverified)
 * answers 409 account_link_required and creates nothing.
 */

import { hasAccountsDB, AUTH_CORS, jsonError, recordSignupAttempt } from "../../_lib.js";
import {
  PROVIDERS, providerConfigured, consumeState,
  exchangeCode, fetchUserinfo, findOrCreateUserFromOAuth,
  completeCallback, buildRedirectUri,
  stateMatchesCookie, clearedStateCookieHeader,
} from "../../_oauth.js";

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { ...AUTH_CORS, "Access-Control-Max-Age": "86400" } });
}

export async function onRequestGet(context) {
  return handleCallback(context);
}

// Apple posts the callback (response_mode=form_post). Accept both.
export async function onRequestPost(context) {
  return handleCallback(context);
}

function precheck(env, provider) {
  if (env.LAUNCH_PUBLIC !== "1") {
    return jsonError(503, "launch_gated", "Sign-up is not open yet.");
  }
  if (!hasAccountsDB(env)) {
    return jsonError(503, "infra_missing", "Auth bindings not configured.");
  }
  if (!PROVIDERS[provider]) {
    return jsonError(404, "unknown_provider", `Unknown OAuth provider: ${provider}`);
  }
  if (!providerConfigured(env, provider)) {
    return jsonError(503, "provider_not_configured", `${provider} OAuth is not configured.`);
  }
  return null;
}

// Pull code+state from query (GET) OR form body (Apple POST).
async function readParams(request) {
  if (request.method !== "POST") {
    const q = new URL(request.url).searchParams;
    return { code: q.get("code"), state: q.get("state"), providerError: q.get("error") };
  }
  let form;
  /* v8 ignore next 2 — defensive parse-error catch; the Apple
     form_post path is exercised end-to-end in the test, and
     formData() rejecting on a malformed body is a Cloudflare
     runtime edge case we don't need to synthesise. */
  try { form = await request.formData(); }
  catch { return { invalid: true }; }
  return { code: form.get("code"), state: form.get("state"), providerError: form.get("error") };
}

function providerErrorRedirect(providerError) {
  // User cancelled or provider rejected. Bounce back to /sign-up
  // with a status fragment the page can surface.
  const reason = String(providerError).slice(0, 64).replace(/[^a-zA-Z0-9_]/g, "_");
  return new Response(null, {
    status: 302,
    headers: { Location: `/sign-up#oauth_error=${reason}`, "Cache-Control": "no-store" },
  });
}

// The state must come back to the browser that started the flow (cookie)
// AND be a live, single-use record for this provider (KV).
async function validState(env, request, provider, state) {
  if (!stateMatchesCookie(request, state)) return null;
  const record = await consumeState(env, state);
  if (!record || record.provider !== provider) return null;
  if (PROVIDERS[provider].pkce && !record.codeVerifier) return null;
  return record;
}

async function provision(env, provider, identity) {
  try {
    return { result: await findOrCreateUserFromOAuth(env, { provider, ...identity }) };
  } catch (err) {
    if (err && err.code === "account_link_required") {
      return { error: jsonError(409, "account_link_required",
        `An account with this email already exists. Sign in with your existing method instead; ` +
        `${provider} can only be linked automatically when both ${provider} and this account have verified the email.`) };
    }
    return { error: jsonError(500, "internal", `Account provisioning failed: ${err.message || err}`) };
  }
}

async function handshake(env, provider, { code, redirectUri, codeVerifier, nonce }) {
  try {
    const tokenResponse = await exchangeCode(env, provider, { code, redirectUri, codeVerifier });
    return { profile: await fetchUserinfo(env, provider, tokenResponse, { nonce }) };
  } catch (err) {
    return { error: jsonError(502, "provider_error", `Could not complete OAuth handshake: ${err.message || err}`) };
  }
}

// Returns { code, state } or { error: Response }.
async function readCallback(request) {
  const { code, state, providerError, invalid } = await readParams(request);
  /* v8 ignore next — see readParams. */
  if (invalid) return { error: jsonError(400, "invalid_callback", "Could not parse form data.") };
  if (providerError) return { error: providerErrorRedirect(providerError) };
  if (!code || !state) return { error: jsonError(400, "invalid_callback", "Missing code or state.") };
  return { code, state };
}

async function finish(env, { request, provider, identity, result, ip }) {
  if (result.created) {
    await recordSignupAttempt(env, { email: identity.email, ip, outcome: "success", meta: { via: `oauth:${provider}` } });
  }
  const response = await completeCallback(env, {
    request,
    provider,
    user: result.user,
    account: result.account,
    created: result.created,
    returnTo: result.created ? "/onboarding" : "/dashboard/",
  });
  response.headers.append("Set-Cookie", clearedStateCookieHeader({ crossSitePost: PROVIDERS[provider].responseMode === "form_post" }));
  return response;
}

async function handleCallback(context) {
  const { request, env, params } = context;
  const provider = (params.provider || "").toLowerCase();
  const ip = request.headers.get("cf-connecting-ip");

  const blocked = precheck(env, provider);
  if (blocked) return blocked;

  const cb = await readCallback(request);
  if (cb.error) return cb.error;

  const stateRecord = await validState(env, request, provider, cb.state);
  if (!stateRecord) {
    await recordSignupAttempt(env, { ip, outcome: "bot_detected", meta: { reason: "oauth_state_mismatch", provider } });
    return jsonError(400, "invalid_state", "CSRF state mismatch — try again from /sign-up.");
  }

  const redirectUri = buildRedirectUri(request, provider);
  const hs = await handshake(env, provider, {
    code: cb.code, redirectUri, codeVerifier: stateRecord.codeVerifier || null, nonce: stateRecord.nonce || null,
  });
  if (hs.error) return hs.error;

  const identity = PROVIDERS[provider].extract(hs.profile);
  if (!identity.email) {
    return jsonError(400, "no_email", `${provider} did not return an email address. Add an email to your ${provider} account and try again.`);
  }

  const { result, error } = await provision(env, provider, identity);
  if (error) return error;
  return finish(env, { request, provider, identity, result, ip });
}
