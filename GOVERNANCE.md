<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Governance

This document describes how `cloudcdn.pro` and `@sebastienrousseau/cloudcdn-mcp` are governed: who holds decision authority, how changes land, and how continuity and succession work.

## Current model

CloudCDN is **maintainer-led**. In the `0.0.x` series it has a single lead maintainer, [Sebastien Rousseau](https://github.com/sebastienrousseau), who is responsible for architectural direction, security response, Cloudflare zone posture, and signed releases.

A single-maintainer model carries an explicit bus-factor risk (`bus_factor = 1`). Rather than obscuring that fact, every build, test, lint, and release gate is codified in versioned scripts and GitHub Actions workflows so no step depends on undocumented tribal knowledge, and the succession and fork procedures are recorded in [`MAINTAINERS.md`](MAINTAINERS.md).

## Roles and responsibilities

### Users

Anyone deploying CloudCDN, consuming assets from `cloudcdn.pro`, running `@sebastienrousseau/cloudcdn-mcp`, or filing bug reports and questions (`SUPPORT.md`). No special status is required.

### Contributors

Anyone who opens an issue, participates in design discussions, or submits a pull request (`CONTRIBUTING.md`). Every contribution must pass the automated validation gate (`make check`), carry a Developer Certificate of Origin (`Signed-off-by:`) trailer, and be cryptographically signed.

### Maintainer

Holds merge authority on `sebastienrousseau/cloudcdn.pro`, manages Cloudflare production bindings and secrets (`SECRETS.md`), signs release tags (`KEYS.asc`), and coordinates vulnerability disclosures (`SECURITY.md`).

**Current maintainer**: Sebastien Rousseau (`@sebastienrousseau`).

Core responsibilities:

- Review pull requests and uphold code-quality, accessibility, and complexity gates.
- Triage issues and pull requests on a best-effort 7-day cadence.
- Respond to private vulnerability reports within the targets set in [`SECURITY.md`](SECURITY.md) (acknowledgement within 3 business days, severity assessment within 7 days, 90-day disclosure window).
- Cut cryptographically signed, immutable releases verified by `npm run release:preflight`.
- Keep dependencies audited (`npm audit` across root and `mcp/`) and CI green on `main`.

### Becoming a maintainer

Contributors who land multiple non-trivial, well-tested changes, uphold the security and complexity invariants in [`AGENTS.md`](AGENTS.md), and demonstrate sound judgement on API compatibility may be invited to join as co-maintainers by the lead maintainer. Growing to two or more active maintainers is an explicit long-term milestone on the path toward `1.0`.

## Decision-making

- **Routine changes** (bug fixes, test additions, documentation updates, audited dependency bumps): proposed on the active iteration branch (`feat/v<next-version>`) via pull request and merged once all required status checks and reviews are satisfied.
- **Architectural or contract-affecting changes** (HTTP API surfaces, authentication flows, Cloudflare bindings, toolchain floors, or new third-party dependencies): discussed in an issue first and recorded as an Architecture Decision Record under [`docs/adr/`](docs/adr/README.md).
- **Tie-breaking**: while the project has one maintainer, final scope and design decisions rest with the lead maintainer, with written rationale left on the relevant issue, pull request, or ADR.

All changes, including the maintainer's own, land via pull request on `main` with branch protection enforced for administrators (`Branch-Protection: 10/10`). Direct pushes to `main` are disabled.

## Access continuity and succession

The complete inventory of external accounts, signing keys, Cloudflare bindings, and step-by-step hand-off or community-fork procedures lives in [`MAINTAINERS.md`](MAINTAINERS.md):

- **Open licensing**: Every source file is dual-licensed under [`Apache-2.0`](LICENSE-APACHE) or [`MIT`](LICENSE-MIT), permitting unrestricted community forks at any time.
- **Publicly verifiable provenance**: Commits and release tags are signed with the OpenSSH key published in [`KEYS.asc`](KEYS.asc), release artifacts carry detached `.sig` signatures (`pkg/VERIFY.md`), GitHub releases are published with immutability and SLSA provenance attestations, and `@sebastienrousseau/cloudcdn-mcp` publishes via keyless npm Trusted Publishing (OIDC + Sigstore Rekor).
- **Security assurance**: Threat boundaries, claims, evidence, and CWE countermeasures are documented in [`docs/ASSURANCE-CASE.md`](docs/ASSURANCE-CASE.md) so a co-maintainer or fork inherits explicit invariants rather than implicit assumptions.
- **Unplanned unavailability**: If the maintainer is unreachable for 6 months or longer (no commits, issue responses, or releases), the community fork procedure in [`MAINTAINERS.md`](MAINTAINERS.md#community-fork-unplanned) applies.

## Code of conduct and security

All project spaces are governed by [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). Suspected security vulnerabilities must follow the private reporting instructions in [`SECURITY.md`](SECURITY.md).

## Amending governance

Changes to `GOVERNANCE.md` are proposed and reviewed via pull request like any other repository change.
