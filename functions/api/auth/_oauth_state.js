// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * OAuth CSRF state, browser binding and PKCE (RFC 7636).
 *
 * `begin` mints a random state and (for PKCE providers) a code
 * verifier. The state record, verifier included, lives server-side in
 * RATE_KV for 10 minutes; the state itself is also set in a
 * `__Host-oauth_state` cookie so the callback only accepts a state that
 * comes back to the same browser that started the flow (login CSRF and
 * session-swap defence). The callback compares cookie and query state
 * in constant time, consumes the KV record (single use) and sends the
 * verifier on the token exchange.
 *
 * WebCrypto only: no third-party OAuth library.
 */

import { parseCookies } from "./_lib.js";
import { safeEqual } from "../_secrets.js";

export const STATE_TTL_SECONDS = 10 * 60;
export const STATE_COOKIE = "__Host-oauth_state";

export function bufferToBase64url(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomToken(bytes) {
  return bufferToBase64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

/** S256 code challenge: base64url(SHA-256(verifier)). */
export async function pkceChallenge(verifier) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return bufferToBase64url(new Uint8Array(digest));
}

// Providers that sign us an OpenID id_token. Apple takes no PKCE, so a
// one-time nonce, stored with the state and required in the id_token,
// is what ties the code back to this flow.
const ID_TOKEN_PROVIDERS = new Set(["apple"]);

// Returns { state, codeChallenge, nonce }. codeChallenge is null when
// the provider does not take PKCE (pkce: false in PROVIDERS); nonce is
// null when it returns no id_token.
export async function issueState(env, provider, { pkce = false } = {}) {
  if (!env.RATE_KV) throw new Error("RATE_KV binding required for OAuth state");
  const state = randomToken(24);
  // 32 random bytes → 43 base64url chars, inside RFC 7636's 43..128.
  const codeVerifier = pkce ? randomToken(32) : null;
  const nonce = ID_TOKEN_PROVIDERS.has(provider) ? randomToken(32) : null;
  // adr: ADR-09 — OAuth CSRF state, 1 write per attempt, KV is the right
  // tier here (we need it readable by the callback PoP, not just hot
  // analytics; AE doesn't support lookups; DO is heavier than warranted).
  await env.RATE_KV.put(`oauth:state:${state}`, JSON.stringify({ provider, createdAt: Date.now(), codeVerifier, nonce }), {
    expirationTtl: STATE_TTL_SECONDS,
  });
  const codeChallenge = codeVerifier ? await pkceChallenge(codeVerifier) : null;
  return { state, codeChallenge, nonce };
}

export async function consumeState(env, state) {
  if (!env.RATE_KV || !state) return null;
  const raw = await env.RATE_KV.get(`oauth:state:${state}`);
  if (!raw) return null;
  // Delete first so a parallel replay loses the race.
  // adr: ADR-09 — consume-on-read, see issueState above.
  await env.RATE_KV.delete(`oauth:state:${state}`);
  try { return JSON.parse(raw); } catch { return null; }
}

// Apple returns with a cross-site form POST (response_mode=form_post),
// which a SameSite=Lax cookie does not ride; it needs SameSite=None.
// Everyone else returns with a top-level GET, where Lax is enough.
function sameSiteFor(crossSitePost) {
  return crossSitePost ? "None" : "Lax";
}

export function stateCookieHeader(state, { crossSitePost = false } = {}) {
  return `${STATE_COOKIE}=${state}; Path=/; Max-Age=${STATE_TTL_SECONDS}; HttpOnly; Secure; SameSite=${sameSiteFor(crossSitePost)}`;
}

export function clearedStateCookieHeader({ crossSitePost = false } = {}) {
  return `${STATE_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=${sameSiteFor(crossSitePost)}`;
}

/** True only when the request carries a state cookie equal to `state`. */
export function stateMatchesCookie(request, state) {
  const cookies = parseCookies(request.headers.get("Cookie"));
  return safeEqual(cookies[STATE_COOKIE], state);
}
