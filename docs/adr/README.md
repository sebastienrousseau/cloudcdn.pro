<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Architecture Decision Records

Load-bearing architectural decisions for `cloudcdn.pro` and `@sebastienrousseau/cloudcdn-mcp`. Each record captures the context, decision, and trade-offs that govern future changes.

| Record | Status | Summary |
| :--- | :--- | :--- |
| [0001 — Edge-First Static Delivery on Cloudflare Pages and Workers](0001-edge-first-cloudflare-pages-and-workers.md) | Accepted | Serve canonical Git-tracked assets from Cloudflare Pages alongside zero-origin Workers Functions |
| [0002 — Dual-Plane Constant-Time Authentication](0002-dual-plane-constant-time-authentication.md) | Accepted | Separate `AccessKey` storage mutations from `AccountKey` control-plane routes with fail-closed HMAC verification |
| [0003 — Bounded Workers AI Budgets and Three-Layer Fallbacks](0003-workers-ai-budget-and-three-layer-fallback.md) | Accepted | Enforce daily KV neuron caps, circuit breakers, and cache/curated/fuzzy degradation so `/api/search` and `/api/chat` never 5xx |
| [0004 — Scoped Tag Namespaces and OIDC Trusted Publishing](0004-tag-scoped-mcp-trusted-publishing.md) | Accepted | Disambiguate `v0.*` repository tags from `mcp/v*` npm OIDC Sigstore provenance publishes |
