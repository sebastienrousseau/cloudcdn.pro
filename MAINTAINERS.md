<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Maintainers

CloudCDN (`cloudcdn.pro` and `@sebastienrousseau/cloudcdn-mcp`) is currently maintained by a single person. This document records the active maintainer, the external services required to operate and release the project, and the procedures for planned succession or an unplanned community fork.

## Current maintainer

| Role | Name | Contact | GitHub |
| :--- | :--- | :--- | :--- |
| Lead Maintainer | Sebastien Rousseau | [Private vulnerability report](https://github.com/sebastienrousseau/cloudcdn.pro/security/advisories/new) | [@sebastienrousseau](https://github.com/sebastienrousseau) |

Best-effort response targets:

- **Security disclosures** (`SECURITY.md`): acknowledgement within **3 business days**, severity assessment within **7 days**, coordinated disclosure within **90 days**.
- **Issues and pull requests**: initial triage within **7 days**.

## External services and accounts

A co-maintainer or successor taking over the project either assumes access to these services or stands up equivalent bindings under their own accounts using the configuration files below.

| # | Service | Location / Identifier | Purpose | Configuration in repo |
| :--- | :--- | :--- | :--- | :--- |
| 1 | GitHub repository | `github.com/sebastienrousseau/cloudcdn.pro` | Source of truth, issues, rulesets, immutable releases | `.github/` |
| 2 | GitHub Actions & OIDC | `sebastienrousseau/cloudcdn.pro` | CI gates, SLSA build provenance, Scorecard, Pages deploy | `.github/workflows/` |
| 3 | Cloudflare Pages & Workers | Project `cloudcdn-pro` (`cloudcdn.pro` zone) | Static asset delivery, 38+ edge API endpoints, KV, D1, Vectorize, Workers AI | `wrangler.toml`, `SECRETS.md`, `docs/cloudflare-zone.md` |
| 4 | Cloudflare DNS & WAF | Zone `cloudcdn.pro` | DNSSEC, HSTS preload, Transform Rules, Custom WAF rules | `docs/cloudflare-zone.md`, `scripts/check-edge-headers.mjs` |
| 5 | npm registry | `@sebastienrousseau/cloudcdn-mcp` | Published MCP server via OIDC Trusted Publishing + Sigstore | `mcp/package.json`, `.github/workflows/release.yml` |
| 6 | OpenSSH signing key | Published on GitHub (`github.com/sebastienrousseau.keys`) and pinned in repo | Signs commits, annotated release tags, and `.sig` release artifacts | `KEYS.asc`, `pkg/VERIFY.md`, `scripts/release/preflight.mjs` |
| 7 | OpenSSF Scorecard & Best Practices | Project `17392` (`bestpractices.dev/projects/17392`) | Continuous supply-chain and engineering posture verification | `.github/workflows/scorecard.yml`, `README.md` |

## Succession procedure

### Voluntary hand-off (planned)

1. **Announce**: Open a pinned tracking issue at least **14 days** before transferring maintainership, linking this document.
2. **Transfer or move repository**: Transfer `sebastienrousseau/cloudcdn.pro` to a shared GitHub organization or the incoming maintainer's account so issue history, stars, rulesets, and immutable releases remain intact.
3. **Rotate signing trust**: Add the incoming maintainer's OpenSSH public key to `KEYS.asc` via a signed pull request before retiring the outgoing key, preserving historical verification instructions in `pkg/VERIFY.md`.
4. **Rebind Cloudflare and npm**: Provision fresh Cloudflare API tokens and Worker secrets (`SECRETS.md`) in the target Cloudflare account, verify live edge posture with `node scripts/check-edge-headers.mjs`, and update npm Trusted Publishing (`release.yml`) for the target npm scope or maintainer list.
5. **Update governance records**: Update `MAINTAINERS.md`, `GOVERNANCE.md`, `.github/CODEOWNERS`, `SECURITY.md`, and `CITATION.cff` in a signed pull request.

### Community fork (unplanned)

If the lead maintainer is unresponsive for **6 consecutive months** (no commits, no pull-request reviews, no issue responses, and no releases), contributors are encouraged to continue under a community fork:

1. Fork `sebastienrousseau/cloudcdn.pro` under its dual `Apache-2.0 OR MIT` license.
2. Replace `KEYS.asc`, `.github/CODEOWNERS`, and `CITATION.cff` with the new maintainers' identities and signing keys.
3. Provision a clean Cloudflare Pages project, KV namespace, D1 database (`migrations/`), and optional Vectorize index using `wrangler.toml` and `SECRETS.md`, then apply the zone rules documented in `docs/cloudflare-zone.md`.
4. Update the npm package scope in `mcp/package.json` if publishing the MCP server under a new namespace, and configure npm OIDC Trusted Publishing for the fork repository.
5. Run `make check` and `node scripts/check-edge-headers.mjs --base https://<new-domain>` to confirm parity.

### Emergency credential or key compromise

1. Revoke the affected GitHub token, Cloudflare API token, or Worker secret immediately (`SECRETS.md` lists rotation blast radius per secret; rotating `DASHBOARD_PASSWORD`, `SIGNED_URL_SECRET`, or `ACCOUNT_KEY` invalidates outstanding sessions, signed URLs, or admin calls without code changes).
2. If the maintainer's OpenSSH signing key is compromised, revoke it on GitHub, replace `KEYS.asc` from a freshly generated hardware-backed key, and publish a GitHub Security Advisory identifying the last verified commit and release tag.
