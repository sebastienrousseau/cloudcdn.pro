<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Environment Variables & Secrets

Single-page operator reference for everything the production deployment
consumes from `env` at runtime. Bindings (KV namespaces, AI, Vectorize,
Durable Objects, Queues, Analytics Engine) are configured in
[`wrangler.toml`](./wrangler.toml); plain env vars and secrets live in
the Cloudflare Pages project settings (or are set via
`wrangler pages secret put`).

> **Setting a secret:** `npx wrangler pages secret put <NAME>` — prompts
> for the value. Cloudflare encrypts secrets at rest; they're never
> visible after writing.
>
> **Setting a non-secret var:** Pages dashboard → Settings → Environment
> variables, or via `wrangler.toml`'s `[vars]` block for non-sensitive
> values.

---

## Required for any deploy

| Variable | Kind | Purpose |
|---|---|---|
| `ASSETS` | Binding (auto) | Cloudflare Pages-provided static assets fetcher. No configuration needed; injected by the runtime. |
| `RATE_KV` | KV namespace | The project's catch-all KV: rate-limit counters, daily analytics aggregates, passkey credentials, AI budget state, audit log entries, edge cache index. Defined in `wrangler.toml`. |

## Core authentication

| Variable | Kind | Purpose |
|---|---|---|
| `ACCOUNT_KEY` | Secret | The single bootstrap admin key. Required header for `/api/passkeys/register/*`, audit-log readback, zone-create/delete. The starting trust root for the whole platform. |
| `ACCESS_KEY` | Secret | Read-only AccessKey for `/api/assets`, `/api/insights/*`, `/api/transform` and `/api/ai/*`. Refused by `/api/storage/*` writes. Rotate it independently of `STORAGE_KEY` and `ACCOUNT_KEY`. |
| `STORAGE_KEY` | Secret | Write key for `/api/storage/*` upload/delete, sent in the `AccessKey` header. Also accepted wherever `ACCESS_KEY` is. |
| `PURGE_KEY` | Secret | API key for `/api/purge`. Also accepts a scoped Bearer token with `purge:write`. |
| `ANALYTICS_KEY` | Secret | Optional `x-api-key` for `GET /api/analytics`. Without it the AccountKey is required; the endpoint is never open in production. `POST` is a deprecated no-op until 2027-03-08. |

## Dashboard sign-in

| Variable | Kind | Purpose |
|---|---|---|
| `DASHBOARD_PASSWORD` | Secret | The dashboard's password-login secret. Verified in constant time via HMAC. **Required for dashboard access** unless you only use passkeys post-registration. |
| `DASHBOARD_SECRET` | Secret | Alias of `DASHBOARD_PASSWORD` — the code reads either. Use this if you want a longer rotating secret separate from a human-typed password. |
| `PASSKEY_CHALLENGE_SECRET` | Secret | HMAC key for signing stateless passkey challenges. Falls back to `DASHBOARD_SECRET`/`DASHBOARD_PASSWORD` when unset; setting it explicitly lets you rotate challenge signing without changing the password. |
| `PASSKEY_USER` | Var | Display name for the registered admin user. Defaults to `admin@<rpId>`. |
| `PASSKEY_DISPLAY_NAME` | Var | Human-readable display name shown by the authenticator UI. Defaults to `CloudCDN Admin`. |
| `WEBHOOK_SECRET_KEY` | Secret | Encryption key for webhook signing secrets. Use at least 32 random characters on the Pages project. Configure the same value on the optional consumer only if queue delivery is activated in a future release. |

## Workers AI

| Variable | Kind | Purpose |
|---|---|---|
| `AI` | Binding | Workers AI binding. Required for `/api/chat`, `/api/ai/alt-text`, `/api/ai/smart-crop`, `/api/ai/moderate`, semantic search ingest. Without it, every AI endpoint returns 503. |
| `VECTOR_INDEX` | Binding | Vectorize index for semantic search. Required for `/api/search`. |

## Cache invalidation

| Variable | Kind | Purpose |
|---|---|---|
| `CLOUDFLARE_ZONE_ID` | Secret | Zone ID the `/api/purge` endpoint targets. Without this set, purge returns 500. |
| `CLOUDFLARE_API_TOKEN` | Secret | Token with `Zone:Cache Purge` permission for the above zone. |

## GitHub integration (optional)

| Variable | Kind | Purpose |
|---|---|---|
| `GITHUB_TOKEN` | Secret | Personal access token used by `/api/webhooks` to post status comments. Optional. |
| `GITHUB_REPO` | Var | Default `owner/repo` for the GitHub integration. |

## Observability + scale (all optional)

Each of these unlocks a capability when configured; everything works
without them via in-process fallbacks.

| Variable | Kind | Purpose |
|---|---|---|
| `RATE_LIMITER` | Durable Object | Atomic rate limiting via `blockConcurrencyWhile`. When absent, `checkRateLimit()` in `_shared.js` falls back to KV — works fine for small fleets but races under high concurrency. Enable for production. |
| `METRICS` | Workers Analytics Engine | Per-request metrics emitted by the global middleware (endpoint, status, latency, trace id). Without this binding, `recordMetric()` is a no-op. Queries via WAE SQL. |
| `WEBHOOK_QUEUE` | Cloudflare Queue | Optional webhook delivery with exponential backoff (1s → 5s → 25s → 125s) and a DLQ. It is intentionally unbound for v0.0.1; `dispatchWebhook()` instead performs one background delivery attempt through `waitUntil()`. |
| `AUDIT_LOG_KV` | KV namespace (alias) | Distinct KV for audit log entries. When unset, audit entries co-locate in `RATE_KV` — fine in practice; separate them only if you need stricter retention or access policies on the audit trail specifically. |

