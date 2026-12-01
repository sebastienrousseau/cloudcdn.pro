<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->

# AGENTS.md

Invariants and guidelines for AI-assisted contributors working in `cloudcdn.pro` (CloudCDN).

This repository strictly conforms to the global standards defined in:

- [`/Users/seb/Code/AGENTS.md`](/Users/seb/Code/AGENTS.md) (Code Repositories Standard)
- [`/Users/seb/Code/PR-TEMPLATE.md`](/Users/seb/Code/PR-TEMPLATE.md) (PR Description Specification)
- [`/Users/seb/Code/README-TEMPLATE.md`](/Users/seb/Code/README-TEMPLATE.md) (Canonical README Specification)
- [`/Users/seb/Code/REPO-STANDARD.md`](/Users/seb/Code/REPO-STANDARD.md) (Repository Gold Standard)
- [`/Users/seb/Code/CLOUDFLARE-STANDARD.md`](/Users/seb/Code/CLOUDFLARE-STANDARD.md) (Cloudflare + Edge Gold Standard)

Read this whole file before modifying any code.

---

## What this repository is and why it exists

`cloudcdn.pro` is a self-hosted, multi-tenant CDN, digital asset management (DAM) platform, and software distribution marketplace built on Cloudflare Pages, Workers, KV, D1, Vectorize, and Workers AI. It ships alongside the [`@sebastienrousseau/cloudcdn-mcp`](mcp/README.md) Model Context Protocol server (`mcp/`) and serves the companion [`stratos`](https://github.com/sebastienrousseau/stratos) CLI installers under `/dist/`.

Core principles:

- **Edge-first, zero external SaaS**: Static assets (`clients/`, `stocks/`, `cdn/`) and 38+ edge API endpoints (`functions/`) run entirely on Cloudflare with fail-closed authentication and constant-time HMAC verification.
- **Cryptographic provenance**: Every commit on `main` must carry a verified cryptographic signature (`deploy.yml` `verify-signatures` gate), and every GitHub Action is pinned by full commit SHA.
- **Accessibility and quota resilience**: Blocking `axe-core` WCAG 2.2 AA gates protect the homepage and dashboard, and layered edge-cache + curated fallbacks keep AI endpoints answering when Workers AI quotas trip.
- **Dual licensing**: `Apache-2.0 OR MIT`.

---

## 0. Hygiene first

Before starting any feature, fix, or release work:

1. Check open Dependabot PRs and security/code-scanning/secret-scanning alerts, plus open issues (`0` open alerts and `0` open issues at all times):
   - `gh pr list -R sebastienrousseau/cloudcdn.pro --state open`
   - `gh issue list -R sebastienrousseau/cloudcdn.pro --state open`
   - `npm run test:audit && npm --prefix mcp audit --audit-level=high`
2. Verify CI on `main` is green (`npm run ci:status`).
3. Ensure tests, coverage gates, and ESLint pass with zero warnings (`make check`).
4. Enforce complexity ceilings per function (enforced by `eslint.config.js` and `eslint-rules/halstead.js`):
   - McCabe cyclomatic complexity: `<= 10`
   - SonarSource cognitive complexity: `<= 15`
   - Halstead difficulty: `<= 30`
   - Lines of code: `<= 60` per function (`<= 500` per file)
   Existing legacy offenders are tracked in `eslint-suppressions.json`, which may only shrink (`npm run lint:prune`). Never add new suppressions.

---

## 1. Versioning and branch lifecycle

- **Repository version increments**: Repository tags start at `v0.0.1` and increment strictly by `0.0.1` (`v0.0.9` -> `v0.0.10` ... -> `v0.0.999` -> `v0.1.0`). Always compute the next iteration from the latest published `v0.*` git tag (`git tag -l 'v0.*' --sort=-version:refname | head -n 1`), not from an unreleased `package.json` edit.
- **MCP sub-package tags**: `@sebastienrousseau/cloudcdn-mcp` (`mcp/`) uses the `mcp/v*` tag namespace (`release.yml`) with npm Trusted Publishing (OIDC + sigstore provenance).
- **HTTP API versioning**: Public API responses carry date-based `X-API-Version` (`2026-04-01`) with a minimum 12-month support window and 90-day RFC 8594 `Deprecation`/`Sunset` notice (`docs/POLICIES.md`).
- **Release branch**: All iteration work belongs on `feat/v<next-version>`.
- **Single active release PR**: At most ONE open pull request may target `main` at any time, and it MUST be `feat/v<next-version>`.
- **Branch funneling**: Fold Dependabot updates, marketplace refreshes, security fixes, and documentation changes into `feat/v<next-version>` as commits on that branch, then close superseded standalone PRs with a comment linking the release PR.
- **No new dependencies**: Do not add third-party runtime, dev, test, or CI dependencies without explicit maintainer approval by name. Prefer small, tested in-house implementations (`vendor/nanoid`, `vendor/cross-spawn`).

---

## 2. Commits, signing, and attribution

- **Commit format**: `<type>: <subject>` (`<= 50` characters, imperative mood; allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`). Wrap the commit body strictly at `72` characters explaining WHAT and WHY.
- **Cryptographic signing**: SSH commit signing (`commit.gpgsign=true`) is mandatory; unsigned commits fail the `deploy.yml` `verify-signatures` gate.
- **Accountability and attribution**:
  - Agents MUST NOT forge or add `Signed-off-by:` on a human's behalf; the maintainer signs and signs off with their own SSH key and git identity.
  - Agent-assisted commits record `Assisted-by: <agent>:<model> [<analysis tools>]`.
- **Merge authority**: NEVER merge a pull request into `main` unless explicitly instructed by the maintainer for that specific PR.
- **Handover scripts**: Whenever commit signing, pushing, merging, or tagging requires the maintainer's interactive shell, write a self-contained executable script at `/tmp/cloudcdn.pro/<script-name>.sh` and hand over the single command `zsh /tmp/cloudcdn.pro/<script-name>.sh`.

---

## 3. Validation and definition of done

Run the repository's single validation gate before claiming completion:

```bash
make check
```

`make check` runs:

1. `npm run lint` (ESLint + complexity and Halstead ceilings)
2. `bash scripts/readme-check.sh` (canonical README template, badge row, `.github/demo.gif`, relative file links)
3. `npm run dist:responsive:check` (verifies all 4 responsive WebP variants exist for every `stocks/images/` asset)
4. `npm run test:audit && npm --prefix mcp audit --audit-level=high` (advisory audits on both lockfiles)
5. `npm run test:coverage` (root Vitest suite with 99% statements, 95% branches, 99% functions, 100% lines thresholds)
6. `npm --prefix mcp run test:coverage` (MCP server Vitest suite with 100% coverage thresholds)

Report the exact commands run, test counts, coverage figures, and any gate that could not be exercised locally (for example live Cloudflare bindings or Playwright browser runs).

---

## 4. Pull request and release standards

- **PR descriptions**: Follow `/Users/seb/Code/PR-TEMPLATE.md` and `.github/pull_request_template.md` verbatim:
  - Start directly with the two-line BLUF (`This PR ...`, blank line, outcome line; omit greetings on `sebastienrousseau` repositories).
  - Exact section order: `## Highlights ⭐️`, `## What's Changed`, `## Validation`, `## Checksums` (fenced `text` block), `**Full Changelog**`.
  - Zero em dashes anywhere in PR descriptions or release notes; use commas, colons, parentheses, or spaced hyphens.
- **GitHub releases**:
  - Git tag: `v<VERSION>` with signed annotated tag message `cloudcdn.pro v<VERSION>`.
  - GitHub release title: `cloudcdn.pro <VERSION>` (without leading `v`).
  - Blocking preflight: `npm run release:preflight -- <tag> <commit> <notes> <artifacts...>`.
- **Website author link**: Every public HTML footer naming Sebastien Rousseau links the name with `rel="author"` (`© <YEAR> <a href="https://sebastienrousseau.com/" rel="author">Sebastien Rousseau</a>`). Edit `cdn/en/index.html` and run `npm run build:locales` rather than editing localized copies directly.

---

## 5. What to leave alone

- **CRITICAL — `/dist/` is NOT build output**: `cdn/en/dist/`, `functions/dist/`, and `scripts/dist/` are tracked source directories for the CloudCDN Software Marketplace (`https://cloudcdn.pro/dist/`). NEVER delete `**/dist` when cleaning build artifacts.
- **Generated files**: Do not hand-edit `manifest.json`, `cloudcdn-paths.d.ts`, `cdn/en/dist/_dist.json`, non-English `cdn/<locale>/index.html` files, `cdn/en/dashboard/tailwind.css`, or `cdn/shared/vendor/skeletonic.css`. Run their generators (`npm run build:all`, `node scripts/dist/generate-dist-catalogue.mjs`).
- **License texts and zone records**: Leave `LICENSE`, `LICENSE-APACHE`, `LICENSE-MIT`, and `docs/cloudflare-zone.md` untouched unless the task is explicitly about licensing or zone posture.
