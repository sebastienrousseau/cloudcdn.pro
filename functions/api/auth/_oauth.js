// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * OAuth 2.0 helpers shared by /api/auth/oauth/<provider>/{begin,callback}.
 *
 * Three providers in this PR: google, github, apple. Each is configured
 * via PROVIDERS below — adding a fourth is one entry + an env-var pair.
 *
 * Flow:
 *   1. /api/auth/oauth/<p>/begin       generates a random `state` (and a
 *                                       PKCE verifier where supported),
 *                                       stores it in RATE_KV with a 10-min
 *                                       TTL, sets the __Host-oauth_state
 *                                       cookie, redirects the browser to
 *                                       the provider's authorisation URL.
 *   2. provider                         redirects back to
 *      /api/auth/oauth/<p>/callback?code=…&state=…
 *   3. callback                         checks the state cookie matches,
 *                                       validates state (consumes the KV
 *                                       entry), exchanges code (+ PKCE
 *                                       verifier) for
 *                                       access token, fetches userinfo,
 *                                       find-or-creates User + Account
 *                                       + OAuthIdentity in D1, mints a
 *                                       session, redirects to /dashboard
 *                                       (existing users) or /onboarding
 *                                       (new users — with reveal cookie).
 *
 * No third-party OAuth library. The flow is conventional enough that
 * the small extra surface is preferable to pulling Arctic in for three
 * providers.
 */

import {
  uuid, getDB, hasAccountsDB, mintSession, createApiKey,
  sessionCookieHeader, loggedInIndicatorCookie,
  signRevealPayload, revealCookieHeader, auditEvent,
} from "./_lib.js";
import { bufferToBase64url } from "./_oauth_state.js";
import { safeEqual } from "../_secrets.js";

// ── State store, browser binding, PKCE ──────────────────────────
//
// Lives in ./_oauth_state.js; re-exported so callers keep one import.

export {
  issueState, consumeState, pkceChallenge, bufferToBase64url,
  stateCookieHeader, clearedStateCookieHeader, stateMatchesCookie,
  STATE_COOKIE,
} from "./_oauth_state.js";

// ── Provider configs ─────────────────────────────────────────────

export const PROVIDERS = {
  google: {
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    userinfoUrl: "https://openidconnect.googleapis.com/v1/userinfo",
    scope: "openid email profile",
    clientIdEnv: "GOOGLE_OAUTH_CLIENT_ID",
    clientSecretEnv: "GOOGLE_OAUTH_CLIENT_SECRET",
    pkce: true,
    extract: (profile) => ({
      providerUserId: String(profile.sub),
      email: profile.email,
      // OIDC userinfo: boolean claim. Missing means unverified.
      emailVerified: profile.email_verified === true,
      name: profile.name || profile.given_name || null,
    }),
  },
  github: {
    authUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    userinfoUrl: "https://api.github.com/user",
    scope: "read:user user:email",
    clientIdEnv: "GITHUB_OAUTH_CLIENT_ID",
    clientSecretEnv: "GITHUB_OAUTH_CLIENT_SECRET",
    pkce: true,
    extract: (profile) => ({
      providerUserId: String(profile.id),
      // /user carries no verified flag; fetchUserinfo reads it from
      // /user/emails. Only an email seen there as verified counts.
      email: profile._primary_verified_email || profile.email || null,
      emailVerified: !!profile._primary_verified_email,
      name: profile.name || profile.login || null,
    }),
  },
  apple: {
    authUrl: "https://appleid.apple.com/auth/authorize",
    tokenUrl: "https://appleid.apple.com/auth/token",
    userinfoUrl: null, // Apple returns id_token; no separate userinfo
    scope: "name email",
    responseMode: "form_post",
    // Sign in with Apple does not document PKCE; leave it off rather
    // than risk an invalid_request on the token endpoint.
    pkce: false,
    clientIdEnv: "APPLE_OAUTH_CLIENT_ID",
    // Apple's "client secret" is actually a short-lived ES256 JWT we
    // sign on demand using the team/key/private-key triple. See
    // mintAppleClientSecret below; treat APPLE_OAUTH_CLIENT_SECRET as
    // unused for this provider.
    clientSecretEnv: null,
    appleTeamIdEnv: "APPLE_OAUTH_TEAM_ID",
    appleKeyIdEnv: "APPLE_OAUTH_KEY_ID",
    applePrivateKeyEnv: "APPLE_OAUTH_PRIVATE_KEY",
    extract: (profile) => ({
      // For Apple, profile is the parsed id_token payload.
      providerUserId: String(profile.sub),
      email: profile.email || null,
      // Apple documents email_verified as "a string or Boolean".
      emailVerified: profile.email_verified === true || profile.email_verified === "true",
      name: null, // Apple sends name only on FIRST consent, in form_post payload
    }),
  },
};

