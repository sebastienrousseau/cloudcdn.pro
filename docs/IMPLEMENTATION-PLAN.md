<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

<!--
Implementation plan template. Global rules: see ~/Code/AGENTS.md (section 13,
"Implementation plans") and ~/Code/REPO-STANDARD.md (the scorecard and rubric
this plan scores against).

One plan per repository, or one per product family when the members release
together (rlg and its satellites, the pain001 family, the *-config packages).
The plan's source of truth is docs/IMPLEMENTATION-PLAN.md in the repository it
governs; the claude.ai web artifact of the same name is a rendered view of it,
updated in the same session as the file.

Rules baked into this shape:
  - Keep every section and its order. A section that does not apply stays, with
    one line: "This section does not apply: <reason>." Never delete it.
  - Title: exactly "{{PROJECT}} Implementation Plan". The H1, the artifact title
    and the <title> element are the same string. No slogans, metaphors, "10/10",
    "&", arrows or em dashes in the title.
  - Dates are ISO 8601 (2026-11-29). Every number carries its source (a command,
    a file:line, a URL) and the date it was measured.
  - One scoring scale: 0 to 10 per category, scored with the REPO-STANDARD.md
    rubric. Unmeasured means excluded from the average, never a 10, and a
    score that rests on trust instead of a gate caps at 8.
  - One state vocabulary for every work item and phase:
    DONE, PARTIAL, NEXT, OPEN, BLOCKED, DROPPED. Each state cell cites evidence
    (PR, tag, commit, command output) or says what blocks it.
  - One severity scale for findings: CRITICAL, HIGH, MEDIUM, LOW.
  - One provenance label per claim: VERIFIED (reproduced by running it),
    READ (confirmed in source or docs at the pinned commit), CLAIMED (stated by
    someone else, not yet checked), INFERRED (a reasoned estimate, labelled so).
  - Status is a dated log, newest first, never paragraphs appended at the end.
    The plan is rewritten in place, never stacked as v1, v2, v3 on one page;
    earlier versions live in git history and in section 15.
  - A plan replaced by another carries the superseded banner at the top and a
    link to its successor until it is deleted.
  - Write like the README tone invariants (AGENTS.md 7.2): active voice,
    concrete claims, no marketing, no filler adjectives, no fabricated metrics.
    Never use the em dash character; use commas, colons or parentheses.
  - Re-verify before acting on anything older than 30 days.
Fill every {{PLACEHOLDER}} from real evidence, then delete this comment's
instructions only in the rendered artifact, never in the repository copy.
-->

# CloudCDN Implementation Plan

| Field | Value |
| --- | --- |
| Status | Draft |
| As of | 2026-12-09 |
| Baseline | `sebastienrousseau/cloudcdn.pro` at `70dc379`, release v0.0.35 (plus `feat/v0.0.36`) |
| Scope | The cloudcdn.pro service (Pages site, Functions API, D1, KV, Durable Object, Vectorize and Workers AI bindings), the MCP server package `mcp/`, and the `cloudcdn.pro` zone |
| Owner | Sebastien Rousseau |
| Next review | 2027-01-08, or at v0.0.36, whichever comes first |
| Plan version | 3 (history in section 15) |
| View | <https://claude.ai/artifact/VhRW2VhTKoofpbNqEdYvs4> |

## 1. Status

<!-- The first thing a reader sees. Rewrite it at every update; move the
previous status to one dated line under "Earlier status". -->

### Status on 2026-12-09