## Account sign-up and sign-in (optional)

Self-serve accounts are open while `LAUNCH_PUBLIC` is `"1"` (the
committed value since v0.0.33) and closed while it is `"0"`. Each
OAuth provider is offered only when all of its variables are set.

| Variable | Kind | Purpose |
|---|---|---|
| `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` | Var / Secret | Google sign-in. |
| `GITHUB_OAUTH_CLIENT_ID` / `GITHUB_OAUTH_CLIENT_SECRET` | Var / Secret | GitHub sign-in. |
| `APPLE_OAUTH_CLIENT_ID`, `APPLE_OAUTH_TEAM_ID`, `APPLE_OAUTH_KEY_ID` | Var | Sign in with Apple: Services ID, team ID and key ID. |
| `APPLE_OAUTH_PRIVATE_KEY` | Secret | The Apple `.p8` key (PKCS#8 PEM) used to sign the client secret JWT. |
| `TURNSTILE_SECRET_KEY` | Secret | Turnstile siteverify key for sign-up. Unset: verification passes in local dev and fails closed when `STRICT_AUTH=1`. |
| `SIGNUP_REVEAL_SECRET` | Secret | HMAC key for the one-time cookie that shows a new account its API key. Falls back to `DASHBOARD_SECRET`, then `DASHBOARD_PASSWORD`. With `STRICT_AUTH=1` one of the three must be set, or sign-up fails rather than using the public dev key. |
| `RESEND_API_KEY` | Secret | Resend key for transactional email (verification, resets). Unset: no email is sent and the call reports it. |
| `RESEND_FROM` | Var | Sender address. Defaults to `CloudCDN <no-reply@cloudcdn.pro>`. |

## Tuning and integrations (optional)

| Variable | Kind | Purpose |
|---|---|---|
| `AI_DAILY_BUDGET` | Var | Workers AI calls allowed per UTC day before the budget breaker trips. Default `9000`. |
| `AI_CB_TTL_SEC` | Var | Seconds the AI circuit breaker stays open once tripped. Default `60`. |
| `SIGNED_URL_MAX_TTL_SECONDS` | Var | Longest lifetime `/api/signed` will mint. Default one year (`31536000`). |
| `CLOUDCDN_HOST` | Var | The only host `/api/insights/cache-explain` may probe (SSRF guard). Default `cloudcdn.pro`. |
| `CLOUDFLARE_ACCOUNT_ID` | Var | With `ANALYTICS_API_TOKEN`, lets `/api/insights/*`, `/api/core/statistics`, `GET /api/analytics` and the spend-cap check read Analytics Engine through its SQL API. Unset: those reads answer 503 and the cap check counts no usage. |
| `ANALYTICS_API_TOKEN` | Secret | Account API token with only **Account Analytics: Read**, for the Analytics Engine SQL API. Falls back to `CLOUDFLARE_API_TOKEN` when unset, which then needs that permission too. |
| `CF_API_TOKEN` / `CF_ACCOUNT_ID` | Secret / Var | Workers Logs bridge for `/api/logs/tail`. Token needs Workers Scripts Read and Workers Tail Edit. Unset: the tail falls back to polling audit events. |
| `LOGS_SCRIPT_NAME` | Var | Worker script the logs bridge tails. Default `cloudcdn-pro`. |
| `RESET_SECRET` | Secret | On the usage-meter Worker: required bearer for its admin `/reset`. Set it; unset leaves reset open to anything holding the binding. |

## Stratos CLI environment

The Stratos command-line client reads its own set of environment
variables (none of these are server-side secrets — they're client-side
inputs the CLI uses to authenticate against the API):

| Variable | Purpose |
| :--- | :--- |
| `CLOUDCDN_URL` | API base URL. Defaults to `https://cloudcdn.pro`; set to your deployment URL for staging/preview. |
| `CLOUDCDN_ACCOUNT_KEY` | Mirror of the server's `ACCOUNT_KEY`. Required for control-plane commands (`stratos purge`, etc.). |
| `CLOUDCDN_ACCESS_KEY` | Mirror of the server's `ACCESS_KEY`. Required for read-only commands (`stratos assets`). |
| `SIGNED_URL_SECRET` | Mirror of the server's `SIGNED_URL_SECRET`. Required for `stratos signed` to mint HMAC-signed URLs locally. |
| `STRATOS_PREFIX` | (Installer-only) Override the install location for the `stratos` shim. Defaults to `/usr/local/bin` if writable, else `~/.local/bin`. |

Set these in your shell rc / `direnv` / CI secrets — never in source
control. The CLI prints a clear error and exits non-zero when a
required variable is missing for the command being run.

## How to verify what's wired up

The deep health endpoint reports every binding's status:

```sh
curl -s -H "AccountKey: $CLOUDCDN_ACCOUNT_KEY" 'https://cloudcdn.pro/api/health?deep=1' | jq .
```

Returns `{ bindings: { ... }, checks: [...] }` with `configured`,
`healthy`, and per-binding probe results. HTTP 200 = service healthy
(any optional bindings that aren't set don't degrade status); HTTP 503
= a required binding is missing or a configured binding is broken.

---

## Common rollout patterns

**Adding a new admin via passkey** (after `ACCOUNT_KEY` is set):

1. Sign in once with `DASHBOARD_PASSWORD` at `/dashboard/login`.
2. You'll land on `/dashboard/setup-passkey` — register a passkey.
3. Future logins use the passkey; password fallback remains.

**Rotating the access key without downtime:**

1. Add the new key to a header alias (briefly support both).
2. Update clients.
3. `wrangler pages secret put ACCESS_KEY` → enter new value.
4. Remove the alias.