export function providerConfigured(env, provider) {
  const cfg = PROVIDERS[provider];
  if (!cfg) return false;
  if (!env[cfg.clientIdEnv]) return false;
  if (provider === "apple") {
    return !!(env[cfg.appleTeamIdEnv] && env[cfg.appleKeyIdEnv] && env[cfg.applePrivateKeyEnv]);
  }
  return !!env[cfg.clientSecretEnv];
}

// ── Authorisation URL construction ───────────────────────────────

export function buildAuthorizationUrl(env, provider, { state, redirectUri, codeChallenge = null, nonce = null }) {
  const cfg = PROVIDERS[provider];
  if (!cfg) throw new Error(`unknown provider: ${provider}`);
  const params = new URLSearchParams({
    client_id: env[cfg.clientIdEnv],
    redirect_uri: redirectUri,
    response_type: "code",
    scope: cfg.scope,
    state,
  });
  if (cfg.responseMode) params.set("response_mode", cfg.responseMode);
  if (nonce) params.set("nonce", nonce);
  if (codeChallenge) {
    params.set("code_challenge", codeChallenge);
    params.set("code_challenge_method", "S256");
  }
  // GitHub doesn't require but allows access_type / prompt; Google
  // benefits from prompt=select_account on multi-account devices.
  if (provider === "google") params.set("prompt", "select_account");
  return `${cfg.authUrl}?${params.toString()}`;
}

// ── Code exchange ────────────────────────────────────────────────

export async function exchangeCode(env, provider, { code, redirectUri, codeVerifier = null }) {
  const cfg = PROVIDERS[provider];
  const body = new URLSearchParams({
    code,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
    client_id: env[cfg.clientIdEnv],
  });
  if (codeVerifier) body.set("code_verifier", codeVerifier);

  if (provider === "apple") {
    body.set("client_secret", await mintAppleClientSecret(env));
  } else if (cfg.clientSecretEnv) {
    body.set("client_secret", env[cfg.clientSecretEnv]);
  }

  const res = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
      "User-Agent": "cloudcdn.pro/0.1",
    },
    body,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`token exchange failed for ${provider}: ${res.status} ${text.slice(0, 200)}`);
  }
  return res.json();
}

// ── Userinfo (or id_token decode for Apple) ──────────────────────

const APPLE_ISSUER = "https://appleid.apple.com";

/**
 * Check an id_token's claims (OpenID Connect Core 3.1.3.7). The token
 * came straight from the provider's token endpoint over TLS, so its
 * signature is not re-verified (3.1.3.7 step 6); the claims still are,
 * and the nonce must be the one stored with this flow's state.
 */
export function checkIdTokenClaims(claims, { issuer, audience, nonce, now = Math.floor(Date.now() / 1000) }) {
  if (claims?.iss !== issuer) throw new Error("id_token issuer mismatch");
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(audience)) throw new Error("id_token audience mismatch");
  if (!(Number(claims.exp) > now)) throw new Error("id_token expired");
  if (!nonce || !safeEqual(String(claims.nonce ?? ""), nonce)) throw new Error("id_token nonce mismatch");
  return claims;
}

export async function fetchUserinfo(env, provider, tokenResponse, { nonce = null } = {}) {
  const cfg = PROVIDERS[provider];

  if (provider === "apple") {
    // Apple returns userinfo embedded in the id_token (JWT).
    const idToken = tokenResponse.id_token;
    if (!idToken) throw new Error("apple: id_token missing from token response");
    return checkIdTokenClaims(decodeJwtPayload(idToken), {
      issuer: APPLE_ISSUER, audience: env[cfg.clientIdEnv], nonce,
    });
  }

  const res = await fetch(cfg.userinfoUrl, {
    headers: {
      Authorization: `Bearer ${tokenResponse.access_token}`,
      Accept: "application/json",
      "User-Agent": "cloudcdn.pro/0.1",
    },
  });
  /* v8 ignore next 3 — userinfo HTTP failure is surfaced via callback.js's
     provider_error path; the catch chain is already covered by the
     "token exchange fails" callback test. */
  if (!res.ok) {
    throw new Error(`userinfo fetch failed for ${provider}: ${res.status}`);
  }
  const profile = await res.json();

  // GitHub's /user carries no verified flag (and its email is often
  // null), so always ask /user/emails and keep only a verified address.
  if (provider === "github") {
    const verified = await fetchGithubVerifiedEmail(tokenResponse.access_token);
    if (verified) profile._primary_verified_email = verified;
  }

  return profile;
}

