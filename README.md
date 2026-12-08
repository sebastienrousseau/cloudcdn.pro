<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

<p align="center">
  <img src="https://cloudcdn.pro/cloudcdn/v1/logos/cloudcdn.svg" alt="CloudCDN logo" width="128" />
</p>

<h1 align="center">CloudCDN</h1>

<p align="center">
  Self-hosted, multi-tenant CDN, digital asset management platform, and software marketplace on Cloudflare Workers and Pages, controllable over HTTP, CLI, and MCP.
</p>

<p align="center">
  <a href="https://github.com/sebastienrousseau/cloudcdn.pro/actions"><img src="https://img.shields.io/github/actions/workflow/status/sebastienrousseau/cloudcdn.pro/test.yml?style=for-the-badge&logo=github" alt="Build" height="28" /></a>
  <a href="https://www.npmjs.com/package/@sebastienrousseau/cloudcdn-mcp"><img src="https://img.shields.io/npm/v/@sebastienrousseau/cloudcdn-mcp?style=for-the-badge&color=fc8d62&logo=npm" alt="Registry" height="28" /></a>
  <a href="https://cloudcdn.pro/api-reference"><img src="https://img.shields.io/badge/docs-OpenAPI%203.1-34d399?style=for-the-badge&labelColor=555555&logo=openapiinitiative" alt="Docs" height="28" /></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/sebastienrousseau/cloudcdn.pro"><img src="https://img.shields.io/ossf-scorecard/github.com/sebastienrousseau/cloudcdn.pro?style=for-the-badge&label=OpenSSF%20Scorecard&logo=openssf" alt="OpenSSF Scorecard" height="28" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0%20OR%20MIT-blue.svg?style=for-the-badge" alt="License: Apache-2.0 OR MIT" height="28" /></a>
  <a href="https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/docs/POLICIES.md"><img src="https://img.shields.io/badge/Node.js-22%2B-93450a.svg?style=for-the-badge&logo=nodedotjs" alt="Node.js 22+" height="28" /></a>
  <a href="https://glama.ai/mcp/servers/sebastienrousseau/cloudcdn.pro"><img src="https://glama.ai/mcp/servers/sebastienrousseau/cloudcdn.pro/badges/score.svg" alt="Glama MCP server score" height="28" /></a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/sebastienrousseau/cloudcdn.pro/main/.github/demo.gif" alt="CloudCDN manifest generation, Stratos CLI signed URL generation, and MCP server test suite demo" width="100%" />
</p>

---

## Contents

<!-- markdownlint-disable MD051 -->

**Getting started**

