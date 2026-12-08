<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Security Assurance Case

**Status**: Living document, reviewed on every security-touching iteration (`v0.0.17`).
**Owner**: Sebastien Rousseau ([@sebastienrousseau](https://github.com/sebastienrousseau)).
**Scope**: `cloudcdn.pro` Cloudflare Pages static delivery and Workers Functions (`functions/`), dashboard WebAuthn/HMAC authentication (`cdn/en/dashboard/`), standalone queue workers (`workers/`), `@sebastienrousseau/cloudcdn-mcp` (`mcp/`), and the CI/CD release pipeline (`.github/workflows/`, `scripts/release/`).

This document is CloudCDN's structured **assurance case** (aligned with the OpenSSF Best Practices Silver `[assurance_case]` criterion). It states the trust boundaries, threat model, explicit security claims, repository evidence backing each claim, applied secure design principles, and countered CWE weakness classes.

---

## 1. System summary

CloudCDN is an edge-hosted multi-tenant CDN, digital asset management (DAM) platform, software distribution catalogue (`/dist/`), and Model Context Protocol (MCP) server:

- **Static edge plane**: Serves immutable tenant assets (`clients/<tenant>/v1/*`), responsive WebP stock media (`stocks/images/*`), localized landing pages (`cdn/<locale>/`), and `/dist/` metadata directly from Cloudflare's edge cache.
- **Programmable API plane**: 38+ Cloudflare Pages Functions (`functions/api/*`) backed by KV (`RATE_KV`), D1 (`DB`), Vectorize (`VECTORIZE`), Durable Objects (`RATE_LIMITER`, `USAGE_METER`), and Workers AI (`AI`).
- **Operator & agent plane**: WebAuthn passkey + HMAC session dashboard (`/dashboard/*`), companion `stratos` CLI, and `@sebastienrousseau/cloudcdn-mcp` over stdio/HTTP.

---

## 2. Trust boundaries

| # | Boundary | Direction | Untrusted / sensitive data crossing boundary | Enforcing control |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Public Internet -> Cloudflare Zone Edge | Inbound | Arbitrary HTTP methods, dotfile probes (`/.git`, `/.env`), spoofed headers, cross-site asset fetches | Cloudflare TLS 1.2/1.3, DNSSEC, Custom WAF rules (`cloudflare-zone.md`), HSTS preload, `_middleware.js` security headers |
| 2 | HTTP Caller -> `/api/*` Edge Functions | Inbound | `AccountKey`, `AccessKey`, `PurgeKey`, scoped `sk_token_*`, JSON/multipart payloads, URL paths | Constant-time XOR HMAC (`functions/api/_shared.js`), `STRICT_AUTH=1` fail-closed guard, path/SVG sanitizers |
| 3 | Browser Operator -> `/dashboard/*` | Inbound / Outbound | Password form POST, WebAuthn assertions, `__Host-cdn_admin` cookie | Stateless HMAC challenges, SPKI ES256/RS256 verification (`functions/api/passkeys/index.js`), `HttpOnly; Secure; SameSite=Strict` cookies, `script-src 'self'` CSP |
| 4 | Edge Functions -> Cloudflare Bindings (KV, D1, Vectorize, AI) | Internal / Outbound | SQL parameters, KV keys, webhook secrets, AI prompts and neuron budgets | Parameterized D1 prepared statements, AES-GCM encrypted webhook secrets, KV neuron circuit breaker (`ADR 0003`) |
| 5 | Queue Worker -> External Webhook Endpoints | Outbound | Signed event payloads delivered to tenant-supplied HTTPS URLs | Origin/scheme validation, AES-GCM decryption inside consumer only, HMAC-SHA256 delivery signatures |
| 6 | Maintainer & GitHub Actions -> Cloudflare Pages / npm | Supply chain | Source commits, release tags, build artifacts, npm packages | SSH-signed commits verified in `deploy.yml`, 2-review protected `main` ruleset, `KEYS.asc` detached `.sig` preflight, GitHub OIDC Trusted Publishing (`ADR 0004`) |

---

## 3. Threat model

### Threats in scope

1. **Credential brute-forcing, timing side channels, and cross-plane privilege escalation** against control-plane (`AccountKey`), data-plane (`AccessKey`), purge (`PurgeKey`), or dashboard sessions.
2. **Path traversal, dotfile disclosure, SSRF, and stored XSS via uploaded SVG or transformed asset URLs** (`/api/storage`, `/api/pipeline`, `/api/transform`, `/api/auto`).
3. **WebAuthn replay, cross-flow challenge substitution, or inline script injection** against `/dashboard/*`.
4. **Secret leakage at rest** in KV or D1 (scoped API tokens, user passwords, webhook signing secrets).
5. **Quota exhaustion and cascading 5xx outages** targeting Workers AI (`/api/search`, `/api/chat`, `/api/ai/*`) or purge/chat endpoints.
6. **Supply-chain tampering** via unsigned commits, unpinned GitHub Actions, mutable release assets, or leaked registry tokens.

### Out-of-scope / environmental assumptions

- Compromise of Cloudflare's underlying V8 isolate hypervisor, edge TLS termination, or GitHub's OIDC token signing infrastructure.
- Volumetric Layer-3/4 DDoS attacks mitigated upstream by Cloudflare's anycast network.
- Compromise of an operator's local hardware authenticator or unlocked workstation browser profile.

---

## 4. Security claims and repository evidence

### C1. Authentication is constant-time, scope-separated, and fail-closed in production

- **Argument**: Control-plane (`AccountKey`), data-plane (`AccessKey`), and cache-invalidation (`PurgeKey`) credentials never share scope (`ADR 0002`). All secret comparisons use constant-time byte-wise XOR over HMAC digests, and `wrangler.toml` bakes `STRICT_AUTH = "1"` so missing production secrets return `401` rather than failing open.
- **Evidence**: `hmacVerify` and `constantTimeEqual` in `functions/api/_shared.js`; `STRICT_AUTH` checks in `functions/api/storage/_auth.js` and endpoint handlers; unit and fuzz verification in `scripts/tests/shared.test.js`, `scripts/tests/storage-auth.test.js`, and `fuzz/replay.mjs`.

### C2. Dashboard WebAuthn passkeys and sessions resist replay, tampering, and XSS cookie theft

- **Argument**: WebAuthn challenges embed `{nonce}.{expires_unix}.{flow_type}.{hmac}` (`300 s` TTL), binding `register` versus `auth` flows without stateful KV races. Assertions verify origin, challenge, and ECDSA P-256 / RS256 SPKI signatures before issuing `HttpOnly; Secure; SameSite=Strict` session cookies. Login scripts live in external `/dashboard/_login.js` under `script-src 'self'`.
- **Evidence**: `functions/api/passkeys/index.js`, `functions/api/auth/passkey/`, `functions/dashboard/_middleware.js`, `cdn/en/dashboard/_login.js`, `scripts/tests/passkeys.test.js`, `scripts/tests/auth-passkey.test.js`, and `scripts/tests/dashboard-login.test.js`.

### C3. Untrusted paths, origin URLs, and SVG uploads are sanitized against traversal, SSRF, and XSS

- **Argument**: Every storage and asset path undergoes multi-pass URL decoding, rejects null bytes, backslashes, `..` segments, and `.git`/dotfile prefixes. `/api/transform` and `/api/auto` restrict upstream fetches to an explicit origin allowlist. Uploaded SVGs strip `<script>`, `<foreignObject>`, inline `on*` event attributes, and `javascript:`/`data:text/html` URIs (quoted and unquoted).
- **Evidence**: `sanitizePath` and `sanitizeSvg` in `functions/api/_shared.js`; SSRF origin checks in `functions/api/transform.js` and `functions/api/auto.js`; adversarial regression suites in `scripts/tests/security.test.js`, `scripts/tests/transform.test.js`, and continuous ClusterFuzzLite execution (`.clusterfuzzlite/`, `fuzz/replay.mjs`).

### C4. Stored credentials and secrets are hashed or authenticated-encrypted at rest

- **Argument**: Multi-tenant user passwords use PBKDF2-SHA256 (`100,000` iterations, random per-user salt). Scoped API tokens (`/api/tokens`) store only SHA-256 digests and 8-character display prefixes. Webhook signing secrets (`/api/webhooks`) are encrypted with AES-256-GCM before KV storage and redacted to the last 4 characters in API responses.
- **Evidence**: `functions/api/auth/_lib.js`, `functions/api/tokens.js`, `functions/api/webhooks.js`, `functions/api/webhook_consumer.js`, `scripts/tests/tokens.test.js`, and `scripts/tests/webhooks.test.js`.

### C5. Resource budgets and three-layer fallbacks prevent quota-induced denial of service

- **Argument**: Per-IP rate counters in KV and atomic Durable Objects (`functions/api/rate_limiter_do.js`) bound bursty endpoints, while daily Workers AI neuron tracking trips a KV circuit breaker (`ai:cb:open`) that degrades `/api/search` to deterministic fuzzy matching and `/api/chat` to a curated FAQ (`ADR 0003`).
- **Evidence**: `functions/api/search.js`, `functions/api/chat.js`, `functions/api/rate_limiter_do.js`, `scripts/tests/search.test.js`, `scripts/tests/chat.test.js`, and `scripts/tests/rate-limiter-do.test.js`.

### C6. Edge headers and WAF rules are continuously verified against live production

- **Argument**: Static and HTML responses enforce `Strict-Transport-Security` (`preload`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cross-Origin-Resource-Policy: cross-origin` on shared assets, and route-specific CSP. Zone WAF rules block dotfile probes and non-`GET`/`HEAD`/`OPTIONS` methods on static paths while permitting `/api/*` and `/dashboard/*`.
- **Evidence**: `functions/_middleware.js`, `_headers`, `cloudflare-zone.md`, `scripts/check-edge-headers.mjs`, `scripts/tests/check-edge-headers.test.js`, and `.github/workflows/edge-headers.yml`.

### C7. Releases and deployments enforce end-to-end cryptographic provenance

- **Argument**: Every commit on `main` passes a 2-approver ruleset (`Branch-Protection: 10/10`), full SHA-pinned workflows, CodeQL, dual `npm audit`, and `deploy.yml`'s `verify-signatures` SSH gate before Cloudflare Pages deployment. Release tags and artifacts are verified offline against `KEYS.asc` (`scripts/release/preflight.mjs`), published as immutable GitHub releases with SLSA provenance, and shipped to npm via OIDC Trusted Publishing (`ADR 0004`).
- **Evidence**: `.github/workflows/deploy.yml`, `.github/workflows/release.yml`, `.github/workflows/scorecard.yml`, `scripts/release/preflight.mjs`, `scripts/tests/release-preflight.test.js`, and [`KEYS.asc`](https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/KEYS.asc).

---

## 5. Application of secure design principles

| Principle (Saltzer & Schroeder) | How CloudCDN applies it |
| :--- | :--- |
| **Economy of mechanism** | Edge Functions use Web-standard `crypto.subtle`, `URL`, and `Headers` with zero third-party npm packages in the Workers bundle; complexity ceilings (`McCabe <= 10`, `cognitive <= 15`, `Halstead <= 30`) keep handlers auditable. |
| **Fail-safe defaults** | `STRICT_AUTH=1` rejects requests when secrets are missing; CORS, origin allowlists, and passkey assertion checks fail closed on malformed or incomplete inputs. |
| **Complete mediation** | `functions/_middleware.js`, `functions/dashboard/_middleware.js`, and per-endpoint auth helpers validate every non-static request; static exclusions in `_routes.json` are read-only files. |
| **Open design** | Security relies exclusively on secret keys (`SECRETS.md`) and standard algorithms (ECDSA P-256, RS256, AES-256-GCM, HMAC-SHA256, PBKDF2-SHA256) in a fully public dual-licensed repository. |
| **Separation of privilege** | `AccountKey`, `AccessKey`, `PurgeKey`, scoped `sk_token_*`, and dashboard `__Host-cdn_admin` cookies hold disjoint permissions (`ADR 0002`); CI workflows default to `permissions: contents: read`. |
| **Least privilege** | Scoped API tokens grant per-capability access; npm publishing uses ephemeral job-scoped OIDC tokens (`ADR 0004`); the container image runs as non-root `USER 65532:65532`. |
| **Least common mechanism** | Tenant assets are namespaced under `/clients/<tenant>/v1/` and D1 queries scope rows by `tenant_id` / `user_id` with parameterized statements. |
| **Psychological acceptability** | Operators sign in with one-click WebAuthn passkeys and mint scoped tokens or signed URLs via single `stratos` CLI or MCP tool calls without handling raw HMAC math. |

---

## 6. Countered CWE weakness classes

| CWE | Weakness class | Countermeasure and verification |
| :--- | :--- | :--- |
| **CWE-22** | Path Traversal | Iterative URL decoding, `..`/null-byte/dotfile rejection in `sanitizePath` (`scripts/tests/security.test.js`, `fuzz/replay.mjs`) |
| **CWE-79** | Cross-Site Scripting (XSS) | `sanitizeSvg` allowlist/stripper, `X-Content-Type-Options: nosniff`, externalized scripts under `script-src 'self'` CSP (`scripts/tests/middleware.test.js`, `fuzz/replay.mjs`) |
| **CWE-89** | SQL Injection | Parameterized Cloudflare D1 `.prepare(...).bind(...)` queries across all `functions/api/auth/*` and `functions/api/core/*` modules |
| **CWE-208** | Observable Timing Discrepancy | Constant-time HMAC digest XOR comparison across API keys, cookies, signed URLs, and passkey challenges (`functions/api/_shared.js`) |
| **CWE-287** | Improper Authentication | Fail-closed `STRICT_AUTH=1`, WebAuthn SPKI signature verification, and stateless flow-typed HMAC challenges (`scripts/tests/passkeys.test.js`) |
| **CWE-327** | Broken Cryptographic Algorithm | Exclusive use of SHA-256, HMAC-SHA256, AES-256-GCM, PBKDF2-SHA256, ECDSA P-256, RS256, and TLS 1.2/1.3 |
| **CWE-352** | Cross-Site Request Forgery (CSRF) | `SameSite=Strict; Secure; HttpOnly` session cookies and explicit header-based API tokens |
| **CWE-400** | Uncontrolled Resource Consumption | Request body size checks, KV/Durable Object rate limiting, ESLint complexity ceilings, and Workers AI neuron circuit breakers (`ADR 0003`) |
| **CWE-522** | Insufficiently Protected Credentials | PBKDF2-SHA256 salted password hashes, SHA-256 hashed API tokens, and AES-256-GCM encrypted webhook secrets |
| **CWE-829** | Untrusted Control Sphere / Supply Chain | 40-char SHA-pinned GitHub Actions, SSH commit verification, `KEYS.asc` artifact `.sig` preflight, immutable releases, and dual `npm audit` gates |
| **CWE-918** | Server-Side Request Forgery (SSRF) | Strict origin/hostname allowlisting and scheme validation in `/api/transform`, `/api/auto`, and webhook consumers (`scripts/tests/transform.test.js`) |
