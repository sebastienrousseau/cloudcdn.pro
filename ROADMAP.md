<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Roadmap

This document states what `cloudcdn.pro` and `@sebastienrousseau/cloudcdn-mcp` intend to deliver over the next 12 months (`2026-Q4` through `2027-Q4`) and, equally important, what the project deliberately will not build.

## Guiding constraints

1. **Zero external SaaS in the request path**: Static delivery, API endpoints, search, and AI fallbacks run natively on Cloudflare Pages, Workers, KV, D1, Vectorize, and Workers AI ([`docs/adr/0001-edge-first-cloudflare-pages-and-workers.md`](docs/adr/0001-edge-first-cloudflare-pages-and-workers.md)).
2. **Strict minimum dependencies**: Zero npm dependencies inside edge Functions; one offline build-time image dependency (`sharp`) in root; small audited replacements in `vendor/`.
3. **Incremental `0.0.1` release cadence**: Every iteration ships through a single `feat/v<next-version>` pull request with signed commits, signed tags, detached OpenSSH `.sig` artifacts, CycloneDX SBOMs, and immutable GitHub releases (`docs/POLICIES.md`).

## Planned work (next 12 months)

### 1. Supply-chain trust and assurance (`2026-Q4` - `2027-Q1`)

- Maintain `10/10` across OpenSSF Scorecard `Branch-Protection`, `Fuzzing`, `Pinned-Dependencies`, `Token-Permissions`, `SAST`, `Packaging`, and `Signed-Releases`, with immutable releases across the full lookback window.
- Keep the OpenSSF Best Practices assessment ([project `17392`](https://www.bestpractices.dev/projects/17392)) and [`docs/ASSURANCE-CASE.md`](docs/ASSURANCE-CASE.md) synchronized on every security-relevant release.
- Expand deterministic parser fuzz corpora (`fuzz/`) covering multipart boundary parsing, WebAuthn CBOR/SPKI decoding, and edge rule expressions.

### 2. Multi-tenant DAM and edge delivery (`2027-Q1` - `2027-Q2`)

- Extend tenant onboarding and zone rules (`/api/core/zones`, `/api/core/rules`) with dry-run validation and exportable declarative JSON snapshots.
- Add optional Cloudflare R2 cold-tier archival hooks for large immutable release bundles while keeping hot `/<tenant>/v1/*` assets static at the edge.
- Broaden automated visual regression (`npm run test:visual`) and WCAG 2.2 AA `axe-core` assertions across every dashboard view and localized landing page (`28` locales).

### 3. Agentic MCP and CLI surfaces (`2027-Q2` - `2027-Q3`)

- Keep `@sebastienrousseau/cloudcdn-mcp` (`mcp/`) in 1:1 lockstep with the OpenAPI 3.1 specification (`scripts/semver-check.mjs`) at 100% unit test coverage.
- Submit `cloudcdn-mcp` packaging manifests (`pkg/homebrew`, `pkg/aur`, `pkg/nix`) to upstream community repositories as downstream adoption grows (`docs/packaging.md`).
- Add structured MCP resource subscriptions for cache-purge receipts and edge header drift reports.

### 4. Governance and `1.0` readiness (`2027-Q3` - `2027-Q4`)

- Maintain at least 12 months of zero unmitigated security advisories and backward-compatible `X-API-Version: 2026-04-01` operation (`docs/POLICIES.md`).
- Grow contributor participation toward a second active maintainer (`GOVERNANCE.md`, `MAINTAINERS.md`) before considering a `1.0` stability milestone.

## What CloudCDN will not do

Reversing any item below requires a new Architecture Decision Record under [`docs/adr/`](docs/adr/README.md) superseding the existing decision.

| Non-goal | Why | Reference |
| :--- | :--- | :--- |
| Introduce external auth, analytics, or logging SaaS SDKs | Adds third-party egress, privacy liability, and runtime failure modes at the edge | [`ADR 0001`](docs/adr/0001-edge-first-cloudflare-pages-and-workers.md) |
| Merge control-plane (`AccountKey`) and data-plane (`AccessKey` / `PurgeKey`) credentials | Violates least privilege and expands blast radius of day-to-day automation keys | [`ADR 0002`](docs/adr/0002-dual-plane-constant-time-authentication.md) |
| Fail client requests with `5xx` when Workers AI neuron quotas trip | Degrading to edge cache, fuzzy search, and curated FAQ answers keeps public endpoints reliable on the Free tier | [`ADR 0003`](docs/adr/0003-workers-ai-budget-and-three-layer-fallback.md) |
| Publish npm packages using long-lived `NPM_TOKEN` secrets | Tag-scoped GitHub OIDC Trusted Publishing eliminates standing registry credentials | [`ADR 0004`](docs/adr/0004-tag-scoped-mcp-trusted-publishing.md) |
| Perform live video transcoding or multi-terabyte raw blob hosting in Git | Workers CPU limits and Git-backed Pages static assets are designed for curated web, brand, and pre-segmented HLS assets | [`README.md`](README.md#when-not-to-use-cloudcdn) |
| Permit `unsafe-inline` scripts on public HTML or dashboard login routes | Strict `script-src 'self'` CSP blocks injected script execution even if upstream markup is mishandled | [`docs/ASSURANCE-CASE.md`](docs/ASSURANCE-CASE.md) |

## Proposing roadmap changes

Open an issue at <https://github.com/sebastienrousseau/cloudcdn.pro/issues> describing the use case, operational trade-offs, and how the proposal fits the edge-first, zero-SaaS constraints above.
