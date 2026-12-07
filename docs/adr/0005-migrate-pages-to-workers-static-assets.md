<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# 0005. Migrate cloudcdn.pro from Cloudflare Pages to Workers Static Assets

- **Status**: Proposed
- **Date**: 2026-12-07
- **Target release**: `feat/v0.0.25` (spike and staging), `feat/v0.0.26` (cutover), `feat/v0.0.27` (decommission Pages)

## Context

cloudcdn.pro is deployed with `wrangler pages deploy` (`.github/workflows/deploy.yml`) to the Pages project `cloudcdn-pro`, with the custom domain `cloudcdn.pro` on a Free-plan zone. `WEBSITE-STANDARD.md` §1 requires every website to run on Workers static assets: a `wrangler.jsonc`, a `workers.dev` preview, a production route on the domain, and a CI deploy.

What runs today:

| Piece | Today (Pages) | Count / note |
| :--- | :--- | :--- |
| Static files | Repo root (`pages_build_output_dir = "."`) minus `.cfignore` | ~4,270 non-code files, largest 4.5 MB |
| Functions | `functions/` file routing: 1 root `_middleware.js`, `dashboard/_middleware.js`, `dist/_middleware.js`, 65 `api/**` handlers, incl. `[provider]` and `[[path]]` params | 68 files |
| Routing control | `_routes.json`: include `/*`, exclude 9 static prefixes | |
| Headers / redirects | `_headers` (86 lines), `_redirects` (1 rule) | |
| Bindings | AI, Vectorize `VECTOR_INDEX`, KV `RATE_KV`, D1 `ACCOUNTS_DB`, Analytics Engine `METRICS`, 2 cross-script Durable Objects (`cloudcdn-rate-limiter`, `cloudcdn-usage-meter`), service `AUTH_HASHER`, `[placement] smart`, vars | All supported on Workers |
| Secrets | Set on the Pages project in the dashboard | Values cannot be read back |
| Previews | Per-deployment `*.cloudcdn-pro.pages.dev`, behind Cloudflare Access (302) | Not curl-able, which blocked verifying #259 |

Findings that the migration also fixes:

1. **Repository files are publicly served.** `https://cloudcdn.pro/package.json`, `/wrangler.toml`, `/AGENTS.md` and `/scripts/*.mjs` return 200 because the whole repo root is the asset directory. The repo is public, so this is low severity, but it is noise for crawlers and an unbounded surface.
2. **404 caching.** The zone cache rule overrode origin TTLs for every status. Fixed on 2026-12-07: 404s are "No store" at the edge and browser TTL respects the origin; #259 sends `max-age=60` on non-API 404s.

## Decision

Move to a single Worker, `cloudcdn-pro`, with static assets, keeping the Pages project as a hot fallback for one release.

### 1. Mapping Pages onto a Worker

| Pages | Worker |
| :--- | :--- |
| `pages_build_output_dir = "."` | `assets.directory = "./public"`, staged by `scripts/build-public.mjs` that copies only served trees (`cdn/`, `clients/`, `stocks/`, `dist` sources, root icons, `BingSiteAuth.xml`, `.well-known/`, `_headers`, `_redirects`, `manifest.json`). An allowlist, not a denylist, closes finding 1. **Never delete or rename any `**/dist` directory**; the stage step copies them. |
| `functions/` file routing + `context.next()` | **Option A (preferred, spike first):** compile with `wrangler pages functions build --outdir .worker-build` and set `main` to the output, so handler code is unchanged. **Option B (fallback):** a small router in `worker/index.js` that maps the 68 routes, adapts `(request, env, ctx)` to the Pages `context` shape (`request`, `env`, `params`, `data`, `next`, `waitUntil`), and implements `next()` as `env.ASSETS.fetch(request)`. The spike decides; both keep every handler file as is. |
| `_routes.json` include `/*` minus 9 excludes | `assets.run_worker_first`: `["/*", "!/cdn/*/dist/*", "!/cdn/shared/*", "!/cdn/sitemap.xml", "!/cdn/robots.txt", "!/favicon.ico", "!/favicon-*.png", "!/BingSiteAuth.xml", "!/.well-known/*"]`. `/clients/*` and `/stocks/*` stay Worker-first for `Cache-Tag` + analytics, as today. |
| `_headers`, `_redirects` | Kept as files in `public/`; Workers static assets honour both for asset responses. Worker-generated responses keep setting headers in code (as today). |
| 404 handling | Worker-first paths: the middleware's 404 path (with #259's `max-age=60`). Asset-only paths: `assets.not_found_handling = "404-page"` with `public/404.html` copied from `cdn/404.html`. `html_handling = "auto-trailing-slash"` (same as Pages). |
| `CANONICAL_ORIGIN` redirect for `cloudcdn-pro.pages.dev` | Keep it during the fallback period. Add `*.workers.dev`: **no redirect** (so previews can be checked), `X-Robots-Tag: noindex`, and `Link: <https://cloudcdn.pro…>; rel="canonical"` on HTML. Unit tests for both hosts. |
| Bindings, vars, placement | Copied 1:1 into `wrangler.jsonc` (`env.production` and a separate `env.preview`, see 3). DO bindings keep `script_name`. |
| Secrets | A maintainer script lists names with `wrangler pages secret list` and prompts for each value with `wrangler secret put --env production`. |

### 2. Cutover with no gap and no bot challenge

The zone stays proxied, and a **Worker route** (`cloudcdn.pro/*`, `zone_name = "cloudcdn.pro"`) takes precedence over the origin. While the route exists, traffic goes to the Worker; when it is removed, traffic falls straight back to the Pages custom domain. Neither step touches DNS or TLS, so there is no gap.

