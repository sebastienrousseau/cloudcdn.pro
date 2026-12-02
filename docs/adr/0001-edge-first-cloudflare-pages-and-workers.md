<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# 0001. Edge-First Static Delivery on Cloudflare Pages and Workers

- **Status**: Accepted
- **Date**: 2026-06-01

## Context

Multi-tenant digital asset management (DAM) platforms traditionally combine an object store, an origin application tier, a relational metadata database, and an external CDN. Each hop introduces operational credentials, cold-start latency, and egress fees, while mutable object buckets lack cryptographic commit history unless paired with separate audit infrastructure.

## Decision

Store canonical tenant (`clients/<project>/v1/...`), stock (`stocks/`), and software distribution (`cdn/en/dist/`) assets directly in Git, deploy static files through Cloudflare Pages, and execute all dynamic routing, media negotiation, and control-plane endpoints inside Cloudflare Pages Functions (`functions/`). Every deploy requires SSH signature verification across the pushed commit range before touching production (`deploy.yml`).

## Consequences

- **Positive**: Cached static assets achieve sub-100 ms global p95 TTFB with zero origin servers, immutable 1-year `Cache-Control` headers, `Cache-Tag` purge granularity, and signed Git provenance on every asset mutation.
- **Negative**: Repository checkout size grows with tracked media variants, making CloudCDN deliberately unsuitable for multi-gigabyte user-generated raw video lakes (documented in [`README.md`](https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/README.md#when-not-to-use-cloudcdn)).
