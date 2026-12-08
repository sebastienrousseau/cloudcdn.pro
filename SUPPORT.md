<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Support

Where to find documentation, ask questions, report defects, and check compatibility windows for `cloudcdn.pro` and `@sebastienrousseau/cloudcdn-mcp`.

## Documentation and self-service

- **Quick start and overview**: [`README.md`](README.md)
- **Interactive REST API explorer**: <https://cloudcdn.pro/api-reference>
- **Architecture and ADRs**: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/adr/README.md`](docs/adr/README.md)
- **Security assurance case**: [`docs/ASSURANCE-CASE.md`](docs/ASSURANCE-CASE.md)
- **Local development and CI gates**: [`DEVELOPMENT.md`](DEVELOPMENT.md)
- **MCP server reference**: [`docs/mcp.md`](docs/mcp.md) and [`mcp/README.md`](mcp/README.md)
- **Migration from other CDNs**: [`MIGRATION.md`](MIGRATION.md)
- **Live health and SLO posture**: [`docs/STATUS.md`](docs/STATUS.md) and `https://cloudcdn.pro/api/health`

## Bug reports

Open an issue using the structured bug template at <https://github.com/sebastienrousseau/cloudcdn.pro/issues/new/choose>. Include:

1. The exact URL, CLI invocation, or MCP tool call that triggered the problem.
2. Expected HTTP status / JSON payload versus observed output (redact all `AccountKey`, `AccessKey`, `PurgeKey`, and cookie values).
3. Node.js version (`node --version`) or browser / region when relevant.

## Feature requests and API proposals

Open a feature request issue at <https://github.com/sebastienrousseau/cloudcdn.pro/issues/new/choose> before writing large patches. Check [`ROADMAP.md`](ROADMAP.md) first to verify the idea does not conflict with an explicit architectural non-goal.

## Security vulnerabilities

**Do not** open a public issue for security findings. Report suspected vulnerabilities privately through [GitHub private vulnerability reporting](https://github.com/sebastienrousseau/cloudcdn.pro/security/advisories/new), or to the contact in <https://cloudcdn.pro/.well-known/security.txt>, as detailed in [`SECURITY.md`](SECURITY.md).

## Supported versions and upgrade policy

- **Edge service (`cloudcdn.pro`)**: Continuously deployed from signed commits on `main`; fixes roll forward on `feat/v<next-version>` (`SECURITY.md`, `docs/POLICIES.md`).
- **HTTP API (`X-API-Version: 2026-04-01`)**: Previous date-versioned API contracts remain supported for **at least 12 months**, with RFC 8594 `Deprecation` and `Sunset` headers emitted **at least 90 days** before retirement.
- **MCP server (`@sebastienrousseau/cloudcdn-mcp`)**: Follows Semantic Versioning on npm (`>= 18.0.0` Node.js floor; root tooling requires Node.js `>= 20.0.0`). Upgrade instructions and breaking notes appear in [`CHANGELOG.md`](CHANGELOG.md).

## Response expectations

CloudCDN is maintained on a best-effort open-source basis by a single maintainer (`MAINTAINERS.md`); there is no commercial SLA tier. Clear, reproducible reports with minimal test cases are triaged fastest. All interactions follow [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).
