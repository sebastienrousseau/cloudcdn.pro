<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# 0004. Scoped Tag Namespaces and OIDC Trusted Publishing

- **Status**: Accepted
- **Date**: 2026-10-23

## Context

This monorepo ships two independently versioned release streams: the `cloudcdn.pro` platform (`v0.0.1`, `v0.0.2`, ...) and the published `@sebastienrousseau/cloudcdn-mcp` npm package (`0.1.1`, `0.1.2`, ...). Sharing an unprefixed `v*` tag namespace caused an early `@cloudcdn/mcp-server` `v0.1.0` tag to collide with repository tag sorting, while long-lived static `NPM_TOKEN` secrets posed avoidable credential-exposure risk.

## Decision

Reserve `v0.*` tags exclusively for `cloudcdn.pro` platform releases (enforced by `scripts/release/preflight.mjs` and `scripts/release/next-version.mjs`) and scope all MCP server releases under `mcp/v*` (`.github/workflows/release.yml`). Publish `@sebastienrousseau/cloudcdn-mcp` solely through GitHub Actions OIDC Trusted Publishing (`id-token: write` + `npm publish --provenance`) with zero stored `NPM_TOKEN` secrets.

## Consequences

- **Positive**: Platform and MCP SemVer lifecycles evolve without tag collisions, every npm tarball carries a verifiable SLSA v1 Sigstore provenance attestation, and no static npm token exists to rotate or leak.
- **Negative**: Release scripts verify both tag namespaces explicitly, and the legacy pre-split `v0.1.0` tag remains preserved as historical Git history while scoped out of `v0.0.*` platform iteration queries.
