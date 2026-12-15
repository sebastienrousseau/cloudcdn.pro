<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Policies & Stability Guarantees

This document records the toolchain floor, versioning rules, deprecation windows, and output-stability contracts for `cloudcdn.pro` and `@sebastienrousseau/cloudcdn-mcp`.

---

## Minimum toolchain policy

| Surface | Minimum version | Enforced by | Policy for raising |
| :--- | :--- | :--- | :--- |
| **Repository (`cloudcdn.pro`)** | Node.js `>= 22.0.0` | `package.json` (`engines.node`) + `.github/workflows/test.yml` | Raised only when an active Node.js LTS line reaches upstream end-of-life, recorded in `CHANGELOG.md` |
| **MCP server (`@sebastienrousseau/cloudcdn-mcp`)** | Node.js `>= 22.0.0` | `mcp/package.json` (`engines.node`) + `.github/workflows/test.yml` | Raised only in a major version bump of `@sebastienrousseau/cloudcdn-mcp` |
| **Cloudflare Workers runtime** | `compatibility_date = "2026-06-01"` | `wrangler.toml` | Advanced deliberately after running the full Vitest + local Wrangler integration suite |

---

## Versioning and compatibility axes

1. **Repository iterations (`v0.0.x`)**:
   - Tags begin at `v0.0.1` and increment strictly by `0.0.1` (`v0.0.9` -> `v0.0.10` ... -> `v0.0.999` -> `v0.1.0`).
   - Every iteration ships from a single `feat/v<next-version>` pull request after passing CI, signature verification, and `npm run release:preflight`.
2. **HTTP API (`X-API-Version`)**:
   - Every API response carries `X-API-Version` (currently `2026-04-01`) and `apiVersion` in JSON envelopes.
   - When a new API date version is introduced, the prior version remains supported for **at least 12 months**.
   - Removals or incompatible contract changes emit RFC 9745 `Deprecation` and RFC 8594 `Sunset` headers **at least 90 days** before retirement.
   - Errors are RFC 9457 Problem Details (`application/problem+json`) since v0.0.33. The legacy `HttpCode` and `Message` members stay in error bodies until at least **2027-12-08**; error responses will carry `Deprecation` and `Sunset` headers for them from 2027-09-09.
3. **Asset URL and manifest stability**:
   - Tenant asset URLs follow `/<project>/v1/<category>/<asset>`, backed by immutable `Cache-Control: public, max-age=31536000, immutable` headers. Existing versioned paths are never mutated in place; incompatible asset layouts move to `/v2/`.
   - Generated `manifest.json` entries and `cloudcdn-paths.d.ts` union types are deterministic and verified by `scripts/tests/manifest.test.js`.
4. **MCP server (`@sebastienrousseau/cloudcdn-mcp`)**:
   - Published to npm under `mcp/v*` tags with sigstore OIDC provenance.
   - Follows Semantic Versioning: tool-input or response-envelope breaking changes ship only in major versions.

---

## Dependency and supply-chain discipline

- **Strict minimum dependencies**: Root manifest carries two production dependencies (`@simplewebauthn/server` for WebAuthn passkey verification and `sharp` for offline build-time image conversion; the Cloudflare static asset-delivery middleware itself has zero npm dependencies).
- **7-day release soak**: Routine npm updates observe a 7-day `min-release-age` soak window; security advisories are constrained in `overrides` or replaced by minimal audited in-house packages under `vendor/`.
- **Pinned automation**: Every GitHub Action in `.github/workflows/` is pinned by full 40-character commit SHA and audited by CodeQL (`actions` query pack) and OpenSSF Scorecard.