v0.0.35 shipped on 2026-12-09 (PR #270, `70dc379`): self-serve account
deletion, the retention purge and `privacy@cloudcdn.pro`, which Cloudflare
Email Routing now forwards (test mail delivered 2026-12-09). A full zone
purge the same day fixed the cached tenant SVGs, but not the repository
files the edge still served: those come from Pages' asset layer, which a
zone purge does not reach, and v0.0.36 stops the middleware handing such
paths to Pages (WP-103). S-15 was a measurement error: the Pages default
host has redirected all along.

| Measure | Value | How it was measured |
| --- | --- | --- |
| Release | v0.0.35 (Latest, 2026-12-09T14:27:03Z) | `gh release list -L 3`, 2026-12-09 |
| MCP package | `@sebastienrousseau/cloudcdn-mcp` 0.2.0, tag `mcp/v0.2.0`, npm provenance | `mcp/package.json:3`; publish confirmed in session, 2026-12-08 |
| Category average | 5.9 / 10 (14 categories) | section 7, scored 2026-12-09 |
| Open findings | 42: 0 CRITICAL, 16 HIGH, 17 MEDIUM, 9 LOW | section 6, 2026-12-09 |
| Closed findings from v1 | 40 of 74 | section 6, 2026-12-09 |
| Open Dependabot, code-scanning, secret-scanning alerts | 0, 0, 0 | `gh api repos/sebastienrousseau/cloudcdn.pro/{dependabot,code-scanning,secret-scanning}/alerts?state=open --jq length`, 2026-12-09 |
| Open PRs, open issues | 1 (#270, the v0.0.35 release PR), 0 | `gh pr list --state open`, `gh issue list --state open`, 2026-12-09 |
| CI on `main` | green at `8833296` (Tests, Deploy, Edge header check, Edge load smoke, Scorecard) | `gh run list --branch main -L 10`, 2026-12-09 |
| Advisory audits | 0 vulnerabilities (root and `mcp/`) | `npm audit`; `npm --prefix mcp audit --audit-level=high`, session check 2026-12-09 |
| Local gate on `feat/v0.0.35` | ESLint clean; Vitest 4815 passed, 1 failed (`spdx-check`, caused only by the untracked `reports/` and `research_notes/` folders) | session run, 2026-12-09 |
| ESLint suppressions | 217 violations in 79 files (643d01f: 271 in 99) | `node` count over `eslint-suppressions.json`, 2026-12-09 |

| Milestone or work item | State | Evidence | What is left |
| --- | --- | --- | --- |
| v1 Phase 0 (v0.0.31) | DONE | PR #266, commit `20f8343`, tag v0.0.31 | Nothing in code; F1 and F4 track live residue |
| v1 Phase 1, part 1 (v0.0.32) | DONE | PR #267, commit `874cd98`, tag v0.0.32 | Operator actions unconfirmed (F4) |
| v1 Phase 1, part 2 (v0.0.33) | DONE | PR #268, commit `48aa6d6`, tag v0.0.33 | Nothing |
| Privacy Policy and Terms (v0.0.34) | DONE | PR #269, commit `8833296`, tag v0.0.34 | Nothing |
| M1 / WP-101 account deletion and retention | DONE | PR #270, `70dc379`, tag v0.0.35; live `DELETE /api/account` without a session answers 401 | Nothing |
| M1 / WP-102 privacy mailbox | DONE | Email Routing enabled, rule `privacy@` active, MX/SPF/DKIM live on the zone nameservers; test mail delivered, 2026-12-09 | Nothing |
| M1 / WP-103 stale edge copies | PARTIAL | full zone purge 2026-12-09 (tenant logo now `sandbox`); middleware fix on `feat/v0.0.36` | Deploy v0.0.36; owner binds `CLOUDFLARE_PURGE_TOKEN` (P-03) |
| M2 to M12 | OPEN | this plan | Everything in section 10 |

**Next:** v0.0.36 (M2). First task: ship the WP-103 middleware fix on
`feat/v0.0.36` and confirm `/wrangler.toml` answers 404 live.

### Earlier status

- 2026-12-09 (morning): v0.0.31 to v0.0.34 had closed 40 of 74 v1 findings; v0.0.35 open as PR #270, waiting on Email Routing.
- 2026-12-08: v1 research report scored the repository at about 4/10 on its own 10-category scale, with one live critical (S-01) and five live mediums; Phase 0 not started.

## 2. Decisions

<!-- Open decisions first: these are the ones only the owner can make. -->

### Open

| ID | Question | Options | Recommendation | Blocks |
| --- | --- | --- | --- | --- |
| D1 | What is the business model (pillars 4 and 5)? | Open core with paid features; managed SaaS on cloudcdn.pro; paid support; a mix; none (portfolio infrastructure only) | Decide before M12; until then build only the metering and entitlement seam (WP-1204). The repo states no model: `cdn/en/content/pricing.md` says there are no paid plans, while `migrations/0001_init.sql:80` keeps `free/pro/business/legacy` plan values | WP-1205, WP-1206, WP-1208 |
| D2 | Which Cloudflare Workers plan runs production, Free or Paid? | Free; Paid | Confirm now; Paid before traffic grows, because Free caps Worker invocations at 100,000/day and KV at 1,000 writes/day (CLAIMED, v1 report citing Cloudflare limits) and `docs/cloudflare-zone.md:52` designs around the Free quota | WP-203, WP-301, WP-401 sizing |
| D3 | Adopt R2 as the tenant blob store and keep git for operator config only? | Yes at v0.0.39; later; never | Yes at v0.0.39: it closes A-03 and A-04 and makes uploads visible without a deploy | WP-501, WP-502 |
| D4 | Retire the legacy single-admin dashboard login and the KV token and passkey registries? | Retire after admin moves to D1 sessions with a role; keep both stacks | Retire in v0.0.40 | WP-603 |
| D5 | Which new dependencies are approved by name for later milestones? | `@modelcontextprotocol/sdk` v2, `agents`, `@cloudflare/workers-oauth-provider` (WP-1201); a Sigstore verifier (WP-1202); none | Decide each at its milestone; nothing is needed before M12 | WP-1201, WP-1202 |
| D6 | Video: adopt Cloudflare Stream or delete `/api/stream`? | Stream (paid); delete | Delete: the current HLS output is byte slices players cannot decode (F9) | WP-1207 |
| D7 | Are the retention periods right: sign-up attempts 30 days, audit events 1 year, sessions and email codes at expiry? | As proposed; shorter; longer | Accept as proposed; they are the periods v0.0.35 publishes in the Privacy Policy | WP-101 |
| D8 | Which CRA role does the project take, manufacturer or open-source steward? | Manufacturer; steward; take legal advice first | Plan as a manufacturer and take legal advice; the steward reporting date is contested (CLAIMED, v1 report) | WP-1101 |
| D9 | Keep tenant images on `cloudcdn.pro` and move authenticated surfaces to a separate origin such as `app.cloudcdn.pro`? | Same origin with sandbox CSP and `__Host-` cookies (shipped); add `app.` origin later | Keep the shipped same-origin posture; revisit if a tenant console ships | WP-1208 |
| D10 | Replace the raster-in-SVG `cloudcdn.svg` logo (664,518 B) with a vector or 256/512 px raster siblings? | Replace; keep | Replace; the new file is committed to cloudcdn.pro first, under a new versioned name | WP-206 |
| D11 | Delete the Pages project after the Workers cutover? | Delete after one clean release; keep as cold standby | Delete after one clean release, as its own step; irreversible | WP-701 |
| D12 | Merge v0.0.35 before `privacy@cloudcdn.pro` receives mail? | Wait for Email Routing; merge now; drop the address from v0.0.35 | Wait: merging now publishes a contact address that bounces | WP-101 |

### Made

| ID | Decision | Date | Effect on the plan |
| --- | --- | --- | --- |
| D13 | Merge #265 (v0.0.30) first, then ship Phase 0 as v0.0.31 | 2026-12-08 | Phase 0 shipped as PR #266 |
| D14 | The `/dist/` catalogue is public | 2026-12-08 | S-24 closed in v0.0.32 |
| D15 | Remove the pricing tiers, SLA and SSO claims until billing exists | 2026-12-08 | D-03 closed in v0.0.32; `cdn/en/content/pricing.md` says there are no paid plans |
| D16 | Approve `@simplewebauthn/server` 14.1.0 by name, pinned exactly | 2026-12-08 | S-23 closed in v0.0.33 |
| D17 | Go public now (`LAUNCH_PUBLIC = "1"`) | 2026-12-08 | v0.0.33; sign-up live since 2026-12-09 |
| D18 | Ship the #268 site images as they are | 2026-12-08 | No rework item |
| D19 | Activate Cloudflare Zero Trust Free and delete the Access app "CloudCDN - Sign-up (Phase 0 gate)"; keep the two Access apps on `*.cloudcdn-pro.pages.dev` and `*.kura-pro.pages.dev` | 2026-12-09 | `/sign-up/`, `/onboarding/`, `/api/auth/*` reachable (session check, 2026-12-09); preview hosts stay gated (part of S-15) |
| D20 | Real-schema tests run on Node's built-in `node:sqlite` with the D1 migrations, instead of adding `@cloudflare/vitest-pool-workers` (not referenced anywhere in the repo) | 2026-12-09 | WP-201 extends `scripts/tests/support/sqlite-d1.js`; no new dependency |

## 3. Summary

<!-- Bottom line up front, for someone with two minutes. -->

- **What:** cloudcdn.pro is an open-source (Apache-2.0 OR MIT) asset CDN,
  DAM-style API and software catalogue that runs entirely on Cloudflare, with
  an MCP server for agents. This plan takes it from a launched but
  Pages-bound service to a Workers service with R2 storage, recovery, alerts
  and a deploy-your-own path.
- **Where it stands:** 5.9/10 average over 14 categories (section 7), held
  back most by P4 Platform and data (3) and P5 Product, DX and observability
  (3).
- **What changes:** R2 for tenant bytes (WP-501), the Workers cutover with
  asset-first routing (WP-401), and backups, alerts and a real status page
  (WP-801, WP-802, WP-901).
- **Why now:** sign-up opened on 2026-12-09, so data protection duties and
  incident detection now apply to real accounts; Cloudflare puts new
  investment into Workers, not Pages (CLAIMED, v1 report citing the
  Cloudflare blog, April 2025).
- **Cost:** 11 releases (v0.0.35 to v0.0.45) for M1 to M11, then optional
  M12 work gated on D1; effort per package in section 10 (INFERRED).

## 4. Commercial lens

<!-- The five pillars. For a pure-library plan with no commercial angle, say so
and why, in one line per pillar; do not invent one. -->

| Pillar | Answer |
| --- | --- |
| What | A CDN, DAM API and verified software catalogue that a team can run on its own Cloudflare account. The open core is everything in this repository. A paid tier could begin at SSO, audit export, per-tenant analytics, origin-pull with custom hostnames, and a hosted remote MCP, but no tier exists or is planned until D1 is made |
| Why us | The maintainer already runs the service as the image host for 84 tenant directories (`ls -d clients/*/`, 2026-12-09), holds the release-signing and trusted-publishing setup (`KEYS.asc`, `.github/workflows/release.yml`), and ships the MCP server |
| Why now | Sign-up opened 2026-12-09; MCP spec 2026-07-28 made remote stateless servers the norm (CLAIMED, v1 report); EU CRA reporting applies from 2026-09-11 and in full from 2027-12-11 (CLAIMED, v1 report citing the European Commission) |
| Why this investment | M1 to M11 de-risk what already runs (data protection, recovery, detection, cost per request); they add no product surface. M12 items each name the pillar they serve and wait for D1 if they need revenue |
| Expected returns | Undefined: the repository states no monetisation model (D1). Until D1, returns are measured as de-risking (open findings, section 6) and adoption (tenants, MCP installs), not revenue |

**Not in scope commercially:** telemetry in the MCP server or the generated
clients; gating security fixes, data export or account deletion behind a paid
tier; any image host other than cloudcdn.pro for the project's own assets.

## 5. Method and evidence

- **Read:** `reports/CloudCDN 2027 roadmap research.md` (v1, 2026-12-08);
  the nine notes under `research_notes/CloudCDN 2027 roadmap research/`
  (competitor note used for section 9); `CHANGELOG.md` sections 0.0.30 to
  0.0.35; `docs/releases/v0.0.31.md` to `v0.0.35.md`; `AGENTS.md`;
  `docs/adr/0005-migrate-pages-to-workers-static-assets.md`; `wrangler.toml`;
  `SECRETS.md`; `docs/cloudflare-zone.md`; `package.json`;
  `.github/workflows/*.yml`; `eslint-suppressions.json`; `vitest.config.js`;
  and the source files cited per finding, at `8833296` plus the
  `feat/v0.0.35` tree (now `9ba212a`), on 2026-12-09.
- **Run:** the commands below, on 2026-12-09. Live checks used only
  `curl -s -o /dev/null -w` against cloudcdn.pro and its Pages host.

| Command | Result | Date |
| --- | --- | --- |
| `gh api .../{dependabot,code-scanning,secret-scanning}/alerts?state=open --jq length` | 0, 0, 0 | 2026-12-09 |
| `gh pr list --state open`; `gh issue list --state open` | 0; 0 | 2026-12-09 |
| `gh api repos/sebastienrousseau/cloudcdn.pro/rulesets/<id>` | required checks: README template, Link check, Markdown, MkDocs manual, ci / CI, MCP Server Tests and Audit (Node 24), responsive-variants, accessibility; plus required signatures, no deletion, no force push | 2026-12-09 |
| `gh run view <deploy run> --log` | `CLOUDFLARE_PURGE_TOKEN not set; skipping shared-asset purge` | 2026-12-09 |
| `gh secret list` | only `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | 2026-12-09 |
| `curl https://cloudcdn.pro/wrangler.toml` | 200, `application/toml`, 6,351 B, `age: 125823` (the v0.0.29 file is 6,351 B); with `?nocache=<n>`: 404 | 2026-12-09 |
| `curl .../clients/cloudcdn/v1/logos/cloudcdn.svg` | HIT, `age: 730250`, CSP without `sandbox`; with a fresh query: MISS, CSP `default-src 'none'; ... sandbox` | 2026-12-09 |
| `curl .../clients/cloudcdn/v1/logos/cloudcdn.svg?x=<new>` twice | MISS then HIT per distinct query string | 2026-12-09 |
| `curl https://cloudcdn.pro/cloudcdn/v1/logos/cloudcdn.svg` | 200, 664,518 B | 2026-12-09 |
| `curl -q -sI https://cloudcdn-pro.pages.dev/` | 301 to `https://cloudcdn.pro/` (an earlier run without `-q` followed the redirect and read 200) | 2026-12-09 |
| `curl https://cloudcdn.pro/api/analytics`; `/api/health?deep=1` | 401; 401 | 2026-12-09 |
| `curl https://cloudcdn.pro/api/nope` | 404, `application/problem+json`, `x-api-version: 2026-04-01`, `x-request-id` set | 2026-12-09 |
| `curl 'https://cloudcdn.pro/api/lqip?url=/%5Cevil.example/x.png'` | 400 | 2026-12-09 |
| `curl https://cloudcdn.pro/` | 8,454 B, `cf-cache-status: DYNAMIC`, CSP starts `default-src 'self'` and ends `report-to csp-endpoint` | 2026-12-09 |
| `curl https://cloudcdn.pro/api-reference/clients/typescript.ts` | `content-type: video/mp2t` | 2026-12-09 |
| `curl https://cloudcdn.pro/content/account` | 404 (v0.0.35 not deployed) | 2026-12-09 |
| `wc -l functions/_middleware.js functions/api/_shared.js functions/api/pipeline.js 'functions/api/storage/[[path]].js'` | 566, 759, 580, 578 | 2026-12-09 |
| `grep -rn "v8 ignore" functions mcp/lib \| wc -l` | 57 | 2026-12-09 |
| `grep -rn "skip ci" functions/` | 9 commit messages in 6 files | 2026-12-09 |
| `npx markdownlint-cli2 docs/IMPLEMENTATION-PLAN.md`; `node scripts/link-check.mjs` | see section 15 history entry for v2 | 2026-12-09 |

- **Not done:** the full test suite was not re-run for this plan (memory
  limits; the session result above is quoted). No Cloudflare dashboard,
  zone, D1, Access or DNS setting was read directly; those facts come from
  the session checks the owner and agent ran on 2026-12-09 and are labelled
  so. Performance was not measured beyond response sizes and cache status:
  no p95 latency, no quota usage. The OpenSSF Scorecard value was not
  fetched. The `*.workers.dev` helper Workers were not probed (F4).
- **Provenance:** each finding carries VERIFIED, READ, CLAIMED or INFERRED.
  "Session check" means the owner or agent ran it on 2026-12-09 and this
  plan quotes it.

## 6. Findings

<!-- Every defect the audit found, one row each. A finding is fixed by exactly
one work item. Corrections to earlier findings stay, marked WRONG-PREMISE. -->

IDs A-, P-, S- and D- come from the v1 report (architecture, performance,
security, DX audits); F-numbers are new in v2. Re-verification on 2026-12-09
found S-15 WRONG-PREMISE (see Corrections). Severity below is today's, which can differ
from v1.

### Open findings

| ID | Severity | Category | Finding | Evidence | Provenance | Fixed by |
| --- | --- | --- | --- | --- | --- | --- |
| S-20 | HIGH | P3 | `privacy@cloudcdn.pro`, which v0.0.35 publishes as the privacy contact, cannot receive mail: the zone has a null MX and `v=spf1 -all`. Security reports already go to GitHub private vulnerability reporting (v0.0.32) | session DNS check 2026-12-09; `cdn/en/content/privacy.html` (`feat/v0.0.35`) | VERIFIED (session) | WP-102 |
| P-03 | HIGH | P2 | Deploys do not purge the edge, so `/shared/*` and `/cdn/shared/*` serve old JS after a release: the purge step skips because `CLOUDFLARE_PURGE_TOKEN` is unset | deploy log 2026-12-09; `.github/workflows/deploy.yml:188` | VERIFIED | WP-103 |
| P-02 | HIGH | P2 | Every distinct query string on a static asset is a cache MISS that invokes the Function, and the zone rate rule excludes `/stocks/`, `/clients/`, `/cdn/`: a cheap way to spend the Free invocation quota | `curl ...cloudcdn.svg?x=<n>` MISS then HIT, 2026-12-09; `docs/cloudflare-zone.md:23` | VERIFIED | WP-203 |
| P-04 | HIGH | P2 | The homepage logo `cloudcdn/v1/logos/cloudcdn.svg` is a base64 PNG inside SVG, 664,518 B on the wire for a 28 px image | `curl -w %{size_download}`, 2026-12-09 | VERIFIED | WP-206 |
| A-14 | HIGH | C6 | Tests mock D1, KV and `fetch`; coverage is opt-in (`all: false`) and 57 `v8 ignore` pragmas remain; only the two v0.0.35 tests run against the real schema | `vitest.config.js:103`; grep count 2026-12-09; `scripts/tests/support/sqlite-d1.js` | READ | WP-201 |
| A-03 | HIGH | P1 | Storage, batch, pipeline, zone and rule writes commit to `main` with `[skip ci]`, so uploads are not live until the next human deploy and skip the signature gate | `functions/api/storage/[[path]].js:358,483`; `storage/batch.js:204-205`; `pipeline.js:522-523`; `core/zones.js:162`; `core/zones/[[id]].js:157`; `core/rules.js:113` | READ | WP-501 |
| A-04 | HIGH | P4 | Git is the only blob store: no private storage, no multipart upload, signed URLs proxy public paths | `functions/api/signed.js`; `functions/api/storage/[[path]].js` | READ | WP-501 |
| F8 | HIGH | P4 | `POST /api/core/zones/{id}/domains` adds custom domains through the Pages Projects Domains API, so a Pages decommission would orphan every tenant domain | `functions/api/core/zones/[[id]].js:191-202`; v1 report ADR correction 2 | READ | WP-402 |
| A-06 | HIGH | P3 | Two auth stacks: legacy dashboard password and KV `cdnsk_` tokens and KV passkeys beside D1 sessions and API keys | `functions/dashboard/_middleware.js:163`; `functions/api/tokens.js`; `functions/api/passkeys/index.js` (470 lines) | READ | WP-603 |
| D-08 | HIGH | P4 | No D1 backup, restore drill, RPO or RTO; migrations are applied by hand, so there is no migration ledger | `migrations/0001` to `0003`; no `d1 migrations apply` in `.github/workflows/` (grep, 2026-12-09) | READ | WP-901 |
| D-07 | HIGH | P5 | No alerting; the homepage shows a static "All systems operational"; edge checks run after deploy and cannot block | `cdn/en/index.html:883`; `.github/workflows/edge-headers.yml`, `edge-load-smoke.yml` | READ | WP-802 |
| D-10 | HIGH | P5 | No deploy-your-own path: no `.dev.vars.example`, no seed, no ordered provisioning, maintainer IDs in `wrangler.toml` | `wrangler.toml`; repo tree 2026-12-09 | READ | WP-1001 |
| D-11 | HIGH | P5 | No tenant console: the dashboard is a single-admin console; D1 users have only onboarding and (from v0.0.35) the Account page | `cdn/en/dashboard/index.html`; `cdn/en/content/account.html` (`feat/v0.0.35`) | READ | WP-1208 |
| A-08 | HIGH | P4 | `account_zones.origin_url` and `edge_hostname` are stored and never served: no origin pull, no per-tenant hostnames | `migrations/0002_account_zones.sql`; v1 arch audit | CLAIMED | WP-1206 |
| A-09 | HIGH | P5 | RBAC is schema only: `memberships.role` is written as `owner` and never read; no invites | v1 arch audit; `functions/api/auth/signup.js` | CLAIMED | WP-1205 |
| A-10 | HIGH | P5 | Metering is global (`global-transform`, `global-chat`); `enforceCap` guards only `/api/assets/process` | `functions/api/assets/process.js:83`; `functions/api/account/_quota.js:13` | READ | WP-1204 |
| F1 | MEDIUM | P3 | Repository files (`/wrangler.toml`, `/AGENTS.md`, `/SECRETS.md`, `/package.json`, `/migrations/0001_init.sql`) still answer 200 with v0.0.30 content: a miss under `/clients/` falls through to `context.next()`, and Pages' asset layer answers from a past deployment; a zone purge does not reach it, a query string does (404). Cached tenant SVGs without `sandbox` were cleared by the zone purge | `curl -q` 2026-12-09 after the purge: `/package.json` 200, `"version": "0.0.30"`, `cf-cache-status: DYNAMIC`, `age: 110676`; `functions/_middleware.js` `serveClientAsset` | VERIFIED | WP-103 |
| F3 | MEDIUM | P1 | No real end-to-end sign-up (email, Turnstile, Resend confirmation) has been confirmed in production since launch | session, 2026-12-09: owner asked, answer unknown | INFERRED | WP-104 |
| F4 | MEDIUM | P3 | The v0.0.31 and v0.0.32 operator actions are unconfirmed: migration `0003` on the remote D1, redeploys of the four helper Workers (`workers_dev = false`), and the rate-limiter `/peek` route | `CHANGELOG.md` 0.0.31 and 0.0.32 "Operator actions"; `workers/*/wrangler.toml:8-9` | INFERRED | WP-105 |
| S-19 | MEDIUM | C4 | `release.yml` has no `environment` gate with a required reviewer, no `git verify-tag`, no ancestor check on `origin/main`; the tag-injection part closed in v0.0.31 | `grep environment\|verify-tag\|is-ancestor .github/workflows/release.yml` (no match), 2026-12-09 | READ | WP-204 |
| P-11 | MEDIUM | P2 | Batch upload allows 50 files with sequential blob POSTs, above the Free 50-subrequest cap | `functions/api/storage/batch.js:26,131` | READ | WP-205 |
| P-16 | MEDIUM | P1 | The MCP `cloudcdn://manifest` resource returns the whole manifest (714 KB minified) into model context | `mcp/lib/resources/index.js:25-32`; CHANGELOG 0.0.32 | READ | WP-207 |
| F6 | MEDIUM | C2 | ADR 0005 is still "Proposed" with past targets (v0.0.25 to v0.0.27) and carries the four load-bearing errors the v1 report lists (Option B `next()`, custom domains, preview bindings, staging list) | `docs/adr/0005-migrate-pages-to-workers-static-assets.md:6-8` | READ | WP-208 |
| F7 | MEDIUM | P4 | Production runs on Cloudflare Pages, not Workers static assets as `WEBSITE-STANDARD.md` section 1 requires; Pages has no cron, queues or gradual deploys | `wrangler.toml:7` (`pages_build_output_dir = "public"`) | READ | WP-401 |
| P-14 | MEDIUM | P2 | Every HTML view and `/manifest.json` invokes a Function (`DYNAMIC`); asset paths `/clients/*` and `/stocks/*` also run the middleware | `curl /` `cf-cache-status: DYNAMIC`, 2026-12-09; `_routes.json` include `/*` | VERIFIED | WP-401 |
| S-16 | MEDIUM | P3 | Signed URLs use one global `SIGNED_URL_SECRET`, no `kid`, a 365-day default maximum TTL, and protect only public paths | `functions/api/signed.js:55-56,103,134` | READ | WP-502 |
| S-13 | MEDIUM | P3 | Legacy admin auth: one shared password as the HMAC key fallback (`DASHBOARD_SECRET \|\| DASHBOARD_PASSWORD`); `ACCOUNT_KEY` is one global bearer | `functions/dashboard/_middleware.js:163` | READ | WP-603 |
| A-11 | MEDIUM | P4 | Four files exceed the 500-line ceiling and 217 suppressed violations remain in 79 files | `wc -l` 566/759/580/578; suppressions count, 2026-12-09 | VERIFIED | WP-702 |
| D-12 | MEDIUM | P4 | No retries or idempotency on outbound GitHub, Cloudflare, Resend and OAuth calls; webhooks get one attempt unless the optional queue is bound; metered `POST /api/assets/process` can double-charge on retry | v1 DX audit; CHANGELOG 0.0.32 "Spec accuracy" | READ | WP-902 |
| D-15 | MEDIUM | P6 | The axe gate covers two pages (home, dashboard), served without the middleware | `.github/workflows/test.yml:255-256` | READ | WP-1003 |
| S-27 | MEDIUM | P3 | No declared support period or CRA Art. 14 procedure in `SECURITY.md`; no `security.txt` in the repo (the live file comes from outside the repo); SBOM not attached to releases | `grep -i "support period\|Art. 14" SECURITY.md` (none); `git ls-files` (no `.well-known/`); `test.yml:162-168` | READ | WP-1101 |
| F9 | MEDIUM | P1 | `/api/stream` serves raw MP4 byte ranges as HLS segments, which players cannot decode | `functions/api/stream.js:8,20,87` | READ | WP-1207 |
| F10 | MEDIUM | P5 | The MCP server is stdio only on `@modelcontextprotocol/sdk` ^1.12.0; no remote endpoint, OAuth or Server Card for the 2026-07-28 spec | `mcp/index.js`, `mcp/server.js` (`StdioServerTransport`); `mcp/package.json:49` | READ | WP-1201 |
| F5 | LOW | P4 | The retention purge runs only when someone signs in or signs up (at most every 10 minutes per isolate); with no traffic, nothing is purged | `functions/api/auth/_retention.js:21` (`feat/v0.0.35`) | READ | WP-602 |
| A-12 | LOW | P1 | `/api/ai/background-remove` is still a 501 stub; `/api/logs` stays until its 2027-03-08 sunset | `functions/api/ai/background-remove.js:5,10`; `functions/api/logs.js:14-19` | READ | WP-205 |
| P-13 | LOW | P2 | `/api/search` checks its rate limit before its cache, so cached answers still cost a limiter call | `functions/api/search.js:185,214` | READ | WP-205 |
| S-28 | LOW | P3 | The dashboard allows access without a password when `Host` starts with `localhost` or `127.0.0.1`, which trusts a request header | `functions/dashboard/_middleware.js:165-168` | READ | WP-205 |
| D-14 | LOW | C2 | Docs drift: `docs/mcp.md:8` says 50 tools while 45 `server.tool(` calls exist (42 tools plus aliases per CHANGELOG 0.0.32); `typescript.ts` is served as `video/mp2t`; MkDocs builds in CI but its publishing was not confirmed | grep 2026-12-09; `curl` 2026-12-09 | VERIFIED | WP-1002 |
| A-13 | LOW | C6 | Helper Workers import Pages source (`../../../functions/api/*.js`) and have no lockfiles of their own | `workers/rate-limiter/src/index.js:12`; `workers/usage-meter/src/index.js:14` | READ | WP-601 |
| P-08 | LOW | P2 | `/clients/<project>/...` may cost two ASSETS fetches and miss tag-based purge (not re-verified in v2) | v1 perf audit; `functions/_middleware.js:507-523` | CLAIMED | WP-702 |
| P-15 | LOW | C6 | CI jobs check out the full tree of binaries; no sparse checkout | `grep sparse-checkout .github/workflows` (none), 2026-12-09 | READ | WP-1102 |
| S-26 | LOW | C7 | Supply-chain residue: `deploy.yml` `fetch-depth: 20`; unpinned `npx @cyclonedx/cyclonedx-npm`; no lockfiles in `workers/*`; Dependabot covers only root npm, `mcp/` npm and Actions; `KEYS.asc` is an allowed-signers file | `deploy.yml:39`; `test.yml:163`; `.github/dependabot.yml:10,49,87` | READ | WP-1102 |

### Closed findings

| ID | Severity (v1) | Finding | Closed by | Evidence | Provenance |
| --- | --- | --- | --- | --- | --- |
| S-01 | CRITICAL | Storage path traversal to repo writes | v0.0.31 (#266) | `functions/api/storage/_path.js`; `[[path]].js:20,348,365` use `githubContentsUrl` | READ |
| A-01 / S-03 | CRITICAL | Tenant slug takeover | v0.0.32 (#267) | `migrations/0003_slug_uniqueness.sql`; `functions/api/_legacy-tenants.json` | READ |
| P-01 | CRITICAL | KV analytics writes on every asset miss | v0.0.31 (#266) | CHANGELOG 0.0.31; `/api/analytics` 401 live 2026-12-09 | VERIFIED |
| A-02 / S-02 | HIGH | Wildcard `write` scope, cross-tenant purge and reads | v0.0.32 (#267) | CHANGELOG 0.0.32 "Scopes and purge" | READ |
| A-05 | HIGH | Session cookie name collision | v0.0.33 (#268) | `__Host-cdn_session`, `__Host-cdn_admin` in `functions/api/auth/_lib.js` | READ |
| A-07 | HIGH | 14 broken MCP tools | v0.0.32 (#267) | 8 tools removed, others fixed (CHANGELOG 0.0.32); contract tests move to A-14 | READ |
| A-15 | MEDIUM | Deploy not gated on tests; Node 20 | v0.0.32 (#267) | `deploy.yml:91-119` waits for Tests; Node 24 in workflows | READ |
| P-05 | HIGH | Upload crash above about 120 KB | v0.0.31 (#266) | CHANGELOG 0.0.31 | READ |
| P-06 / S-11 | HIGH | Chat abuse and global quota charge | v0.0.31 (#266) | CHANGELOG 0.0.31 "Concierge abuse" | READ |
| P-07 | MEDIUM | In-place sort of the shared manifest | v0.0.32 (#267) | CHANGELOG 0.0.32 "Manifest" | READ |
| P-09 | MEDIUM | Trace headers on cached responses | v0.0.32 (#267) | CHANGELOG 0.0.32 | READ |
| P-10 | MEDIUM | Three DO calls per transform | v0.0.32 (#267) | CHANGELOG 0.0.32 "Performance" | READ |
| P-12 | LOW | D1 write per authenticated request | v0.0.32 (#267) | CHANGELOG 0.0.32 "Performance" | READ |
| S-04 | HIGH | Same-origin stored XSS from uploads | v0.0.32 (#267) | sandbox CSP on a fresh fetch, 2026-12-09 (cached copies: F1) | VERIFIED |
| S-05 | HIGH | OAuth account pre-hijacking | v0.0.32 and v0.0.33 | `__Host-oauth_state`, PKCE, Apple nonce (CHANGELOG) | READ |
| S-06 | MEDIUM | Revoked credentials resurrect | v0.0.31 (#266) | CHANGELOG 0.0.31 "Revocation" | READ |
| S-07 | MEDIUM | Admin session forgery from passkey challenges | v0.0.31 (#266) | `functions/api/passkeys/index.js:36` challenge domain | READ |
| S-08 | MEDIUM | SSRF via relative-URL bypass | v0.0.31 (#266) | `/api/lqip?url=/%5Cevil.example/x.png` 400, 2026-12-09 | VERIFIED |
| S-09 | MEDIUM | `/api/analytics` unauthenticated | v0.0.31 (#266) | 401 live, 2026-12-09 | VERIFIED |
| S-10 | MEDIUM | Argon2id hasher public on `workers.dev` | v0.0.31 in config | `workers/*/wrangler.toml:8-9`; live redeploy unconfirmed (F4) | READ |
| S-12 | MEDIUM | Lockout bypass, OTP race | v0.0.32 (#267) | CHANGELOG 0.0.32 | READ |
| S-14 | MEDIUM | Limiters fail open | v0.0.32 (#267) | CHANGELOG 0.0.32 "Fail closed" | READ |
| S-17 | MEDIUM | Repository root served | v0.0.31 (#266) | `wrangler.toml:7`; `scripts/build-public.mjs:58`; uncached request 404 on 2026-12-09 (cached copies: F1) | VERIFIED |
| S-18 | MEDIUM | CSP without `default-src` | v0.0.33 (#268) | live CSP 2026-12-09 | VERIFIED |
| S-21 | MEDIUM | MCP path, redirect and secret handling | v0.0.32 (#267) | CHANGELOG 0.0.32 "MCP server" | READ |
| S-22 | MEDIUM | Non-constant-time secret comparison | v0.0.31 and v0.0.32 | `functions/api/_secrets.js` used across 9 files | READ |
| S-23 | LOW | WebAuthn verification gaps | v0.0.33 (#268) | `@simplewebauthn/server` 14.1.0 | READ |
| S-24 | MEDIUM | Marketplace gate bypass | v0.0.32 (#267), D14 | `/dist/` and `/cdn/en/dist/_dist.json` 200 by design, 2026-12-09 | VERIFIED |
| S-25 | LOW | Webhook redirects, log-tail tenancy, session in URL | v0.0.32 (#267) | CHANGELOG 0.0.32 | READ |
| D-01 | CRITICAL | MCP env var sent self-hosters' keys to production | v0.0.31 (#266) | `mcp/lib/api-client.js:52` | READ |
| D-02 | HIGH | `ACCESS_KEY` documented, never read | v0.0.32 (#267) | CHANGELOG 0.0.32 "Read-only ACCESS_KEY" | READ |
| D-03 | HIGH | Concierge advertised a non-existent offer | v0.0.32 (#267) | `cdn/en/content/pricing.md` | READ |
| D-04 | HIGH | Correlation ids did not correlate | v0.0.33 (#268) | `x-request-id` on `/api/nope`, 2026-12-09 | VERIFIED |
| D-05 | HIGH | Six error shapes, no Problem Details | v0.0.33 (#268) | `application/problem+json` live, 2026-12-09 | VERIFIED |
| D-06 | HIGH | Health checks omitted D1 and helpers | v0.0.32 (#267) | `functions/api/health.js:137-146` | READ |
| D-09 | MEDIUM | OpenAPI incomplete | v0.0.33 (#268) | spec-sync at 100% both ways; 61 paths in `openapi.json` (`feat/v0.0.35`) | READ |
| D-13 | MEDIUM | Analytics schema could not bill | v0.0.33 (#268) | CHANGELOG 0.0.33 "Account dimension" | READ |
| F2 | MEDIUM | Account deletion by email request only; retention unbounded | v0.0.35 (#270) | live `/content/account` 200 and `DELETE /api/account` 401, 2026-12-09 | VERIFIED |

### Corrections

| ID | Severity | Finding as raised | Evidence it was wrong | Provenance | Fixed by |
| --- | --- | --- | --- | --- | --- |
| S-15 | WRONG-PREMISE | `https://cloudcdn-pro.pages.dev/` answers 200 instead of redirecting | The measuring curl followed redirects (a curl config file); `curl -q -sI https://cloudcdn-pro.pages.dev/` answers 301 to `https://cloudcdn.pro/`, 2026-12-09 | VERIFIED | none needed; WP-202 keeps only the live probe |

## 7. Scorecard and the 10/10 bar

<!-- The eight REPO-STANDARD.md categories, then product categories the
project needs (correctness, performance, observability, accessibility, SEO...).
A category is 10 only when every condition holds and its gate is a required
check on the default branch. -->

Scored 2026-12-09 with the `REPO-STANDARD.md` rubric (0 nothing; 1 to 3
stub; 4 to 6 partial or not enforced; 7 to 8 solid and enforced; 9 enforced
and documented; 10 nobody needs to ask). No category is excluded as
unmeasured; P2 rests on sizes and cache status only, so it is capped at its
measured evidence.

| # | Category | Score | Evidence for the score | Gate that holds it |
| --- | --- | --- | --- | --- |
| C1 | Identity and README | 8 | Canonical README with badge row and demo, checked by `scripts/readme-check.sh`; costs: doc claims drift (D-14) | README template (required) |
| C2 | Documentation | 7 | `docs/` root, MkDocs manual, `DEVELOPMENT.md`, `ARCHITECTURE.md`, five ADRs, link check; costs: ADR 0005 stale (F6), MkDocs publishing unconfirmed, tool-count drift (D-14) | MkDocs manual, Link check, Markdown (required) |
| C3 | Build and install UX | 6 | `Makefile` with `make check`; MCP FHS install contract smoke-tested in CI (`test.yml:121`); costs: no deploy-your-own path for the service (D-10) | ci / CI (required) |
| C4 | Releases and pre-built binaries | 6 | Signed tags, Keep-a-Changelog, release notes per version, npm trusted publishing with provenance; costs: no SBOM or attestation on releases, no environment gate (S-19), no immutable releases | none for release integrity |
| C5 | Packaging and distribution | 6 | MCP on npm with provenance, container image smoke-tested (`test.yml:137`), `docs/packaging.md`; costs: no Dependabot for docker, no Repology-tracked packages (not expected for a service) | MCP Server Tests and Audit (required) |
| C6 | Quality gates in CI | 6 | ESLint with complexity and Halstead ceilings, a shrinking suppressions baseline, coverage thresholds 99/95/99/100, MCP fuzz-corpus replay; costs: `all: false` coverage, mocked bindings (A-14), 57 `v8 ignore` | ci / CI (required) |
| C7 | Supply chain and security | 7 | Actions pinned by SHA, required signatures, CodeQL, secret scanning with push protection, Scorecard workflow, 0 open alerts; costs: S-19, S-26, S-27 | ruleset required signatures; Tests (not in the required list) |
| C8 | Community and governance | 8 | `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `GOVERNANCE.md`, `SUPPORT.md`, `CITATION.cff`, `AGENTS.md`, `.editorconfig`, `.devcontainer/`, markdownlint; costs: no `.pre-commit-config.yaml`, one maintainer | Markdown (required) |
| P1 | Correctness and API contract | 5 | Problem Details on every error, OpenAPI at 100% both ways, real-schema tests for deletion and retention; costs: `[skip ci]` writes never deploy (A-03), pseudo-HLS (F9), 501 stub (A-12), sign-up unconfirmed end to end (F3) | ci / CI (spec-sync test) |
| P2 | Performance and cost | 5 | Edge cache, minified manifest, single-DO transform check; costs: query strings bust the cache (P-02), 664 KB logo (P-04), stale shared JS (P-03), every HTML view invokes a Function (P-14); no latency SLO gate | none blocking (Edge load smoke runs after deploy) |
| P3 | Edge security and privacy | 6 | Phase 0 and 1 closed: canonical storage paths, constant-time secrets, fail-closed limiters, sandbox CSP, Trusted Types, WebAuthn, Privacy Policy; costs: S-20, F1, F2, S-15, A-06, S-13, S-16, S-27 | Tests and ci / CI; no live probe gate |
| P4 | Platform and data | 3 | D1, DOs, AE and Vectorize in use; costs: git as blob store (A-04), Pages not Workers (F7), no backups or migration ledger (D-08), files over 500 lines (A-11), custom domains tied to Pages (F8) | none |
| P5 | Product, DX and observability | 3 | Request ids correlate, AE insights per tenant, Account page in v0.0.35; costs: no alerting or status page (D-07), no deploy-your-own (D-10), no tenant console (D-11), global metering (A-10), schema-only RBAC (A-09), stdio-only MCP (F10) | none |
| P6 | Accessibility | 6 | Blocking axe WCAG 2.2 AA on two pages; costs: sign-up, onboarding, Account, API reference, `/dist/` and RTL locales unaudited (D-15) | accessibility (required) |

Average: (8 + 7 + 6 + 6 + 6 + 6 + 7 + 8 + 5 + 5 + 6 + 3 + 3 + 6) / 14 =
82 / 14 = 5.9.

### P4. Platform and data: the 10/10 bar

1. Production runs as one Worker with static assets and a route on
   `cloudcdn.pro`; the Pages project is deleted (WP-401, WP-701).
2. Tenant bytes live in R2; `grep -rn "skip ci" functions/` returns nothing
   (WP-501).
3. A D1 restore from Time Travel has been drilled, with RPO and RTO recorded
   in `docs/`, and a nightly export to R2 runs from a Cron Trigger (WP-901).
4. Migrations apply from CI with `wrangler d1 migrations apply`, so the D1
   ledger matches `migrations/` (WP-901).
5. No file in `functions/` exceeds 500 lines and `eslint-suppressions.json`
   holds no `max-lines` entry (WP-702).

**Gate:** ci / CI (lint baseline and a test that the ledger matches
`migrations/`), plus a scheduled restore-drill workflow that fails when the
last drill is older than 90 days.

### P5. Product, DX and observability: the 10/10 bar

1. Burn-rate alerts on a published SLO fire to a webhook that opens a GitHub
   issue (WP-802).
2. The homepage status reflects deep health and synthetic checks, not static
   HTML (WP-802).
3. A fork serves its first asset in under 30 minutes following one document,
   timed in CI from a clean runner with a fixture account (WP-1001).
4. Metering and entitlements are per account through one `entitlements()`
   function (WP-1204).
5. Roles in `memberships` are read and enforced, with invites (WP-1205).

**Gate:** a deploy-your-own job in ci / CI and an alert-routing test; until
D1 is made, items 4 and 5 cap P5 at 8.

### P1. Correctness and API contract: the 10/10 bar

1. Every storage write is visible within 5 seconds, tested against R2 in the
   integration tier (WP-501).
2. Every MCP tool has a contract test that calls the real handler module
   (WP-201).
3. No endpoint returns 501; no documented endpoint serves output its clients
   cannot use (WP-205, WP-1207).
4. A scheduled synthetic sign-up (email code, Turnstile test mode on a
   preview, Resend sandbox) passes daily (WP-104).

**Gate:** ci / CI, plus the scheduled synthetic sign-up job.

### P2. Performance and cost: the 10/10 bar

1. `/clients/*`, `/stocks/*` and `/shared/*` cost zero Worker invocations
   (WP-401), and the cache key ignores query strings on static extensions
   (WP-203).
2. Deploys purge changed shared assets, checked by comparing edge and HEAD
   hashes after deploy (WP-103).
3. The homepage transfers under 100 KB in total, logo included (WP-206).
4. p95 cached TTFB meets one published SLO, measured by a scheduled job that
   fails on breach (WP-801).

**Gate:** Edge header check and Edge load smoke made blocking for the next
deploy, plus the SLO job.

### P3. Edge security and privacy: the 10/10 bar

1. Zero open HIGH or CRITICAL findings in section 6.
2. One auth stack: D1 sessions and API keys only (WP-603).
3. The non-canonical Pages host redirects or refuses, proved by a live probe
   in `edge-headers.yml` (WP-202).
4. Every published contact address accepts mail, probed monthly (WP-102).
5. `SECURITY.md` states a support period and an Art. 14 procedure; a
   `security.txt` with `Expires` lives in the repo and CI fails 30 days
   before expiry (WP-1101).

**Gate:** Tests plus Edge header check, both required.

### C6. Quality gates in CI: the 10/10 bar

1. Coverage runs with `all: true` and no `v8 ignore` pragma without a
   written reason (WP-201).
2. Handlers that touch D1 run against the real migrations in the
   integration tier (WP-201).
3. Helper Workers build and test in CI from their own entry points (WP-601).

**Gate:** ci / CI (required).

### Score history

| Date | Average | Change and reason |
| --- | --- | --- |
| 2026-12-09 | 5.9 | v2 rescoring on the REPO-STANDARD rubric, 14 categories, after v0.0.31 to v0.0.34 closed 40 findings |
| 2026-12-08 | about 4 | v1 report, its own 10-category scale (not comparable category by category) |

## 8. Ceilings code cannot lift

| Item | Today | Ceiling now | What lifts it |
| --- | --- | --- | --- |
| OpenSSF Scorecard Code-Review | not fetched | low with one maintainer approving their own PRs | a second maintainer reviewing PRs |
| Zone, DNS, Access, Email Routing and token changes | owner only (AGENTS.md section 14.3) | every zone fix waits for the owner (WP-102, WP-103, WP-203) | none; handover scripts keep the wait short |
| Workers Free quotas: 100,000 invocations/day, 1,000 KV writes/day (CLAIMED, v1 report) | plan not confirmed (D2) | traffic growth beyond Free limits | D2 (Paid plan) |
| Cloudflare edge eviction | not operator-controlled | cache-hit ratio limited by key design only | nothing; WP-203 normalises keys |
| Cron on Pages Functions | none | retention runs only on traffic (F5) | the Workers migration (WP-401, WP-602) |
| CRA steward reporting date | contested (CLAIMED, v1 report) | compliance plan rests on an assumption | legal advice (D8) |
| P5 product score | 3 | 8 while D1 is open | D1 (business model) |

## 9. Market and alternatives

Figures come from the v1 report and its competitor note (2026-12-08) and
were not re-measured for v2.

| Alternative | Adoption | Best at | Where CloudCDN differs or loses |
| --- | --- | --- | --- |
| Cloudinary | Plans from Free to Plus $99/month to Enterprise; MCP on the free plan (report, 2026-12-08) | Transforms, DAM, six hosted OAuth MCP servers | CloudCDN loses on breadth and hosted MCP; differs by running on the customer's own Cloudflare bill under an OSI licence |
| ImageKit | Free plan, Lite $9, Pro $89 (report, 2026-12-08) | DAM plus hosted MCP, `llms.txt` and Markdown docs | Same gaps as above; CloudCDN has no hosted MCP yet (F10) |
| Cloudflare Images | 5,000 unique transformations free, then $0.50 per 1,000 (report, 2026-12-08) | Transforms on the platform CloudCDN already uses | CloudCDN builds on it; differs by adding tenants, a catalogue and an MCP server |
| Bunny Optimizer | $9.50 per site per month, unlimited transforms (report, 2026-12-08) | Cheap flat-rate transforms | Loses on price simplicity; differs on licence and self-hosting |
| Fastly Image Optimizer | AVIF, WebP, JPEG XL, smart crop (report, 2026-12-08) | Format breadth | Loses on format breadth |
| Sirv | Free 500 MB; Business $19/month (report, 2026-12-08) | Small-team image hosting | Comparable scale; differs on licence |
| Bynder, Frontify, Brandfolder, Aprimo | Vendr medians reported by Masset: $41k, $32k, $25k, $50k a year; Gartner 2025 Leaders include Aprimo and Bynder (report, 2026-12-08) | Enterprise DAM governance, SSO, workflows | Loses on every enterprise feature; differs on cost and openness |
| ResourceSpace, Pimcore | Open-source DAMs monetised through support, hosting and editions from about $10k to $25k a year; Pimcore uses the non-OSI POCL (report, 2026-12-08) | Self-hosted DAM | Differs by an OSI licence and edge-native deployment; loses on DAM depth |

**Gap we can own:** an OSI-licensed asset CDN and verified software catalogue
that runs on the customer's own Cloudflare account, with provenance a buyer
can check and an MCP server agents can drive.

## 10. Work packages

<!-- Grouped by milestone; one milestone per release. Every work package has
every field. IDs are stable: never renumber, mark DROPPED instead. -->

Agents prepare every package; the owner signs, pushes, merges each PR on an
explicit OK, and carries out zone, token and DNS changes. The v1 report's
Phase 2 (v0.0.36 to v0.0.40) and Phase 3 (v0.0.41 to v0.0.44) each move one
release later, because v0.0.35 became the privacy release and v0.0.36 closes
the rest of the launch hardening. Effort is INFERRED: S under a day, M one
to three days, L more.

### Milestone M1 (v0.0.35): account deletion, retention and privacy contact

Ships the work already on `feat/v0.0.35` and clears the live residue of
v0.0.31 to v0.0.34. Adds `DELETE /api/account`; breaks no caller.

#### WP-101. Ship self-serve account deletion and the retention purge

- **State:** DONE (PR #270 merged as `70dc379`, tag v0.0.35, 2026-12-09)
- **Problem:** F2: deletion is by email request and retention is unbounded; `/content/account` returns 404 (2026-12-09).
- **Change:** `DELETE /api/account` erases the user, owned accounts and every linked row in one D1 transaction; the Account page signs out or deletes after the email is typed; the retention purge deletes sign-up attempts after 30 days, audit events after 1 year, sessions and email codes at expiry; Privacy Policy and Terms move to 2026-12-09.
- **Files:** `functions/api/account/index.js`, `functions/api/auth/_erase.js`, `functions/api/auth/_retention.js`, `functions/api/auth/_lib.js`, `cdn/en/content/account.html`, `cdn/shared/account.js`, `cdn/en/content/privacy.html`, `cdn/en/content/terms.html`, `cdn/en/api-reference/openapi.json`, `scripts/tests/account-delete.test.js`, `scripts/tests/retention.test.js`, `scripts/tests/support/sqlite-d1.js`.
- **Interface:** one new endpoint.

```http
DELETE /api/account
Cookie: __Host-cdn_session=<token>
Content-Type: application/json

{"confirm": "<account email>"}
```

- **Test first:** `account-delete.test.js` and `retention.test.js` run against `node:sqlite` with the migrations and foreign keys on; they fail on `8833296`, where neither module exists.
- **Done when:** `make check` passes on the release branch, and on production `curl -s -o /dev/null -w '%{http_code}' https://cloudcdn.pro/content/account` returns 200.
- **Gate:** ci / CI (both tests), spec-sync test.
- **Breaking:** none.
- **Rollback:** revert the release commit; accounts already deleted stay deleted (irreversible for those users).
- **Effort:** S (remaining: review and merge) · **Depends on:** WP-102 (D12) · **Owner:** Sebastien Rousseau

#### WP-102. Turn on Email Routing for the privacy address

- **State:** DONE (Email Routing enabled, null MX and `v=spf1 -all` replaced, test mail delivered, 2026-12-09)
- **Problem:** S-20: the privacy address in v0.0.35 cannot receive mail.
- **Change:** enable Cloudflare Email Routing on the zone, replacing the null MX and adjusting SPF so DMARC `p=reject` still holds for outbound Resend mail; route `privacy@` to the owner's mailbox. Optionally restrict the Resend API key to sending from `cloudcdn.pro`.
- **Files:** none in the repo; `docs/cloudflare-zone.md` gains one line in the same PR (zone-posture change).
- **Interface:** `privacy@cloudcdn.pro` accepts mail.
- **Test first:** `dig +short MX cloudcdn.pro` returns `0 .` today.
- **Done when:** `dig +short MX cloudcdn.pro` lists the Email Routing hosts and a test message to `privacy@cloudcdn.pro` arrives.
- **Gate:** a monthly scheduled MX check added to `edge-headers.yml` in WP-802.
- **Breaking:** none.
- **Rollback:** disable Email Routing and restore the null MX.
- **Effort:** S · **Depends on:** none · **Owner:** Sebastien Rousseau

#### WP-103. Bind the purge token and purge the edge once

- **State:** PARTIAL (full zone purge 2026-12-09; middleware fix on `feat/v0.0.36`; token still unset)
- **Problem:** F1 (pre-fix repo files and old tenant CSP still served from cache) and P-03 (no post-deploy purge).
- **Change:** purge the zone once (done 2026-12-09: it cleared the tenant SVGs but not the repository files). The middleware now answers 404 itself for any path outside the deployed tree (`functions/_deployed.js`, kept in step with `scripts/build-public.mjs` by a test), so Pages' asset layer, which a zone purge does not reach, is never asked for one. Then the owner creates a zone-scoped Cache Purge token as the `CLOUDFLARE_PURGE_TOKEN` Actions secret so `deploy.yml` purges `/shared/` and `/cdn/shared/` on each deploy (P-03).
- **Files:** `functions/_deployed.js`, `functions/_middleware.js`, `scripts/tests/deployed-paths.test.js` (`deploy.yml:188-197` already has the purge step).
- **Interface:** none.
- **Test first:** `scripts/tests/deployed-paths.test.js` failed 9 of 13 against the fall-through (seen 2026-12-09); live, `curl -q -s -o /dev/null -w '%{http_code}' https://cloudcdn.pro/wrangler.toml` returns 200 today.
- **Done when:** that request returns 404, the cached logo carries `sandbox` in its CSP, and the next deploy log prints `purged /cdn/shared/ and /shared/`.
- **Gate:** `edge-headers.yml` gains probes for `/wrangler.toml` 404 and the tenant `sandbox` CSP (added in WP-202).
- **Breaking:** none; the first requests after the purge are cache misses.
- **Rollback:** delete the secret; the deploy step skips again.
- **Effort:** S · **Depends on:** none · **Owner:** Sebastien Rousseau

#### WP-104. Confirm one real sign-up end to end

- **State:** OPEN (owner asked on 2026-12-09; no answer recorded)
- **Problem:** F3: no production sign-up with email code, Turnstile and Resend confirmation is confirmed.
- **Change:** the owner signs up with a fresh address, confirms the email code, signs out, signs in with each provider, and deletes the account through WP-101; then add a scheduled synthetic check against a preview with Turnstile test keys and the Resend sandbox.
- **Files:** `.github/workflows/edge-headers.yml` (synthetic job), `scripts/check-signup.mjs` (new).
- **Interface:** none.
- **Test first:** the synthetic job fails today because the script does not exist.
- **Done when:** the owner records the manual run in section 1, and the scheduled job passes for 7 days.
- **Gate:** the scheduled synthetic job opens an issue on failure.
- **Breaking:** none.
- **Rollback:** disable the job.
- **Effort:** S · **Depends on:** WP-101 · **Owner:** Sebastien Rousseau

#### WP-105. Confirm the v0.0.31 and v0.0.32 operator actions

- **State:** OPEN (not confirmed in any record read on 2026-12-09)
- **Problem:** F4: migration `0003` on the remote D1, the helper Worker redeploys (`workers_dev = false`), and the rate-limiter `/peek` and `/increment-many` routes are unconfirmed.
- **Change:** a handover script `/tmp/cloudcdn.pro/verify-operator-actions.sh` lists applied D1 migrations, probes each helper `*.workers.dev` host, and prints the deployed helper versions; the owner runs it and redeploys what is missing.
- **Files:** none in the repo.
- **Interface:** none.
- **Test first:** the script prints each check as unknown until run.
- **Done when:** the remote D1 has the `uq_account_zones_slug` index and each helper `*.workers.dev` host refuses connections or returns 404.
- **Gate:** WP-901 makes migrations a CI step, which replaces this manual check.
- **Breaking:** none.
- **Rollback:** not applicable (read-only checks; redeploys roll back with `wrangler rollback`).
- **Effort:** S · **Depends on:** none · **Owner:** Sebastien Rousseau

### Milestone M2 (v0.0.36): close the launch hardening

Finishes the v1 Phase 1 items that did not ship in v0.0.32 to v0.0.35:
realistic tests, the Pages host, the cache key, release integrity, small
truth fixes, the logo, the MCP manifest resource and the amended ADR.
Removing the background-remove stub is breaking for any caller of a 501
endpoint.

#### WP-201. Integration tier on the real D1 schema, MCP contract tests, honest coverage

- **State:** OPEN (v0.0.35 adds the `node:sqlite` harness for two tests)
- **Problem:** A-14: mocks hide SQL and contract bugs; `all: false` (`vitest.config.js:103`); 57 `v8 ignore` pragmas.
- **Change:** extend `scripts/tests/support/sqlite-d1.js` into a shared integration tier for every handler that touches D1 (tenant boundaries first); add MCP contract tests that call each tool against the real handler module through an in-process `fetch`; set `all: true` and burn down `v8 ignore` with a reason per remaining pragma. No new dependency (D20).
- **Files:** `scripts/tests/support/sqlite-d1.js`, `scripts/tests/integration/*.test.js` (new), `mcp/tests/contract.test.js` (new), `vitest.config.js`.
- **Interface:** none.
- **Test first:** a tenant-boundary test that reads another account's zone through the real SQL must fail when the ownership filter is removed (mutation check).
- **Done when:** `npm run test:coverage` passes with `all: true` and `grep -rn "v8 ignore" functions mcp/lib | wc -l` is at most 10, each with a reason.
- **Gate:** ci / CI (required).
- **Breaking:** none.
- **Rollback:** revert the config change; tests stay.
- **Effort:** L · **Depends on:** WP-101 · **Owner:** Sebastien Rousseau

#### WP-202. Probe the Pages default host redirect

- **State:** OPEN (the redirect works; S-15 was WRONG-PREMISE, 2026-12-09)
- **Problem:** nothing checks the redirect, `/wrangler.toml` 404 or the tenant `sandbox` CSP on the live site, so a regression or a stale copy (F1) goes unseen.
- **Change:** add live probes to `edge-headers.yml` for the `cloudcdn-pro.pages.dev` 301, `/wrangler.toml` 404 and the tenant `sandbox` CSP, using `curl -q` or `fetch` with `redirect: "manual"`.
- **Files:** `functions/_middleware.js`, `scripts/tests/middleware*.test.js`, `scripts/check-edge-headers.mjs`.
- **Interface:** `GET https://cloudcdn-pro.pages.dev/<path>` returns 301 to `https://cloudcdn.pro/<path>`; other methods 308.
- **Test first:** the `/wrangler.toml` probe fails today (200).
- **Done when:** `curl -s -o /dev/null -w '%{http_code}' https://cloudcdn-pro.pages.dev/` returns 301.
- **Gate:** Edge header check.
- **Breaking:** none.
- **Rollback:** revert the commit.
- **Effort:** S · **Depends on:** none · **Owner:** Sebastien Rousseau

#### WP-203. Normalise the cache key on static assets

- **State:** OPEN (zone change, owner action)
- **Problem:** P-02: each new query string is a MISS that invokes the Function.
- **Change:** in the "Cache Static Assets" rule, ignore the query string for asset extensions; add a zone rate rule on `POST /api/*` only, so crates.io, docs.rs and GitHub camo fetches stay unchallenged. Handover script `/tmp/cloudcdn.pro/zone-cache-key.sh` with a read-only preflight.
- **Files:** `docs/cloudflare-zone.md` (zone posture, same PR), `scripts/check-edge-headers.mjs`.
- **Interface:** none.
- **Test first:** two requests with different `?x=` values both MISS today.
- **Done when:** the second request with a new query string returns HIT, and crawler user-agent probes return 200.
- **Gate:** Edge header check.
- **Breaking:** none for assets; any tenant relying on `?v=` cache busting must version the path instead (already the convention, CHANGELOG 0.0.34).
- **Rollback:** restore the previous rule from the zone audit log.
- **Effort:** S · **Depends on:** D2 · **Owner:** Sebastien Rousseau

#### WP-204. Gate the npm release on an environment and a verified tag

- **State:** OPEN
- **Problem:** S-19: `release.yml` has no `environment` gate, no `git verify-tag`, no ancestor check.
- **Change:** add `environment: npm-publish` with the owner as required reviewer and bind it to the trusted publisher; verify the tag against `KEYS.asc`; require `git merge-base --is-ancestor <tag> origin/main`; dry-run on a test tag.
- **Files:** `.github/workflows/release.yml`, `scripts/tests/workflow-*.test.js`.
- **Interface:** none.
- **Test first:** a workflow test asserting `environment:` and `verify-tag` in the publish job fails today.
- **Done when:** a dry run on a test tag waits for approval and refuses an unsigned tag.
- **Gate:** ci / CI (workflow test).
- **Breaking:** none.
- **Rollback:** revert the workflow change.
- **Effort:** S · **Depends on:** none · **Owner:** Sebastien Rousseau

#### WP-205. Small truth and cost fixes

- **State:** OPEN
- **Problem:** A-12 (501 stub), P-11 (batch above the subrequest cap), P-13 (search limiter before cache), S-28 (localhost `Host` bypass).
- **Change:** delete `/api/ai/background-remove` and its OpenAPI entry; cap batches at 40 on Free with bounded parallelism of 4 and one ownership query; check the search cache before the limiter; remove the `Host`-based localhost bypass and gate dev mode on an explicit env var.
- **Files:** `functions/api/ai/background-remove.js`, `functions/api/storage/batch.js`, `functions/api/search.js`, `functions/dashboard/_middleware.js`, `cdn/en/api-reference/openapi.json`, tests beside each.
- **Interface:** `POST /api/ai/background-remove` returns 404 (problem) instead of 501; `POST /api/storage/batch` caps at 40 files.

```text
413 batch_too_large  when files > 40
```

- **Test first:** tests that a 41-file batch is refused, that a cached search answer makes no limiter call, and that `Host: localhost` without the dev flag is refused; each fails today.
- **Done when:** the tests pass and spec-sync stays at 100%.
- **Gate:** ci / CI.
- **Breaking:** yes: the stub endpoint disappears and batches over 40 files fail; entries in `docs/POLICIES.md` deprecations and the release notes.
- **Rollback:** revert the commit.
- **Effort:** M · **Depends on:** none · **Owner:** Sebastien Rousseau

#### WP-206. Replace the raster-in-SVG CloudCDN logo

- **State:** OPEN (D10)
- **Problem:** P-04: 664,518 B for a 28 px logo.
- **Change:** publish a true vector (or 256/512 px AVIF and WebP siblings) under a new versioned name on cloudcdn.pro, then point the homepage at it; leave the old file in place for existing embeds.
- **Files:** `clients/cloudcdn/v1/logos/` (new file), `cdn/en/index.html`, `npm run build:locales` outputs, `manifest.json` via its generator.
- **Interface:** new asset URL `https://cloudcdn.pro/cloudcdn/v1/logos/<new name>`.
- **Test first:** a test that the homepage's logo asset is under 20 KB fails today.
- **Done when:** `curl -s -o /dev/null -w '%{size_download}'` on the new logo is under 20,000 and the homepage total is under 100 KB.
- **Gate:** ci / CI (size test).
- **Breaking:** none; the old URL keeps working.
- **Rollback:** point the homepage back at the old file.
- **Effort:** S · **Depends on:** D10 · **Owner:** Sebastien Rousseau

#### WP-207. Replace the MCP manifest resource with a summary

- **State:** OPEN
- **Problem:** P-16: `cloudcdn://manifest` returns the whole 714 KB manifest into model context.
- **Change:** return counts per project and format with paging through `assets_list`; keep the full manifest behind an explicit tool with a size warning.
- **Files:** `mcp/lib/resources/index.js`, `mcp/tests/resources.test.js`, `docs/mcp.md`.
- **Interface:** `cloudcdn://manifest` returns a summary object; a new parameter pages `assets_list`.
- **Test first:** a test that the resource body is under 16 KB fails today.
- **Done when:** the MCP suite passes at 100% coverage.
- **Gate:** MCP Server Tests and Audit (required).
- **Breaking:** yes for agents that parse the full manifest from the resource; MCP package minor bump and a CHANGELOG entry.
- **Rollback:** revert and republish.
- **Effort:** S · **Depends on:** none · **Owner:** Sebastien Rousseau

#### WP-208. Amend and accept ADR 0005

- **State:** OPEN
- **Problem:** F6: ADR 0005 is Proposed with past targets and four load-bearing errors.
- **Change:** apply the v1 report's 17 corrections (Option A preferred, custom-domain migration, `/cdn/*/dist/*` handling now that the catalogue is public, isolated preview bindings, secret inventory from `npm run lint:env`, staging list from `scripts/build-public.mjs`, Cron, Queues, gradual deploys), retarget to v0.0.37 to v0.0.41, and set Accepted after owner review.
- **Files:** `docs/adr/0005-migrate-pages-to-workers-static-assets.md`, `docs/adr/README.md`.
- **Interface:** none.
- **Test first:** not applicable (document); the link check covers it.
- **Done when:** the ADR status reads Accepted with a date, and its targets match section 11.
- **Gate:** Markdown, Link check (required).
- **Breaking:** none.
- **Rollback:** revert the document.
- **Effort:** S · **Depends on:** none · **Owner:** Sebastien Rousseau

### Milestone M3 (v0.0.37): Workers spike and isolated preview

Builds the Worker with Option A next to Pages and proves parity before any
traffic moves. No caller sees a change.

#### WP-301. Build the Worker and run the parity suite

- **State:** OPEN
- **Problem:** enables F7 (no finding of its own).
- **Change:** `wrangler pages functions build` into `.worker-build/`, `wrangler.jsonc` with static assets from `public/`, a `cloudcdn-pro-preview` environment with its own KV, D1, AE dataset and DO classes and no `AUTH_HASHER`; `scripts/parity-check.mjs` compares status, headers and body hashes between `workers.dev` and `cloudcdn.pro`.
- **Files:** `wrangler.jsonc` (new), `scripts/parity-check.mjs` (new), `.github/workflows/deploy.yml`, `package.json` scripts.
- **Interface:** a preview host on `workers.dev` only.
- **Test first:** the parity check fails today because the preview host does not exist.
- **Done when:** the parity suite reports no difference across every tenant logo, sampled stocks, locales, `/dist/`, `/dashboard/`, health, a missing asset and a missing API route.
- **Gate:** a parity job in ci / CI for M3 and M4.
- **Breaking:** none.
- **Rollback:** delete the preview Worker.
- **Effort:** L · **Depends on:** WP-208, D2 · **Owner:** Sebastien Rousseau

### Milestone M4 (v0.0.38): cut over to Workers

Moves `cloudcdn.pro/*` to the Worker by route, with Pages still deployed as
the fallback.

#### WP-401. Route production to the Worker, assets first

- **State:** OPEN
- **Problem:** F7 (Pages), P-14 (every asset and HTML view invokes a Function).
- **Change:** add the `cloudcdn.pro/*` route after the signature gate; `run_worker_first` only for `/api/*`, `/dashboard/*`, HTML routes and `/manifest.json`; `Cache-Tag` for `/clients/*` and `/stocks/*` moves to `_headers`; watch crawler user agents for 24 hours. Handover script `/tmp/cloudcdn.pro/workers-cutover.sh`.
- **Files:** `wrangler.jsonc`, `_headers`, `.github/workflows/deploy.yml`, `edge-headers.yml`, `edge-load-smoke.yml` (workflow-name triggers).
- **Interface:** none for callers.

```jsonc
"assets": { "directory": "./public", "run_worker_first": ["/api/*", "/dashboard/*", "/dist/*", "/manifest.json"] }
```

- **Test first:** the zone analytics check counting Worker invocations for `/clients/*` is non-zero today.
- **Done when:** a `/clients/*` request invokes no Worker (Workers analytics), and the parity suite stays clean for one release.
- **Gate:** parity job and Edge header check.
- **Breaking:** none intended.
- **Rollback:** delete the route; Pages serves again within seconds.
- **Effort:** L · **Depends on:** WP-301 · **Owner:** Sebastien Rousseau

#### WP-402. Move custom domains off the Pages Projects API

- **State:** OPEN
- **Problem:** F8: the domains endpoint calls the Pages Projects Domains API.
- **Change:** move operator domains to Workers Custom Domains and tenant domains to Cloudflare for SaaS custom hostnames; migrate existing domains; update the handler, error text and docs.
- **Files:** `functions/api/core/zones/[[id]].js`, `cdn/en/api-reference/openapi.json`, `docs/`.
- **Interface:** `POST /api/core/zones/{id}/domains` response names the new CNAME target.
- **Test first:** a test that the handler calls a `pages/projects` URL fails after the change and passes today (inverted assertion added first, then flipped).
- **Done when:** every existing custom domain resolves through the Worker.
- **Gate:** ci / CI.
- **Breaking:** yes: tenants re-point CNAMEs if the target changes; 90-day notice per `docs/POLICIES.md`.
- **Rollback:** keep Pages domains until all tenants move; revert the handler.
- **Effort:** M · **Depends on:** WP-401 · **Owner:** Sebastien Rousseau

### Milestone M5 (v0.0.39): R2 for tenant bytes

Moves uploads from git commits to R2 behind the same URLs, so every README
embed keeps working.

#### WP-501. Store tenant uploads in R2

- **State:** OPEN (D3)
- **Problem:** A-03 (`[skip ci]` writes never deploy), A-04 (git as blob store).
- **Change:** `ASSETS_BUCKET` R2 binding; `PUT /api/storage/*` streams to R2 with a SHA-256 digest; serving reads R2 first behind `cloudcdn.pro/<slug>/...`; multipart for large files; webhooks fire when the object is live; git keeps operator config only through one `gitops.commitFiles()`.
- **Files:** `functions/api/storage/[[path]].js`, `functions/api/storage/batch.js`, `functions/api/pipeline.js`, `functions/_middleware.js`, `wrangler.jsonc`.
- **Interface:**

```http
PUT /api/storage/<slug>/<path>
AccessKey: <storage key>
Content-Type: image/avif
-> 201, object readable at https://cloudcdn.pro/<slug>/<path> immediately
```

- **Test first:** an integration test that an upload is readable within 5 seconds fails today (it waits for a deploy).
- **Done when:** `grep -rn "skip ci" functions/` returns nothing for tenant writes and the 5-second test passes.
- **Gate:** ci / CI integration tier.
- **Breaking:** none for URLs; upload responses drop the commit SHA field.
- **Rollback:** switch the read path back to ASSETS; objects stay in R2.
- **Effort:** L · **Depends on:** WP-401, D3 · **Owner:** Sebastien Rousseau

#### WP-502. Private objects and per-tenant signed URLs

- **State:** OPEN
- **Problem:** S-16: one global secret, no `kid`, 365-day TTL, public paths only.
- **Change:** private prefix readable only through `signed.js`; per-tenant `kid`-versioned keys; 7-day maximum TTL; tenant and `kid` inside the MAC; a mint endpoint.
- **Files:** `functions/api/signed.js`, `functions/api/storage/[[path]].js`, `SECRETS.md`.
- **Interface:** `POST /api/signed` mints `{url, expires, kid}`.
- **Test first:** a test that a private object returns 403 without a valid signature fails today (no private objects exist).
- **Done when:** that test and a cross-tenant signature test pass.
- **Gate:** ci / CI.
- **Breaking:** yes: URLs signed with the global secret stop verifying after a 90-day window.
- **Rollback:** keep verifying the global secret during the window.
- **Effort:** M · **Depends on:** WP-501 · **Owner:** Sebastien Rousseau

### Milestone M6 (v0.0.40): one Worker, cron and one auth stack

Folds the helper DOs into the main Worker, adds scheduled jobs and retires
the legacy admin stack.

#### WP-601. Fold the DOs into the main Worker

- **State:** OPEN
- **Problem:** A-13: helper Workers import Pages source and have no lockfiles.
- **Change:** move `RateLimiterDO` and `UsageMeterDO` into the main Worker after a spike on DO class transfer; the hasher stays a service binding with its own lockfile.
- **Files:** `workers/*`, `wrangler.jsonc`, `functions/api/rate_limiter_do.js`, `functions/api/usage_meter_do.js`.
- **Interface:** none.
- **Test first:** a build test that no `workers/*` file imports `../../../functions/` fails today.
- **Done when:** that test passes and limiter state survives the migration on the preview.
- **Gate:** ci / CI.
- **Breaking:** none.
- **Rollback:** redeploy the helper Workers and restore the bindings.
- **Effort:** M · **Depends on:** WP-401 · **Owner:** Sebastien Rousseau

#### WP-602. Cron Triggers for retention and catalogue refresh

- **State:** OPEN
- **Problem:** F5: retention runs only on sign-in or sign-up traffic.
- **Change:** a daily Cron Trigger runs `purgeExpired()`, the `/dist/` refresh and (from WP-901) the D1 export; the request-path purge stays as a fallback for one release, then goes.
- **Files:** `functions/api/auth/_retention.js`, Worker `scheduled()` entry, `wrangler.jsonc`.
- **Interface:** `triggers.crons = ["17 3 * * *"]`.
- **Test first:** a test that `scheduled()` calls the purge fails today (no handler).
- **Done when:** the cron's log line appears daily for 7 days.
- **Gate:** ci / CI; alert on a missed run (WP-802).
- **Breaking:** none.
- **Rollback:** remove the trigger; the request-path purge remains.
- **Effort:** S · **Depends on:** WP-401 · **Owner:** Sebastien Rousseau

#### WP-603. One auth stack on D1

- **State:** OPEN (D4)
- **Problem:** A-06 (two stacks), S-13 (shared-password HMAC key, global `ACCOUNT_KEY`).
- **Change:** admin sessions move to the D1 `sessions` table with an `admin` role read from `memberships`; passkey required for admin after bootstrap; migrate `cdnsk_` tokens to D1 API keys with `scripts/migrate-legacy-tokens-to-d1.mjs`; delete the KV token registry, the KV passkey stack and `/api/passkeys/*`.
- **Files:** `functions/dashboard/_middleware.js`, `functions/api/tokens.js`, `functions/api/passkeys/index.js`, `functions/api/auth/_lib.js`, `scripts/migrate-legacy-tokens-to-d1.mjs` (new).
- **Interface:** `/api/passkeys/*` removed; admin uses `/api/auth/passkey/*`.
- **Test first:** a test that a D1 user with role `admin` reaches `/dashboard/` fails today.
- **Done when:** that test passes and `grep -rn cdnsk_ functions/` finds only the migration script.
- **Gate:** ci / CI.
- **Breaking:** yes: `cdnsk_` tokens and `/api/passkeys/*` removed after the 90-day window; admins sign in again.
- **Rollback:** keep the legacy stack behind a flag for one release.
- **Effort:** L · **Depends on:** WP-201, D4 · **Owner:** Sebastien Rousseau

### Milestone M7 (v0.0.41): decommission Pages and split the large files

#### WP-701. Decommission the Pages project

- **State:** OPEN (D11)
- **Problem:** none of its own; completes F7 after one clean release on Workers.
- **Change:** remove Pages-only code and scripts (`secrets:list`, `secrets:set`, `_routes.json`, `pages_build_output_dir`), retire `/api/logs` after its 2027-03-08 sunset, then the owner deletes the Pages project in a separate step.
- **Files:** `wrangler.toml`, `_routes.json`, `package.json`, `docs/ARCHITECTURE.md`, `docs/adr/0001-edge-first-cloudflare-pages-and-workers.md`, `functions/api/logs.js`.
- **Interface:** `GET /api/logs` removed (sunset 2027-03-08).
- **Test first:** a repo test that no file references `pages deploy` fails today.
- **Done when:** the Pages project is gone and the parity suite still passes against production.
- **Gate:** ci / CI.
- **Breaking:** `/api/logs` removed, announced since v0.0.32.
- **Rollback:** irreversible for the Pages project; code removal reverts with git.
- **Effort:** S · **Depends on:** WP-401, WP-402, D11 · **Owner:** Sebastien Rousseau

#### WP-702. Split the files over 500 lines

- **State:** OPEN
- **Problem:** A-11 (four files over 500 lines, 217 suppressions), P-08 (clients pillar routing).
- **Change:** split `_shared.js` into `_http/`, `_auth/`, `_cache/`, `_ai/`, `_obs/`, `_manifest/`; turn `routeRequest` into a route table; split `pipeline.js` and `storage/[[path]].js`; run `npm run lint:prune`.
- **Files:** `functions/_middleware.js`, `functions/api/_shared.js`, `functions/api/pipeline.js`, `functions/api/storage/[[path]].js`, `eslint-suppressions.json`.
- **Interface:** none.
- **Test first:** a lint run with the `max-lines` suppressions removed fails today on four files.
- **Done when:** `eslint-suppressions.json` has no `max-lines` entry and its total is below 217.
- **Gate:** ci / CI (ESLint, baseline only shrinks).
- **Breaking:** none.
- **Rollback:** revert per file.
- **Effort:** L · **Depends on:** WP-701 · **Owner:** Sebastien Rousseau

### Milestone M8 (v0.0.42): observability

#### WP-801. Logs, traces and one SLO set

- **State:** OPEN
- **Problem:** none of its own; prerequisite for D-07 and the P2 bar.
- **Change:** Workers Logs and Traces with OTLP export sampled under the Free ingestion limit; a logger factory with OTel HTTP keys and trace, tenant and route attached; replace silent `catch {}` with logged, metered fallbacks; publish one SLO set reconciling README and `docs/STATUS.md`.
- **Files:** `functions/_lib/log.js` (new), `wrangler.jsonc`, `docs/observability.md`, `docs/STATUS.md`.
- **Interface:** none.
- **Test first:** a lint rule test that flags an empty `catch {}` fails today.
- **Done when:** a request id from a problem response finds its log line and AE row.
- **Gate:** ci / CI.
- **Breaking:** none.
- **Rollback:** set the sampling rate to 0.
- **Effort:** M · **Depends on:** WP-401 · **Owner:** Sebastien Rousseau

#### WP-802. Alerts and a real status page

- **State:** OPEN
- **Problem:** D-07: no alerting; static "All systems operational".
- **Change:** burn-rate queries on AE; Cloudflare custom alerts with a webhook that opens a GitHub issue; edge workflows open an issue on failure; the homepage status reads deep health and synthetics; monthly MX probe for WP-102.
- **Files:** `cdn/en/index.html`, `.github/workflows/edge-headers.yml`, `functions/api/health.js`, `docs/observability.md`.
- **Interface:** `GET /api/status` (public summary).
- **Test first:** a test that the homepage contains no static "operational" text fails today.
- **Done when:** a forced failure on a preview opens an issue within 10 minutes.
- **Gate:** Edge header check (required after this release).
- **Breaking:** none.
- **Rollback:** disable the alert rule.
- **Effort:** M · **Depends on:** WP-801 · **Owner:** Sebastien Rousseau

### Milestone M9 (v0.0.43): recovery

#### WP-901. Backups, restore drill and a migration ledger

- **State:** OPEN
- **Problem:** D-08.
- **Change:** nightly `d1 export` and KV snapshot to R2 from the cron; a documented and drilled D1 Time Travel restore with RPO and RTO; `wrangler d1 migrations apply` in CI.
- **Files:** `docs/RECOVERY.md` (new runbook), `.github/workflows/deploy.yml`, `.github/workflows/restore-drill.yml` (new).
- **Interface:** none.
- **Test first:** a CI check that the remote ledger lists every file in `migrations/` fails today (no ledger).
- **Done when:** one drill restores to a preview database with recorded RPO and RTO.
- **Gate:** scheduled restore-drill workflow; ledger check in deploy.
- **Breaking:** none.
- **Rollback:** not applicable (additive).
- **Effort:** M · **Depends on:** WP-602 · **Owner:** Sebastien Rousseau

#### WP-902. Retries, idempotency and durable webhooks

- **State:** OPEN
- **Problem:** D-12.
- **Change:** `Idempotency-Key` (24 h, in D1) on `POST /api/assets/process`, `/api/pipeline`, `/api/tokens`, `/api/webhooks`, `/api/auth/signup`; jittered retries on outbound GitHub, Cloudflare, Resend and OAuth calls; webhook Queue with backoff and a dead-letter queue; gradual deployments with a smoke test that can roll back.
- **Files:** `functions/api/_http/idempotency.js` (new), `functions/api/webhooks.js`, `workers/webhook-consumer/`, `wrangler.jsonc`.
- **Interface:** `Idempotency-Key: <uuid>` request header; a replay returns the first response.
- **Test first:** a test that two identical metered POSTs with one key charge once fails today.
- **Done when:** that test and a webhook redelivery test pass.
- **Gate:** ci / CI.
- **Breaking:** none.
- **Rollback:** ignore the header; unbind the queue.
- **Effort:** M · **Depends on:** WP-601 · **Owner:** Sebastien Rousseau

### Milestone M10 (v0.0.44): developer experience

#### WP-1001. Deploy your own in under 30 minutes

- **State:** OPEN
- **Problem:** D-10.
- **Change:** `wrangler.jsonc.example`, `.dev.vars.example`, a local D1 seed with a fixture tenant, an ordered provisioning script, a CI job that times a fresh setup on a clean runner.
- **Files:** `docs/DEPLOY-YOUR-OWN.md` (new), `scripts/provision.mjs` (new), examples at the root.
- **Interface:** `npm run provision`.
- **Test first:** the CI job fails today (no script).
- **Done when:** the job serves a fixture asset from a fresh setup in under 30 minutes.
- **Gate:** ci / CI.
- **Breaking:** none.
- **Rollback:** not applicable (additive).
- **Effort:** M · **Depends on:** WP-701 · **Owner:** Sebastien Rousseau

#### WP-1002. Documentation claims as tests

- **State:** OPEN
- **Problem:** D-14.
- **Change:** a test suite asserting facts the docs state (compatibility date, tool count, header presence, constant-time claim); serve `.ts` as `text/plain` or `application/typescript`; confirm or set up MkDocs publishing on Workers static assets.
- **Files:** `scripts/tests/doc-claims.test.js` (new), `_headers`, `docs/mcp.md`.
- **Interface:** none.
- **Test first:** a test that `docs/mcp.md` states the real tool count fails today (50 vs 45 calls).
- **Done when:** the suite passes and `typescript.ts` is not served as `video/mp2t`.
- **Gate:** ci / CI.
- **Breaking:** none.
- **Rollback:** revert.
- **Effort:** S · **Depends on:** none · **Owner:** Sebastien Rousseau

#### WP-1003. Widen the accessibility gate

- **State:** OPEN
- **Problem:** D-15.
- **Change:** run axe through the real middleware on sign-up, onboarding, Account, API reference, `/dist/` and one RTL locale.
- **Files:** `.github/workflows/test.yml`.
- **Interface:** none.
- **Test first:** the widened job must fail on at least one page before fixes, or the page list is recorded as already passing.
- **Done when:** the accessibility job covers at least eight pages and passes.
- **Gate:** accessibility (required).
- **Breaking:** none.
- **Rollback:** revert the page list.
- **Effort:** S · **Depends on:** none · **Owner:** Sebastien Rousseau

### Milestone M11 (v0.0.45): compliance and supply chain

#### WP-1101. CRA support period, Art. 14 procedure and security.txt

- **State:** OPEN (D8)
- **Problem:** S-27.
- **Change:** "Support period" and "Exploited-vulnerability reporting (Art. 14, 24 h / 72 h)" sections in `SECURITY.md`; `.well-known/security.txt` in the repo with `Expires` and `Policy`, staged by `build-public.mjs`, with an expiry check in `edge-headers.yml`; OSPS Baseline level 1 to 2 self-assessment; correct `ASSURANCE-CASE.md` and `POLICIES.md`.
- **Files:** `SECURITY.md`, `.well-known/security.txt` (new), `scripts/build-public.mjs`, `docs/ASSURANCE-CASE.md`, `docs/POLICIES.md`.
- **Interface:** `https://cloudcdn.pro/.well-known/security.txt` served from the repo.
- **Test first:** a test that `SECURITY.md` has both sections fails today.
- **Done when:** the test passes and the expiry probe runs.
- **Gate:** ci / CI and Edge header check.
- **Breaking:** none.
- **Rollback:** revert.
- **Effort:** S · **Depends on:** D8 · **Owner:** Sebastien Rousseau

#### WP-1102. Release integrity and CI hardening

- **State:** OPEN
- **Problem:** S-26, P-15.
- **Change:** attach the CycloneDX SBOM to `v*` and `mcp/v*` releases with `actions/attest-sbom`; `actions/attest-build-provenance` for `/dist/` artifacts; GitHub immutable releases; pin the CycloneDX generator; `fetch-depth` from `github.event.before`; `persist-credentials: false` on every checkout; Dependabot for docker and `workers/*`; sparse checkout where binaries are not needed; rename `KEYS.asc` to `allowed_signers` under CODEOWNERS review.
- **Files:** `.github/workflows/*.yml`, `.github/dependabot.yml`, `KEYS.asc`, `workers/*/package-lock.json` (new).
- **Interface:** `gh release verify v0.0.45` succeeds.
- **Test first:** a workflow test that every checkout sets `persist-credentials: false` fails today.
- **Done when:** `gh attestation verify` passes for one `/dist/` artifact and the SBOM is attached to v0.0.45.
- **Gate:** ci / CI (workflow tests).
- **Breaking:** none.
- **Rollback:** revert per workflow; immutable releases cannot be turned off for past releases (irreversible for those).
- **Effort:** M · **Depends on:** WP-204 · **Owner:** Sebastien Rousseau

### Milestone M12 (v0.0.46 onward): differentiators, each gated

Each package names its pillar: acquisition (A), de-risking (D) or
commercialisation (C). C items wait for D1.

#### WP-1201. Remote stateless MCP server (A)

- **State:** OPEN (D5)
- **Problem:** F10.
- **Change:** `https://cloudcdn.pro/mcp` on spec 2026-07-28 with OAuth and CIMD, read-only default, split toolsets, a no-auth docs tool, a Server Card, `/.well-known/ai-catalog.json`, `/llms.txt`.
- **Files:** `functions/mcp/` (new), `mcp/lib/tools/*`.
- **Interface:** `POST https://cloudcdn.pro/mcp` with `Mcp-Method` and `Mcp-Name` headers.
- **Test first:** a contract test calling `tools/list` on the remote endpoint fails today (404).
- **Done when:** an MCP client lists and calls a read-only tool remotely.
- **Gate:** ci / CI contract tests.
- **Breaking:** none for the stdio package.
- **Rollback:** remove the route.
- **Effort:** L · **Depends on:** WP-401, D5 · **Owner:** Sebastien Rousseau

#### WP-1202. Verified-provenance catalogue (A, D)

- **State:** OPEN (D5)
- **Problem:** none in section 6; extends WP-1102 to every `/dist/` package.
- **Change:** every package ships SBOM, attestation, SRI, support period and security contact; installers verify before running.
- **Files:** `cdn/en/dist/`, `scripts/dist/generate-dist-catalogue.mjs`.
- **Interface:** `_dist.json` gains `attestation` and `sri` per artifact.
- **Test first:** a catalogue test requiring both fields fails today.
- **Done when:** every catalogue entry carries both and the installer refuses a tampered file.
- **Gate:** ci / CI.
- **Breaking:** none.
- **Rollback:** drop the fields.
- **Effort:** M · **Depends on:** WP-1102 · **Owner:** Sebastien Rousseau

#### WP-1203. Hybrid asset search (A)

- **State:** OPEN
- **Problem:** none in section 6; the DAM floor in section 9.
- **Change:** D1 FTS5 plus Vectorize image embeddings at upload, fused with Reciprocal Rank Fusion (k = 60); a Recall@10 and nDCG@10 evaluation set in CI.
- **Files:** `functions/api/search.js`, `migrations/0005_fts.sql` (new).
- **Interface:** `GET /api/search?q=&mode=hybrid`.
- **Test first:** the evaluation job fails below a recorded baseline.
- **Done when:** hybrid beats lexical on the evaluation set.
- **Gate:** ci / CI evaluation job.
- **Breaking:** none.
- **Rollback:** default `mode` back to lexical.
- **Effort:** L · **Depends on:** WP-501 · **Owner:** Sebastien Rousseau

#### WP-1204. Per-account metering and entitlement seam (C foundation)

- **State:** OPEN
- **Problem:** A-10.
- **Change:** meters keyed by account; one `entitlements(account)` reads `accounts.plan`; `enforceCap` on every metered route; no prices.
- **Files:** `functions/api/account/_quota.js`, `functions/api/usage_meter_do.js`, metered handlers.
- **Interface:** internal `entitlements(account) -> { transformsPerMonth, ... }`.
- **Test first:** a test that two accounts have independent transform counters fails today (global key).
- **Done when:** the test passes for transform and chat.
- **Gate:** ci / CI.
- **Breaking:** none.
- **Rollback:** fall back to the global key.
- **Effort:** M · **Depends on:** WP-601 · **Owner:** Sebastien Rousseau

#### WP-1205. Roles and members (C)

- **State:** OPEN (D1)
- **Problem:** A-09.
- **Change:** read `memberships.role` on every account route; invites and member management.
- **Files:** `functions/api/account/members.js` (new), `functions/api/auth/_lib.js`.
- **Interface:** `POST /api/account/members` (invite).
- **Test first:** a test that a `viewer` cannot create an API key fails today.
- **Done when:** role tests pass in the integration tier.
- **Gate:** ci / CI.
- **Breaking:** none.
- **Rollback:** treat every member as owner.
- **Effort:** M · **Depends on:** WP-603, D1 · **Owner:** Sebastien Rousseau

#### WP-1206. Origin pull and tenant hostnames (C, option)

- **State:** OPEN (D1)
- **Problem:** A-08.
- **Change:** serve `account_zones.origin_url` through the Worker with caching; tenant hostnames through Cloudflare for SaaS.
- **Files:** `functions/_middleware.js` (route table after WP-702), `functions/api/core/zones/[[id]].js`.
- **Interface:** tenant `edge_hostname` serves origin content.
- **Test first:** a test that a zone with `origin_url` proxies a miss fails today.
- **Done when:** one tenant hostname serves from its origin through the edge cache.
- **Gate:** ci / CI.
- **Breaking:** none.
- **Rollback:** disable origin pull per zone.
- **Effort:** L · **Depends on:** WP-402, D1 · **Owner:** Sebastien Rousseau

#### WP-1207. Delete pseudo-HLS (D)

- **State:** OPEN (D6)
- **Problem:** F9.
- **Change:** delete `/api/stream` and its MCP tool with a 90-day deprecation, or adopt Cloudflare Stream if D6 chooses it.
- **Files:** `functions/api/stream.js`, `mcp/lib/tools/*`, `cdn/en/api-reference/openapi.json`.
- **Interface:** `/api/stream` returns `Deprecation` and `Sunset` headers, then 404.
- **Test first:** a test that `/api/stream` carries `Deprecation` fails today.
- **Done when:** the endpoint is gone after its sunset date.
- **Gate:** ci / CI.
- **Breaking:** yes, after the deprecation window.
- **Rollback:** restore the handler.
- **Effort:** S · **Depends on:** D6 · **Owner:** Sebastien Rousseau

#### WP-1208. Tenant console (C)

- **State:** OPEN (D1, D9)
- **Problem:** D-11.
- **Change:** a console for D1 accounts: zones, keys, usage, members, built on WP-603, WP-1204 and WP-1205.
- **Files:** `cdn/en/console/` (new), `functions/api/account/*`.
- **Interface:** `https://cloudcdn.pro/console/`.
- **Test first:** an axe and integration test for the console fails today (404).
- **Done when:** a D1 account manages keys and sees usage without the admin dashboard.
- **Gate:** accessibility and ci / CI.
- **Breaking:** none.
- **Rollback:** remove the route.
- **Effort:** L · **Depends on:** WP-603, WP-1204, WP-1205, D1 · **Owner:** Sebastien Rousseau

## 11. Release map

| Release | Milestone | Work packages | Breaking | Categories lifted | Target |
| --- | --- | --- | --- | --- | --- |
| 0.0.35 | M1 | WP-101 to WP-105 | No | P3, P1 | next (after WP-102) |
| 0.0.36 | M2 | WP-201 to WP-208 | Yes (stub endpoint, batch cap, MCP resource) | C6, P2, P3, C4, C2 | 2026-12 (INFERRED) |
| 0.0.37 | M3 | WP-301 | No | P4 | 2027-01 (INFERRED) |
| 0.0.38 | M4 | WP-401, WP-402 | Yes (custom-domain CNAME target, if it changes) | P2, P4 | 2027-01 (INFERRED) |
| 0.0.39 | M5 | WP-501, WP-502 | Yes (signed URLs after 90 days) | P1, P4, P3 | 2027-01 (INFERRED) |
| 0.0.40 | M6 | WP-601 to WP-603 | Yes (`cdnsk_` tokens, `/api/passkeys/*`) | P3, P4, C6 | 2027-02 (INFERRED) |
| 0.0.41 | M7 | WP-701, WP-702 | Yes (`/api/logs` after 2027-03-08) | P4 | 2027-03 (INFERRED) |
| 0.0.42 | M8 | WP-801, WP-802 | No | P5, P2 | 2027-03 (INFERRED) |
| 0.0.43 | M9 | WP-901, WP-902 | No | P4, P1 | 2027-03 (INFERRED) |
| 0.0.44 | M10 | WP-1001 to WP-1003 | No | C3, C2, P6, P5 | 2027-04 (INFERRED) |
| 0.0.45 | M11 | WP-1101, WP-1102 | No | C4, C7 | 2027-04 (INFERRED) |
| 0.0.46+ | M12 | WP-1201 to WP-1208 | Per package | P5, P1 | after D1 |

**This week:** ship WP-103 in v0.0.36 and confirm `/wrangler.toml` 404
live; WP-202 probes; owner: purge token (P-03).

## 12. Risks

| Risk | Likelihood | Impact | Mitigation | Trigger to act |
| --- | --- | --- | --- | --- |
| v0.0.35 merges before `privacy@` receives mail, so the policy names a dead address | Medium | High | D12: merge only after WP-102 | release PR opened while MX is still `0 .` |
| Free-plan quotas cap growth after public launch | Medium | High | D2; WP-203 and WP-401 cut invocations | daily invocations above 50,000 in Workers analytics |
| A real sign-up fails on email or Turnstile and nobody notices | Medium | High | WP-104 manual run, then a synthetic job | first support message or zero new accounts for 7 days |
| Stale cached objects keep old headers or files | High (observed 2026-12-09) | Medium | WP-103 purge, then purge on every deploy | an edge-header probe differs from HEAD |
| The Workers cutover breaks crawler fetches (crates.io, docs.rs, camo) | Low | High | parity suite, crawler user-agent probes, route-based rollback | any crawler probe not 200 |
| DO class transfer loses limiter or meter state | Medium | Medium | spike on the preview first (WP-601) | limiter counters reset on the preview |
| Account deletion removes data a user wanted | Low | High | typed-email confirmation, one transaction, refusal while other members exist | a support request to restore a deleted account |
| Single maintainer: review and incident response depend on one person | High | Medium | handover scripts, alerts to GitHub issues (WP-802) | an alert open for more than 24 hours |
| Retention periods do not match the law that applies | Low | Medium | D7 owner review; legal advice with D8 | a regulator or user query |

## 13. Not in this plan

- Learned or custom edge eviction: Cloudflare's eviction is not
  operator-controlled; WP-203 captures the transferable gain (v1 report).
- KV as an L2 derived-asset cache: KV is eventually consistent and
  write-limited; R2 plus the edge cache is simpler.
- An in-house JPEG XL encoder, JPEG AI delivery, compression-dictionary
  delta generation: no browser or Cloudflare support that justifies the cost.
- Pay Per Crawl or x402 for stock assets: no buyers known.
- Invisible watermarking or perceptual hashing sold as protection: both are
  removable or evadable; only as a labelled deterrent.
- An A2A Agent Card, a self-hosted workerd tier, a Secrets Store migration:
  revisit when demand exists or the products leave beta.
- The Rate Limiting binding for quotas or security limits: approximate per
  location; the DO limiter stays.
- A custom video transcoder; a rule engine to justify `deploy_function`;
  an Option B custom router; building on MCP Sampling, Roots, Logging or
  Dynamic Client Registration; hard-coded Rekor URLs.
- Billing, invoices, SSO/SAML, SCIM and brand portals: options until D1;
  the plan builds only the seam (WP-1204).
- New dependencies without the owner's approval by name; merges without the
  owner's OK per PR; images served from any host other than cloudcdn.pro.
- Removing tenant binaries from git history: destructive and not required
  by WP-501.

## 14. Definition of done

The plan is complete when:

- every category in section 7 meets its 10/10 bar on the default branch;
- every bar's gate is a required status check;
- the last two releases kept every category (no waivers);
- every claim in the README and docs points to the test or benchmark that
  proves it;
- the section 8 ceilings are lifted or still recorded with their reason.

## 15. Sources and plan history

- CloudCDN 2027 roadmap research (v1 plan): `reports/CloudCDN 2027 roadmap research.md`, local and untracked (read 2026-12-09).
- Research notes behind v1: `research_notes/CloudCDN 2027 roadmap research/` (nine notes dated 2026-12-08; `competitors_media_dam.md` read 2026-12-09).
- Repository standard and rubric: `~/Code/REPO-STANDARD.md` (read 2026-12-09).
- Plan template: `~/Code/IMPLEMENTATION-PLAN-TEMPLATE.md`; `~/Code/AGENTS.md` section 13 (read 2026-12-09).
- Release history: `CHANGELOG.md` 0.0.30 to 0.0.35 and `docs/releases/` (read 2026-12-09).
- Cloudflare, MCP, CRA, npm and competitor URLs are as cited in the v1 report (2026-12-08) and were not re-read for v2, for example <https://blog.cloudflare.com/full-stack-development-on-cloudflare-workers/>, <https://developers.cloudflare.com/workers/platform/limits/>, <https://blog.modelcontextprotocol.io/posts/2026-07-28/>, <https://digital-strategy.ec.europa.eu/en/policies/cra-reporting>, <https://cloudinary.com/pricing>, <https://imagekit.io/plans/>, <https://developers.cloudflare.com/images/pricing/>, <https://bunny.net/pricing/optimizer/>.

| Plan version | Date | Change |
| --- | --- | --- |
| 3 | 2026-12-09 | v0.0.35 shipped (WP-101, WP-102 DONE, F2 closed); WP-103 partial with F1's cause found in Pages' asset layer; S-15 corrected to WRONG-PREMISE |
| 2 | 2026-12-09 | Rewrite in the template shape; every v1 finding re-verified against `8833296` and the `feat/v0.0.35` tree (40 closed, 34 open, 10 new); milestones M1 to M12 from v0.0.35; markdownlint and link check run on this file |
| 1 | 2026-12-08 | Research report `reports/CloudCDN 2027 roadmap research.md`, audits of `643d01f` (v0.0.29), phases 0 to 4 |