1. `v0.0.25`: the Worker deploys to `workers.dev` only (no route). Run the parity suite (below) against `workers.dev` vs `cloudcdn.pro` until identical.
2. `v0.0.26`: CI deploys with the route. Watch `scripts/check-edge-headers.mjs`, the edge smoke workflow, and fetches with crates.io / docs.rs / `github-camo` user agents for 24 hours.
3. Bot challenges: unchanged zone posture (Bot Fight Mode off, JS Detections off, Hotlink Protection off, rate limit excluding `/clients/`, `/stocks/`, `/cdn/`). The migration adds **no** WAF or bot rule. The parity suite asserts 200 (not 403/challenge) for those user agents.

**Parity suite** (new, `scripts/parity-check.mjs`, run in CI against both hosts): status, `content-type`, `cache-control`, `cache-tag`, CORS and security headers, and body hash for: every `clients/*/v1/logos/*.svg`, a sample of `stocks/` variants, `/`, a locale page, `/dist/`, `/dashboard/` (302 to login), `/api/health`, a missing asset (404 + `max-age=60`), a missing API route, and the canonical redirect.

### 3. A curl-able `workers.dev` preview

- `workers_dev = true` and `preview_urls = true`. Cloudflare Access is **not** enabled on `workers.dev` (Zero Trust → Access → Applications: no app for `*.cloudcdn-pro.<sub>.workers.dev`).
- PR previews run as **`env.preview`, a separate Worker (`cloudcdn-pro-preview`)** with preview-only KV/D1 (`RATE_KV` preview id, a `cloudcdn-pro-accounts-preview` D1), `STRICT_AUTH = "1"`, no write secrets, and AI/Vectorize behind the existing budget caps. Preview URLs of a Worker share its bindings, so a preview must never be a version of the production Worker.
- `deploy.yml`: `pull_request` from the same repo (not forks, not Dependabot) runs `wrangler versions upload --env preview` and comments the preview URL; `push` to `main` runs `wrangler deploy --env production` after the existing `verify-signatures` gate.

### 4. Zone and cache-rule changes (maintainer script)

`/tmp/cloudcdn.pro/workers-cutover.sh` (written with the v0.0.26 PR; read-only preflight first, confirmation before each write):

1. Preflight: confirm `cloudcdn.pro` DNS is proxied, the Worker is deployed and passing parity on `workers.dev`, and the API token has *Workers Scripts Edit*, *Workers Routes Edit*, *Zone Rulesets Read*, *Cache Purge*.
2. The route itself is created by `wrangler deploy` from `wrangler.jsonc`; the script checks it is bound to `cloudcdn-pro`.
3. Cache rule "Cache Static Assets": keep as set on 2026-12-07 (edge 30 d for 200, 404 "No store", browser TTL respects origin). Confirm no change is needed.
4. Purge by prefix `cloudcdn.pro/` once after cutover, so no Pages-era responses linger.
5. Update `docs/cloudflare-zone.md` (origin becomes the Worker, not `cloudcdn-pro.pages.dev`; Full (strict) unaffected).

### 5. Decommissioning Pages (`v0.0.27`, maintainer's explicit OK required)

After one shipped release on the Worker with clean parity and edge-header runs:

1. Replace the apex record with a proxied `AAAA 100::` (the Worker route serves everything; the record only keeps the hostname proxied).
2. Remove the Pages custom domain, then delete the Pages project `cloudcdn-pro`. **Irreversible:** deployments and Pages secrets are gone. Ask first; do not batch it with other steps.
3. Remove the `PAGES_DEV_HOST` redirect code and tests, `_routes.json`, and `pages_build_output_dir`; update ADR 0001 to point to this record.

### 6. Risk and rollback

| Risk | Likelihood | Mitigation | Rollback |
| :--- | :--- | :--- | :--- |
| Functions compile differs (Option A) | Medium | Spike in v0.0.25; parity suite; Option B ready | Stay on Pages (no route yet) |
| A missed secret breaks an API route | Medium | Name-by-name script, `/api/health` deep check in parity | Delete route: Pages serves within seconds |
| Asset staging omits a tree (e.g. a `dist` dir) | Medium | Allowlist test: every path in `manifest.json` and `_dist.json` must exist in `public/` | Delete route |
| Preview leaks production data | Low | Separate `env.preview` Worker and bindings | n/a |
| Free-plan request quota (100k/day, shared with today's Functions) | Same as today | `run_worker_first` keeps the same excludes as `_routes.json` | n/a |
| File-count limit (20,000 per version on Free) | Low (≈4.3k) | CI fails if `public/` exceeds 15,000 | n/a |
| Bot challenge appears | Low | No new zone rules; UA checks in parity | Delete route |
| `/dist/` marketplace breaks | Medium | Its middleware is in the parity list | Delete route |

**Rollback during the fallback release:** remove the route (`wrangler triggers deploy` without routes, or delete the route in the dashboard). Traffic returns to Pages immediately because its custom domain and deployments are untouched. After step 5 the rollback is redeploying the previous Worker version (`wrangler rollback`).

## Consequences

- **Positive:** conforms to `WEBSITE-STANDARD.md` §1; previews become verifiable by curl; repository files stop being served; one deploy surface (Workers) for the site and its four helper Workers.
- **Negative:** one-time effort (spike, parity suite, secret re-entry); for one release, two deploy targets exist at once.

## Not in scope

No change to tenant asset paths (`<project>/v1/...`), API contracts, `X-API-Version`, or the zone's security posture. No new dependencies.
