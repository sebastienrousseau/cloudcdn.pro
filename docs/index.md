<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# CloudCDN Documentation

Operational, architectural, and API documentation for [`cloudcdn.pro`](https://cloudcdn.pro) and [`@sebastienrousseau/cloudcdn-mcp`](https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/mcp/README.md).

Interactive REST API endpoints are also documented via the live [Scalar OpenAPI 3.1 console (`cloudcdn.pro/api-reference`)](https://cloudcdn.pro/api-reference) and [`README.md`](https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/README.md).

## Guides and References

| Document | Scope |
| :--- | :--- |
| [Architecture](ARCHITECTURE.md) | Request lifecycle, Cloudflare bindings, multi-tenant storage, and security boundaries |
| [Security Assurance Case](ASSURANCE-CASE.md) | Trust boundaries, threat model, claims with evidence, secure design principles, and CWE countermeasures |
| [Decision Records (`adr/`)](adr/README.md) | Load-bearing architectural decisions (`0001` through `0004`) |
| [Policies & Stability](POLICIES.md) | HTTP API versioning, deprecation windows, and minimum toolchain guarantees |
| [Ecosystem Comparison](COMPARISON.md) | Feature matrix against commercial CDNs and self-hosted asset servers |
| [Benchmarks](BENCHMARKS.md) | Edge TTFB, search latency, and bundle-size measurements |
| [MCP Server](mcp.md) | 42-tool Model Context Protocol server across 9 CloudCDN API planes |
| [CLI Reference](cli.md) | Companion `stratos` CLI commands and `cloudcdn-mcp` shell completions |
| [Packaging & Distribution](packaging.md) | Downstream packaging, digest-pinned container image, and Repology tracking |
| [Pipeline Setup](pipeline-setup.md) | Automated asset ingestion and responsive variant generation |
| [Accessibility](accessibility.md) | WCAG 2.2 AA contrast budgets and blocking `axe-core` gates |
| [Theming](theming.md) | Skeletonic Stylus `[data-theme]` design tokens and zero-FOUC boot |
| [Observability](observability.md) | Structured logs, W3C trace headers, and audit trails |
| [SEO & Metadata](seo.md) | 28-locale `hreflang`, JSON-LD structured data, and OpenGraph social cards |
| [Cloudflare Zone](cloudflare-zone.md) | DNS, HSTS preload, TLS, and WAF posture |
| [Service Status](STATUS.md) | Health probes, SLO targets, and Workers AI quota fallback layers |