async function fetchGithubVerifiedEmail(accessToken) {
  try {
    const res = await fetch("https://api.github.com/user/emails", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
        "User-Agent": "cloudcdn.pro/0.1",
      },
    });
    if (!res.ok) return null;
    const list = await res.json();
    const primary = list.find((e) => e.primary && e.verified === true) || list.find((e) => e.verified === true);
    return primary ? primary.email : null;
  } catch { return null; /* leave email unverified; no link is made */ }
}

// ── Apple client-secret JWT ──────────────────────────────────────
//
// Apple requires the OAuth "client_secret" to be a short-lived ES256 JWT
// signed with a private key associated with the developer team. We mint
// one per code-exchange. TTL kept at 10 minutes — long enough for a
// retry, short enough that a leaked JWT becomes useless quickly.

async function mintAppleClientSecret(env) {
  const teamId = env.APPLE_OAUTH_TEAM_ID;
  const keyId = env.APPLE_OAUTH_KEY_ID;
  const clientId = env.APPLE_OAUTH_CLIENT_ID;
  const pkcs8Pem = env.APPLE_OAUTH_PRIVATE_KEY;
  /* v8 ignore next 3 — providerConfigured(env,'apple') gates every
     caller, so this throw is only reachable if someone calls this
     helper directly. Defensive backstop. */
  if (!teamId || !keyId || !clientId || !pkcs8Pem) {
    throw new Error("Apple OAuth not fully configured (need TEAM_ID + KEY_ID + CLIENT_ID + PRIVATE_KEY)");
  }
  const now = Math.floor(Date.now() / 1000);
  const header = base64urlJson({ alg: "ES256", kid: keyId, typ: "JWT" });
  const payload = base64urlJson({
    iss: teamId,
    iat: now,
    exp: now + 600,
    aud: "https://appleid.apple.com",
    sub: clientId,
  });
  const signingInput = `${header}.${payload}`;
  const key = await importApplePrivateKey(pkcs8Pem);
  const sigBuf = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${bufferToBase64url(new Uint8Array(sigBuf))}`;
}

async function importApplePrivateKey(pem) {
  const pkcs8 = pemToBuffer(pem);
  return crypto.subtle.importKey(
    "pkcs8",
    pkcs8,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
}

function pemToBuffer(pem) {
  const body = pem.replace(/-----(BEGIN|END)[^-]+-----/g, "").replace(/\s+/g, "");
  const bin = atob(body);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}

// ── User + Account provisioning from OAuth ───────────────────────

// Thrown when an OAuth sign-in matches an existing user by email but
// the link would be unsafe; callback.js maps it to 409.
export class OAuthLinkError extends Error {
  constructor(provider) {
    super(`${provider}: an account with this email exists and cannot be linked automatically`);
    this.code = "account_link_required";
  }
}

const OWNER_ACCOUNT_SQL = `SELECT id, name, plan, monthly_cap_usd FROM accounts WHERE owner_user_id = ?1 AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1`;
const USER_COLUMNS = `id, email, name, email_verified_at`;

async function ownerAccount(db, userId) {
  return db.prepare(OWNER_ACCOUNT_SQL).bind(userId).first();
}

// Match by (provider, provider_user_id): the most stable identifier.
async function findByIdentity(db, { provider, providerUserId }) {
  const byOauth = await db
    .prepare(`SELECT user_id FROM oauth_identities WHERE provider = ?1 AND provider_user_id = ?2`)
    .bind(provider, providerUserId).first();
  if (!byOauth) return null;
  const user = await db
    .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?1 AND deleted_at IS NULL`)
    .bind(byOauth.user_id).first();
  if (!user) return null;
  return { user, account: await ownerAccount(db, user.id), created: false };
}

// Linking by email hands the existing account to whoever controls the
// OAuth identity, so both sides must have proved control of the inbox:
// the provider says verified (strictly true) AND the local user verified
// it. Otherwise an attacker who registered the victim's address first
// (pre-hijack), or a provider account holding an unverified address,
// would end up sharing one account with the victim.
function canLinkByEmail(user, emailVerified) {
  return emailVerified === true && user.email_verified_at != null;
}

