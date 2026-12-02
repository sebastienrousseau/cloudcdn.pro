<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Development Guide

Single entry point for contributors and maintainers working on `cloudcdn.pro` and `@sebastienrousseau/cloudcdn-mcp`. Read [`AGENTS.md`](AGENTS.md) alongside this guide for branch, commit, and release invariants.

---

## Toolchain requirements

| Tool | Floor | Purpose |
| :--- | :--- | :--- |
| **Node.js** | `>= 20.0.0` | Root test suite, build generators, Wrangler, and MCP server (`mcp/` supports `>= 18`, tested on `20+`) |
| **npm** | `>= 10` | Deterministic `package-lock.json` installs (`npm ci`) and advisory audits |
| **Git + SSH signing** | Git `>= 2.34` | Cryptographic commit and tag signing (`commit.gpgsign=true`, `gpg.format=ssh`) |
| **Playwright** *(optional)* | Chromium | Local visual regression (`npm run test:visual`) and `axe-core` WCAG 2.2 AA audits |
| **Wrangler** *(devDependency)* | `4.x` | Local Cloudflare Pages + Workers emulation (`npx wrangler pages dev . --port 8788`) |
| **VHS** *(optional)* | `vhs` | Regenerating `.github/demo.gif` from `.github/demo.tape` (`make demo`) |
| **k6** *(optional)* | `k6` | Running local edge load profiles (`scripts/tests/load.k6.js`) |

---

## Local setup

```bash
git clone https://github.com/sebastienrousseau/cloudcdn.pro.git
cd cloudcdn.pro
make install
```

`make install` runs `npm ci` in both the repository root and `mcp/`.

To start a local Cloudflare Pages + Workers runtime on `http://localhost:8788`:

```bash
npx wrangler pages dev . --port 8788
```

---

## Reproducing every CI gate locally

The `Makefile` exposes every check enforced by `.github/workflows/test.yml` and `.github/workflows/docs-lint.yml`:

| Target | Command | Gate |
| :--- | :--- | :--- |
| `make check` | `npm run check` | Full offline/local gate: ESLint + complexity ceilings, README template check, responsive stock check, root + MCP `npm audit`, root + MCP Vitest coverage gates |
| `make test` | `npm test && npm --prefix mcp test` | Fast unit and integration run across root and `mcp/` |
| `make coverage` | `npm run test:coverage && npm --prefix mcp run test:coverage` | V8 coverage enforcement (root: 99% statements, 95% branches, 99% functions, 100% lines; MCP: 100%) |
| `make lint` | `npm run lint` | ESLint with McCabe (`<= 10`), SonarJS cognitive (`<= 15`), Halstead difficulty (`<= 30`), function length (`<= 60`), and file length (`<= 500`) ceilings |
| `make docs-lint` | `bash scripts/readme-check.sh && npx --yes markdownlint-cli2` | Canonical README structure check plus repository-wide Markdown linting |
| `make audit` | `npm run test:audit && npm --prefix mcp audit --audit-level=high` | High/critical vulnerability gate on both lockfiles |
| `make build` | `npm run build:all` | Rebuilds social cards, `manifest.json` + `cloudcdn-paths.d.ts`, 28 localized homepages, Tailwind dashboard CSS, and Skeletonic vendor CSS |
| `make visual` | `npm run test:visual` | Playwright visual regression snapshots |
| `make demo` | `vhs .github/demo.tape` | Re-renders `.github/demo.gif` from committed local CLI/test output |

---

## Repository and test layout

```text
cloudcdn.pro/
├── cdn/                  Public HTML, localized homepages (28 locales), dashboard, OpenAPI explorer, /dist/ UI
├── clients/              Versioned tenant asset zones (clients/<tenant>/v1/...)
├── docs/                 Architecture, policies, comparison, benchmarks, operational guides, release notes
├── eslint-rules/         In-house ESLint rules (Halstead difficulty ceiling)
├── functions/            Cloudflare Pages Functions middleware and 38+ edge API endpoints
├── mcp/                  @sebastienrousseau/cloudcdn-mcp package and its 100%-covered Vitest suite
├── migrations/           Cloudflare D1 schema migrations
├── scripts/              Asset manifest, i18n, OpenAPI client generators, release preflight, and 96+ test suites
├── stocks/               Shared stock media with pre-generated 320/640/1200/1920 WebP responsive variants
├── vendor/               Minimal audited in-house replacements (nanoid, cross-spawn)
└── workers/              Standalone Worker entry points (for example queue consumers)
```

> **Important**: `cdn/en/dist/`, `functions/dist/`, and `scripts/dist/` implement the live `/dist/` software marketplace. They are source code, not build artifacts; `make clean` removes only `coverage/`, `mcp/coverage/`, `playwright-report/`, and `test-results/`.

---

## Complexity baseline

Existing functions that predate the complexity ceilings are recorded in `eslint-suppressions.json`. Whenever you simplify a suppressed function, prune stale entries with:

```bash
npm run lint:prune
```

Never add new entries to `eslint-suppressions.json`.

---

## Release model

1. All changes for the next iteration land on `feat/v<next-version>` (`0.0.1` above the latest `v0.*` tag) and go through a single pull request targeting `main`.
2. After `feat/v<next-version>` merges and `Deploy to Cloudflare Pages` (`deploy.yml`) succeeds on `main`, tag the merge commit with a signed annotated tag (`cloudcdn.pro v<VERSION>`).
3. Run the blocking preflight before publishing:

   ```bash
   npm run release:preflight -- v<VERSION> <COMMIT_SHA> <NOTES_FILE> <ARTIFACTS...>
   ```

4. Publish the GitHub release titled `cloudcdn.pro <VERSION>` (without leading `v`) and verify zero open alerts and issues.