- [Install](#install): source checkout, MCP server via `npx`, and Stratos CLI installer
- [Requirements](#requirements): toolchain floor, platforms
- [Quick Start](#quick-start): run the local Cloudflare Pages runtime, build manifests, and connect an AI agent

**The CloudCDN ecosystem**

- [The CloudCDN ecosystem](#the-cloudcdn-ecosystem): edge runtime, `@sebastienrousseau/cloudcdn-mcp`, Stratos CLI, and `/dist/` marketplace

**Library reference**

- [Capabilities at a glance](#capabilities-at-a-glance): the current surface by theme
- [Ecosystem comparison](#ecosystem-comparison): short matrix; full table at [`docs/COMPARISON.md`](docs/COMPARISON.md)
- [Benchmarks](#benchmarks): headline numbers; full table at [`docs/BENCHMARKS.md`](docs/BENCHMARKS.md)
- [Features](#features): module-level capability list
- [Configuration](#configuration): core options
- [Examples](#examples): runnable example index

**Operational**

- [When not to use CloudCDN](#when-not-to-use-cloudcdn): limitations
- [Development](#development): make targets, testing, CI
- [Security](#security): guarantees and compliance
- [Documentation](#documentation): all reference docs
- [Stability guarantees](#stability-guarantees): SemVer axis, output stability, minimum toolchain discipline
- [License](#license)

<!-- markdownlint-enable MD051 -->

---

## Install

### Self-hosted Cloudflare Pages & Workers checkout

```bash
git clone https://github.com/sebastienrousseau/cloudcdn.pro.git
cd cloudcdn.pro
make install
```

### As a Model Context Protocol (MCP) server

Run `@sebastienrousseau/cloudcdn-mcp` directly in Claude Code, Claude Desktop, Cursor, Windsurf, or Cline, or generate its `cloudcdn-mcp(1)` manpage and shell completions (`bash`, `zsh`, `fish`):

```bash
npx -y @sebastienrousseau/cloudcdn-mcp
npx -y @sebastienrousseau/cloudcdn-mcp --manpage > /usr/local/share/man/man1/cloudcdn-mcp.1
npx -y @sebastienrousseau/cloudcdn-mcp --completions zsh > ~/.zfunc/_cloudcdn-mcp
```

### Container image & downstream distributions

Build and run the digest-pinned `musl` Alpine non-root container image ([`Dockerfile`](Dockerfile)), stage a Unix FHS install via `make DESTDIR=/tmp/stage install` ([`GNUmakefile`](GNUmakefile)), or inspect generated Homebrew/AUR/Nix manifests (`pkg/`), [Repology (`cloudcdn-mcp`)](https://repology.org/project/cloudcdn-mcp/versions), and [`docs/packaging.md`](docs/packaging.md):

```bash
docker build --file Dockerfile --tag cloudcdn-mcp:local .
docker run --rm -i -e CLOUDCDN_BASE_URL="https://cloudcdn.pro" cloudcdn-mcp:local
```

### Companion Stratos CLI

Install the single-file [Stratos](https://github.com/sebastienrousseau/stratos) command-line client (each installer verifies a pinned SHA-256 digest before placing `stratos` on `$PATH`):

```bash
# macOS / Linux
curl -sL https://cloudcdn.pro/dist/stratos/install.sh | bash

# Windows (PowerShell)
irm https://cloudcdn.pro/dist/stratos/install.ps1 | iex
```

---

## Requirements

- **Node.js `>= 20.0.0`** (`engines.node` in [`package.json`](package.json), enforced in [`.github/workflows/test.yml`](.github/workflows/test.yml)).
- **`@sebastienrousseau/cloudcdn-mcp`** supports **Node.js `>= 18.0.0`** (`mcp/package.json`).
- **Cloudflare account** with Pages, Workers KV, and (optionally) D1, Vectorize, Workers AI, Durable Objects, Queues, and Image Resizing for production edge deployments.

### Minimum toolchain policy

| Surface | Floor | Raised when | Recorded in |
| :--- | :--- | :--- | :--- |
| Root build, tests, and Wrangler (`cloudcdn.pro`) | Node.js `20+` | Active Node.js LTS line reaches upstream end-of-life | [`docs/POLICIES.md`](docs/POLICIES.md) & [`CHANGELOG.md`](CHANGELOG.md) |
| MCP server (`@sebastienrousseau/cloudcdn-mcp`) | Node.js `18+` | Major SemVer release of `@sebastienrousseau/cloudcdn-mcp` | [`docs/POLICIES.md`](docs/POLICIES.md) & `mcp/package.json` |
| Cloudflare Workers runtime | `2026-06-01` | Deliberate compatibility upgrade verified by `make check` | [`wrangler.toml`](wrangler.toml) |

---

## Quick Start

```bash
# 1. Start the local Cloudflare Pages + Functions server on http://localhost:8788
npm run build:public && npx wrangler pages dev public --port 8788

# 2. Rebuild the asset manifest and TypeScript path definitions
npm run build:manifest

# 3. Run the full validation gate (ESLint, README check, responsive variants, audits, coverage)
make check
```

Connect an MCP-capable coding agent to your deployment by adding `@sebastienrousseau/cloudcdn-mcp` to `.mcp.json`:

```json
{
  "mcpServers": {
    "cloudcdn": {
      "command": "npx",
      "args": ["-y", "@sebastienrousseau/cloudcdn-mcp"],
      "env": {
        "CLOUDCDN_BASE_URL": "https://cloudcdn.pro",
        "CLOUDCDN_ACCOUNT_KEY": "your-account-key",
        "CLOUDCDN_ACCESS_KEY": "your-access-key"
      }
    }
  }
}
```

---

## The CloudCDN ecosystem

CloudCDN pairs an allocation-free Cloudflare edge runtime with typed asset manifests, a 42-tool MCP server, and a companion CLI.

| Component | Purpose | Use case |
| :--- | :--- | :--- |
| **`cloudcdn.pro` (`functions/`, `cdn/`)** | Edge middleware, 38+ API endpoints, localized UI (28 locales), passkey dashboard, and OpenAPI 3.1 console | Self-hosted multi-tenant CDN and digital asset management |
| **[`@sebastienrousseau/cloudcdn-mcp`](mcp/README.md)** | Model Context Protocol server published to npm with OIDC sigstore provenance | AI agents manage zones, assets, transforms, purges, tokens, and analytics |
| **[`stratos`](https://github.com/sebastienrousseau/stratos)** | Zero-dependency Node.js CLI distributed from `/dist/stratos/` | Terminal health checks, cache invalidation, asset queries, and HMAC signed URLs |
| **Software Marketplace (`cdn/en/dist/`, `scripts/dist/`)** | Registry-synced package catalogue served at <https://cloudcdn.pro/dist/> | OS-aware install commands across npm, crates.io, PyPI, and GitHub Releases |
| **TypeScript Asset Manifest (`cloudcdn-paths.d.ts`)** | Auto-generated path union types derived from `manifest.json` | Compile-time verification of every tenant and stock asset URL |

---

## Capabilities at a glance

| Area | Capability | Status |
| :--- | :--- | :--- |
| **Multi-tenant delivery** | Isolated `clients/<project>/v1/...` zones, `Cache-Tag` headers, immutable 1-year edge caching, 301 canonicalisation | Production |
| **Media transforms** | `/api/transform`, `/api/auto` (AVIF/WebP/PNG), `/api/lqip`, `/api/blurhash`, HLS `/api/stream`, `Save-Data` adaptation | Production |
| **Access & auth** | HMAC-SHA256 signed URLs (`/api/signed`), WebAuthn/FIDO2 passkeys, scoped SHA-256 hashed API tokens (`/api/tokens`) | Production |
| **AI & semantic search** | Vectorize `/api/search`, SSE RAG `/api/chat`, `/api/ai/{alt-text,smart-crop,moderate}` with KV neuron budget & curated fallback | Production |
| **Control & audit** | Zone GitOps (`/api/core/zones`), instant URL/tag/full `/api/purge`, 90-day `/api/core/audit-logs`, HMAC webhooks | Production |
| **Agent & API DX** | Interactive Scalar OpenAPI 3.1 explorer (`/api-reference`), 4 generated SDKs (JS/TS/Python/cURL), 42-tool MCP server | Production |
| **Accessibility & theming** | Skeletonic Stylus light/dark `[data-theme]` with zero-FOUC boot and blocking `axe-core` WCAG 2.2 AA CI checks | Production |

---

## Ecosystem comparison

CloudCDN combines self-hosted Cloudflare edge delivery with versioned DAM workflows, WebAuthn passkeys, quota-resilient AI endpoints, and first-party MCP control without external SaaS lock-in.

| Project | Self-hosted data ownership | Built-in DAM + passkey UI | Native MCP agent server |
| :--- | :---: | :---: | :---: |
| **CloudCDN** | Yes (Cloudflare + Git) | Yes | Yes (`@sebastienrousseau/cloudcdn-mcp`) |
| **Raw Cloudflare Pages / R2** | Yes | No | No |
| **Commercial DAM SaaS** | No (vendor-hosted) | Yes | Third-party wrappers only |
| **S3 + CloudFront DIY** | Yes (AWS) | No | No |

See [`docs/COMPARISON.md`](docs/COMPARISON.md) for the evidence and complete matrix.

---

## Benchmarks

Post-deploy and daily `k6` probes enforce production edge latency budgets, and local build/test pipelines execute against the 3,775-asset corpus in seconds.

| Scenario | Result | Environment |
| :--- | ---: | :--- |
| Cached tenant asset TTFB (`edge_ttfb` SLO) | `p(95) < 200 ms` | Cloudflare Edge (`edge-load-smoke.yml`, 2 VUs) |
| Dynamic Workers API TTFB (`api_ttfb` SLO) | `p(95) < 750 ms` | Cloudflare Edge (`scripts/tests/load.k6.js`) |
| Manifest + TypeScript path codegen (3,775 assets) | `~195 ms` | Local Apple Silicon, Node.js 22 |
| Root + MCP automated test suites (3,993 tests) | `~5.8 s` | Local Apple Silicon, Vitest 5 / 4 |

See [`docs/BENCHMARKS.md`](docs/BENCHMARKS.md) for methodology and full results.

---

## Features

### Architecture and three-pillar routing

```mermaid
graph TD
    A["Developer (SSH-signed commit)"] -->|push / PR| B{"GitHub Actions"}
    B -->|verify-signatures| C["Cloudflare Pages & Functions"]
    C --> D["Edge Middleware (functions/_middleware.js)"]
    D --> E["clients/<project>/v1/..."]
    D --> F["stocks/..."]
    D --> G["cdn/<locale>/... + /dashboard/ + /dist/"]
    D --> H["8 API Planes (functions/api/*)"]
```

| Public URL | Physical pillar | Behaviour |
| :--- | :--- | :--- |
| `/<project>/v1/...` | `clients/<project>/v1/...` | Tenant-isolated static delivery with `Cache-Tag` and 1-year `immutable` caching |
| `/stocks/<path>` | `stocks/<path>` | Global stock media with pre-generated `320`/`640`/`1200`/`1920` WebP variants |
| `/`, `/<locale>/`, `/api-reference`, `/dist/`, `/dashboard/` | `cdn/<locale>/...` and `cdn/shared/...` | 28 localized homepages, Scalar OpenAPI explorer, marketplace, and passkey dashboard |

Internal `/cdn/<locale>/...` paths and `cloudcdn-pro.pages.dev` requests canonicalise to `https://cloudcdn.pro` (`301` for `GET`/`HEAD` with `Cache-Control: no-store`, `308` for write methods).

### Eight authenticated API planes

| Plane | Prefix | Authentication | Capabilities |
| :--- | :--- | :--- | :--- |
| **Storage** | `/api/storage/` | `AccessKey` / `storage:*` | Single and batch asset upload, download, and deletion via signed GitOps commits |
| **Core** | `/api/core/` | `AccountKey` | Tenant zones, custom domains, edge rules, global statistics, 90-day audit logs |
| **Assets** | `/api/assets` | `AccessKey` / `assets:read` | Paginated asset catalog and per-asset metadata |
| **Insights** | `/api/insights/` | Any control-plane key | Summary, top assets, geography, errors, cache-explain, per-asset daily rollups |
| **Delivery** | `/api/transform`, `/api/auto`, `/api/signed`, `/api/stream`, `/api/purge`, `/api/lqip`, `/api/blurhash`, `/api/pipeline` | Public + `PurgeKey` + `AccountKey` | On-the-fly resize/AVIF/WebP, format negotiation, HMAC URLs, HLS, cache purge, SVG scaffold |
| **AI** | `/api/search`, `/api/chat`, `/api/ai/{alt-text,smart-crop,moderate,background-remove}` | Public + `ai:read` | Vectorize semantic search, SSE RAG concierge, and vision endpoints with quota fallback |
| **Auth** | `/api/auth/*`, `/api/passkeys/*`, `/api/tokens` | Session / `AccountKey` | WebAuthn passkeys, OAuth/email flows, rolling HMAC sessions, scoped API tokens |
| **Webhooks** | `/api/webhooks`, `/api/logs` | `AccountKey` | HMAC-signed webhook registration, queue consumer backoff, and structured log tailing |

---

## Configuration

Runtime secrets and bindings are configured in [`wrangler.toml`](wrangler.toml) and Cloudflare Pages secrets. The complete operator reference lives in [`SECRETS.md`](SECRETS.md).

| Variable / Binding | Purpose |
| :--- | :--- |
| `ACCOUNT_KEY` | Admin authentication for Core, Tokens, Webhooks, and Pipeline APIs |
| `ACCESS_KEY` | Read-only key, sent as the `AccessKey` header, for `/api/assets`, `/api/insights/*`, `/api/transform`, and `/api/ai/*`. It cannot write to storage. |
| `STORAGE_KEY` | Write authentication for `/api/storage/*`, also sent as the `AccessKey` header. It can read as well. |
| `SIGNED_URL_SECRET` | HMAC-SHA256 signing secret for `/api/signed` |
| `SIGNED_URL_MAX_TTL_SECONDS` | Longest lifetime `/api/signed` accepts, in seconds (default 31536000, 365 days) |
| `DASHBOARD_PASSWORD` | Password fallback alongside WebAuthn passkey login |
| `WEBHOOK_SECRET_KEY` | Encrypts webhook signing secrets at rest |
| `GITHUB_TOKEN` / `GITHUB_REPO` | GitOps storage mutations and pipeline scaffolding |
| `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ZONE_ID` | Instant URL, `Cache-Tag`, and full zone cache invalidation |
| `AI_DAILY_BUDGET` / `AI_CB_TTL_SEC` | Daily Workers AI neuron soft cap (default `9000`) and circuit-breaker cooldown (`60` seconds) |

---

## Examples

### Upload and scaffold a tenant zone

```bash
# Upload a single SVG to a tenant zone
curl -X PUT -H "AccessKey: YOUR_STORAGE_KEY" \
  -H "Content-Type: image/svg+xml" \
  -T ./logo.svg \
  https://cloudcdn.pro/api/storage/clients/myproject/v1/logos/logo.svg

# Or scaffold a complete tenant directory (PWA icons, banners, favicon) from one base64 SVG
curl -X POST -H "AccountKey: YOUR_ACCOUNT_KEY" \
  -H "Content-Type: application/json" \
  -d '{"mode":"client","name":"myproject","svg":"<base64-svg>"}' \
  https://cloudcdn.pro/api/pipeline
```

### Transform images and negotiate formats at the edge

```bash
# Resize to 400px WebP
curl -I 'https://cloudcdn.pro/api/transform?url=/cloudcdn/v1/logos/cloudcdn.svg&w=400&format=webp'

# Auto-negotiate AVIF > WebP > PNG based on the client Accept header
curl -I -H 'Accept: image/avif,image/webp,*/*' \
  'https://cloudcdn.pro/api/auto?path=/cloudcdn/v1/logos/cloudcdn'
```

### Drive CloudCDN from Stratos CLI

```bash
stratos health --deep
stratos purge https://cloudcdn.pro/akande/v1/logos/akande.svg
stratos signed /clients/akande/v1/logos/akande.svg --expires "$(( $(date +%s) + 86400 ))"
stratos assets --project=akande --format=svg
```

---

## When not to use CloudCDN

- **Multi-gigabyte raw media lakes or user-generated video uploads**: Canonical assets live in Git alongside Cloudflare Pages static delivery. Use Cloudflare R2 or S3 directly when storing terabytes of mutable binary blobs.
- **Live video transcoding**: CloudCDN serves pre-segmented HLS playlists (`/api/stream`, `scripts/generate-hls.mjs`); it does not transcode arbitrary raw video uploads in Workers.
- **Non-Cloudflare runtimes**: Middleware, Cache API tags, KV, D1, Vectorize, and Workers AI target the Cloudflare Workers runtime rather than generic Node.js HTTP servers.

---

## Development

```bash
make install      # deterministic npm ci in root and mcp/
make check        # single gate: lint, README template, responsive stocks, fuzz, audits, coverage
make test         # fast unit and integration run (root + mcp/)
make fuzz         # replay security parser corpus and deterministic fuzz mutations
make completions  # generate bash, zsh, and fish completions for cloudcdn-mcp
make build        # regenerate social cards, manifest.json, 28 locales, Tailwind CSS, Skeletonic CSS
make docs-lint    # scripts/readme-check.sh + markdownlint-cli2 + strict MkDocs build
make demo         # re-render .github/demo.gif from .github/demo.tape via VHS
```

Vitest enforces **99% statements, 95% branches, 99% functions, and 100% lines** across the root endpoint and utility surface ([`vitest.config.js`](vitest.config.js)), and **100%** across `@sebastienrousseau/cloudcdn-mcp` (`mcp/`). ESLint enforces per-function complexity ceilings (`McCabe <= 10`, `cognitive <= 15`, `Halstead difficulty <= 30`, `<= 60` lines per function, `<= 500` lines per file). See [`DEVELOPMENT.md`](DEVELOPMENT.md) and [`AGENTS.md`](AGENTS.md) for the complete contributor workflow.

---

## Security

- **Private vulnerability disclosure**: Do not open public issues for security findings; report privately via GitHub Security Advisories as documented in [`SECURITY.md`](SECURITY.md).
- **Cryptographic verification**: Constant-time XOR HMAC comparison across sessions, signed URLs, passkey challenges, and webhooks; fail-closed authentication whenever production secrets are unset.
- **Path and SSRF hardening**: Multi-pass URL decoding, null-byte rejection, `.git` segment blocking, unquoted SVG script-URI stripping, and origin allowlists on `/api/auto` and `/api/transform`.
- **Strict per-route CSP and HSTS preload**: Public pages enforce `script-src 'self'` without unsafe-inline hashes, paired with `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload` and daily live edge-header checks (`.github/workflows/edge-headers.yml`).
- **End-to-end supply chain controls**: Full 40-char SHA-pinned GitHub Actions, SSH commit-signature verification before every edge deploy (`deploy.yml`), detached OpenSSH `.sig` release signatures, CycloneDX SBOM generation, CodeQL analysis, ClusterFuzzLite parser fuzzing, [OpenSSF Best Practices (`Passing`)](https://www.bestpractices.dev/projects/17392), OpenSSF Scorecard, and dual `npm audit` gates.

Report vulnerabilities according to [`SECURITY.md`](SECURITY.md).

---

## Documentation

- **User & API reference**: [Interactive OpenAPI 3.1 Explorer (`cloudcdn.pro/api-reference`)](https://cloudcdn.pro/api-reference)
- **Architecture & assurance**: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/ASSURANCE-CASE.md`](docs/ASSURANCE-CASE.md), and [`docs/adr/README.md`](docs/adr/README.md)
- **Developer, governance & support guides**: [`DEVELOPMENT.md`](DEVELOPMENT.md), [`CONTRIBUTING.md`](CONTRIBUTING.md), [`GOVERNANCE.md`](GOVERNANCE.md), [`MAINTAINERS.md`](MAINTAINERS.md), [`SUPPORT.md`](SUPPORT.md), [`ROADMAP.md`](ROADMAP.md), [`MIGRATION.md`](MIGRATION.md), and [`pkg/VERIFY.md`](pkg/VERIFY.md)
- **Policies & stability**: [`docs/POLICIES.md`](docs/POLICIES.md) and [`SECRETS.md`](SECRETS.md)
- **Comparison & benchmarks**: [`docs/COMPARISON.md`](docs/COMPARISON.md) and [`docs/BENCHMARKS.md`](docs/BENCHMARKS.md)
- **Subsystem guides**: [`docs/index.md`](docs/index.md) · [`docs/mcp.md`](docs/mcp.md) · [`docs/cli.md`](docs/cli.md) · [`docs/packaging.md`](docs/packaging.md) · [`docs/theming.md`](docs/theming.md) · [`docs/accessibility.md`](docs/accessibility.md) · [`docs/observability.md`](docs/observability.md) · [`docs/pipeline-setup.md`](docs/pipeline-setup.md) · [`docs/cloudflare-zone.md`](docs/cloudflare-zone.md) · [`docs/seo.md`](docs/seo.md) · [`docs/STATUS.md`](docs/STATUS.md)

---

## Stability guarantees

- **HTTP API (`X-API-Version: 2026-04-01`)**: Date-versioned envelope. Previous API versions remain supported for **at least 12 months**, with RFC 8594 `Deprecation` and `Sunset` response headers emitted **at least 90 days** before retirement.
- **Asset URL & manifest stability**: Versioned `/<project>/v1/...` asset paths are immutable (`max-age=31536000, immutable`). Incompatible path changes require a new `/v2/` prefix, and `manifest.json` / `cloudcdn-paths.d.ts` output shapes are pinned by automated tests.
- **MCP package (`@sebastienrousseau/cloudcdn-mcp`)**: Follows Semantic Versioning; breaking changes to tool schemas or client exports ship only in major releases.
- **Minimum toolchain floor**: Node.js `>= 20` raises only when an active LTS line reaches end-of-life, recorded in [`docs/POLICIES.md`](docs/POLICIES.md) and [`CHANGELOG.md`](CHANGELOG.md).

---

## License

The project is dual-licensed under your choice of the [Apache License 2.0](LICENSE-APACHE) or [MIT license](LICENSE-MIT).