async function linkByEmail(db, { provider, providerUserId, email, emailVerified }) {
  const user = await db
    .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE lower(email) = lower(?1) AND deleted_at IS NULL`)
    .bind(email).first();
  if (!user) return null;
  if (!canLinkByEmail(user, emailVerified)) throw new OAuthLinkError(provider);
  await db
    .prepare(`INSERT OR IGNORE INTO oauth_identities (id, user_id, provider, provider_user_id, email) VALUES (?1, ?2, ?3, ?4, ?5)`)
    .bind(uuid(), user.id, provider, providerUserId, email).run();
  return { user, account: await ownerAccount(db, user.id), created: false };
}

// New user: user + account + membership + oauth_identity in one D1
// batch. The email counts as verified only when the provider says so;
// otherwise it stays NULL until the OTP flow proves it.
async function createUserFromOAuth(db, { provider, providerUserId, email, name, emailVerified }) {
  const userId = uuid();
  const accountId = uuid();
  const accountName = `${email.split("@")[0]}'s Account`;
  const verifiedAt = emailVerified === true ? Math.floor(Date.now() / 1000) : null;

  await db.batch([
    db.prepare(`INSERT INTO users (id, email, name, email_verified_at) VALUES (?1, ?2, ?3, ?4)`)
      .bind(userId, email, name || null, verifiedAt),
    db.prepare(`INSERT INTO accounts (id, owner_user_id, name) VALUES (?1, ?2, ?3)`)
      .bind(accountId, userId, accountName),
    db.prepare(`INSERT INTO memberships (id, user_id, account_id, role) VALUES (?1, ?2, ?3, 'owner')`)
      .bind(uuid(), userId, accountId),
    db.prepare(`INSERT INTO oauth_identities (id, user_id, provider, provider_user_id, email) VALUES (?1, ?2, ?3, ?4, ?5)`)
      .bind(uuid(), userId, provider, providerUserId, email),
  ]);

  const user = { id: userId, email, name, email_verified_at: verifiedAt };
  const account = { id: accountId, name: accountName, plan: "free", monthly_cap_usd: 0 };
  return { user, account, created: true };
}

// Returns { user, account, created }. `created` is true only for a
// fresh user (new account + default API key follow). Throws
// OAuthLinkError when an email match cannot be linked safely.
export async function findOrCreateUserFromOAuth(env, identity) {
  const db = getDB(env);
  if (!identity.email) {
    throw new Error(`${identity.provider}: no email returned — cannot create account`);
  }
  return (await findByIdentity(db, identity))
    || (await linkByEmail(db, identity))
    || createUserFromOAuth(db, identity);
}

// ── Complete-callback helper: build the redirect response ────────
//
// Mirrors the cookie-setting pattern in functions/api/auth/signup.js so
// the OAuth happy path drops the user into the same /onboarding flow
// with the same reveal cookie semantics.

export async function completeCallback(env, { request, provider, user, account, created, returnTo }) {
  if (!hasAccountsDB(env)) throw new Error("ACCOUNTS_DB binding missing");
  const ip = request.headers.get("cf-connecting-ip") || null;
  const userAgent = (request.headers.get("user-agent") || "").slice(0, 256);
  const { token, expiresAt } = await mintSession(env, {
    userId: user.id,
    accountId: account ? account.id : null,
    ip,
    userAgent,
  });

  const response = new Response(null, {
    status: 302,
    headers: { Location: returnTo },
  });
  response.headers.append("Set-Cookie", sessionCookieHeader(token, expiresAt));
  response.headers.append("Set-Cookie", loggedInIndicatorCookie(expiresAt));

  // For brand-new users, also mint an API key + reveal cookie so the
  // /onboarding wizard's Step 3 has something to display.
  if (created && account) {
    const apiKey = await createApiKey(env, { accountId: account.id, userId: user.id, name: "Default" });
    const revealSigned = await signRevealPayload(env, {
      userId: user.id,
      accountId: account.id,
      apiKeyId: apiKey.id,
      apiKeyPrefix: apiKey.prefix,
      apiKeyFullKey: apiKey.fullKey,
      apiKeyScopes: apiKey.scopes,
    });
    response.headers.append("Set-Cookie", revealCookieHeader(revealSigned));
    await auditEvent(env, { accountId: account.id, userId: user.id, action: "user.signup", request, meta: { via: `oauth:${provider}` } });
    await auditEvent(env, { accountId: account.id, userId: user.id, action: "apikey.create", request, meta: { keyId: apiKey.id, prefix: apiKey.prefix } });
  } else {
    await auditEvent(env, {
      accountId: account ? account.id : null,
      userId: user.id,
      action: "user.login",
      request,
      meta: { via: `oauth:${provider}` },
    });
  }
  return response;
}

// ── Utilities ────────────────────────────────────────────────────

function base64urlJson(obj) {
  return bufferToBase64url(new TextEncoder().encode(JSON.stringify(obj)));
}

export function decodeJwtPayload(jwt) {
  const parts = jwt.split(".");
  if (parts.length !== 3) throw new Error("invalid JWT");
  const padded = parts[1] + "=".repeat((4 - parts[1].length % 4) % 4);
  const json = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return JSON.parse(json);
}

export function buildRedirectUri(request, provider) {
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}/api/auth/oauth/${provider}/callback`;
}
