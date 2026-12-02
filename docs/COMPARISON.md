<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Ecosystem Comparison

How self-hosted `cloudcdn.pro` compares to common asset-delivery and digital asset management (DAM) options, grounded strictly in capabilities implemented in this repository.

---

## Capability matrix

| Dimension | **CloudCDN (`cloudcdn.pro`)** | Raw Cloudflare Pages / R2 | Commercial DAM SaaS | S3 + CloudFront DIY |
| :--- | :---: | :---: | :---: | :---: |
| **Hosting & data ownership** | Self-hosted in your Cloudflare account + Git repo | Self-hosted in Cloudflare | Vendor-hosted SaaS | Self-hosted in AWS |
| **Multi-tenant zone isolation & per-tag purge** | Built-in (`clients/<tenant>/v1/...`, `Cache-Tag`) | Manual Worker code required | Paid enterprise tiers | Custom Lambda@Edge / tags |
| **TypeScript asset path safety (`cloudcdn-paths.d.ts`)** | Generated from `manifest.json` on build | None | Proprietary SDKs | None |
| **Edge image transforms + `Save-Data` adaptation** | `/api/transform`, `/api/auto`, `/api/lqip`, `/api/blurhash` | Manual Image Resizing wiring | Built-in (metered per transform) | Separate CloudFront Functions + Sharp |
| **Semantic search + quota-resilient AI vision** | Vectorize + Workers AI with KV budget & curated fallback | None out of the box | Add-on AI credits | Custom Bedrock / OpenSearch |
| **WebAuthn passkey dashboard + 90-day audit trail** | Built-in (`/dashboard/`, `/api/core/audit-logs`) | Cloudflare dashboard only | Built-in | IAM console + CloudTrail |
| **Native Model Context Protocol (MCP) server** | `@sebastienrousseau/cloudcdn-mcp` (42+ tools, 6 resources) | None | Rare / third-party wrappers | None |
| **Cryptographic commit gate before deploy** | Enforced (`deploy.yml` `verify-signatures`) | Optional | N/A | Custom CodePipeline step |
| **License** | `Apache-2.0 OR MIT` | Platform service | Proprietary | Platform service |

---

## Evidence in this repository

- **Multi-tenant routing and canonicalisation**: `functions/_middleware.js` and `scripts/tests/middleware.test.js`.
- **Transforms, format negotiation, signed URLs, and HLS**: `functions/api/transform.js`, `functions/api/auto.js`, `functions/api/signed.js`, `functions/api/stream.js`.
- **Quota-resilient AI search, concierge, and vision**: `functions/api/_shared.js`, `functions/api/search.js`, `functions/api/chat.js`, `functions/api/ai/`.
- **Passkey authentication and scoped tokens**: `functions/api/auth/passkey/`, `functions/api/tokens.js`.
- **MCP server**: `mcp/server.js`, `mcp/lib/`, and `mcp/tests/` (150 tests at 100% coverage).
- **WCAG 2.2 AA accessibility gate**: `.github/workflows/test.yml` (`accessibility` job with `@axe-core/playwright`).

---

## When another tool fits better

- Choose **Cloudflare R2 or S3 directly** when storing multi-gigabyte raw media archives or user uploads that exceed Git-backed repository limits (`CloudCDN` stores canonical source assets in Git alongside Pages static delivery).
- Choose a **dedicated video transcoding pipeline** (Cloudflare Stream, Mux, FFmpeg farm) when ingesting arbitrary user-uploaded raw video formats; `CloudCDN` delivers pre-segmented HLS playlists (`scripts/generate-hls.mjs`, `/api/stream`) rather than transcoding video at the edge.
- Choose a **traditional relational CMS** when non-technical editors need complex multi-step approval workflows outside passkey dashboard uploads and GitOps pull requests.
