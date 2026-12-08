<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Contributing to CloudCDN

Thanks for your interest in improving CloudCDN. This guide covers the workflow contributors need to know to land a change.

## Before you start

- Open or comment on an issue describing the change. For larger work, agreement on the approach up front saves wasted code.
- Search the repo for similar prior work; many areas have established conventions.
- Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the system layout, [`DEVELOPMENT.md`](DEVELOPMENT.md) for local tooling, [`GOVERNANCE.md`](GOVERNANCE.md) and [`ROADMAP.md`](ROADMAP.md) for scope and decision-making, [`AGENTS.md`](AGENTS.md) for repository invariants, and [`SECURITY.md`](SECURITY.md) for the disclosure path if your change touches sensitive surfaces.

## Local setup

```bash
git clone git@github.com:sebastienrousseau/cloudcdn.pro.git
cd cloudcdn.pro
npm ci
```

Useful commands:

```bash
npm test                # run the full unit/integration suite
npm run test:coverage   # with v8 coverage; 100% gate on selected files
npm run test:visual     # Playwright visual regression
npm run build:manifest  # regenerate manifest.json + path typedefs
npm run build:css       # rebuild dashboard Tailwind output
```

A local Cloudflare runtime is available via `npm run build:public && wrangler pages dev public` if you have `wrangler` installed.

## Branching and commits

- All iteration work lands on the single release branch `feat/v<next-version>` (`0.0.1` above the latest `v0.*` git tag). Fold auxiliary fixes and dependency updates into that branch rather than opening multiple concurrent PRs against `main`.
- Keep each commit a single logical unit. Mechanical refactors live in their own commit so `git blame` stays useful.
- Commit messages follow `<type>: <subject>` (`<= 50` characters, imperative mood) with a body wrapped at `72` characters explaining WHAT and WHY.
- **All commits must be cryptographically signed** (GPG or SSH). The deploy workflow rejects unsigned commits; see [`SECURITY.md`](SECURITY.md) for setup.
- Every commit must carry a Developer Certificate of Origin (`Signed-off-by:`) trailer (see below).
- Commits assisted by an AI agent include an `Assisted-by: <agent>:<model> [<analysis tools>]` trailer.

### Developer Certificate of Origin (DCO)

Every contribution is accepted under the [Developer Certificate of Origin v1.1](https://developercertificate.org/) alongside the repository's dual [`Apache-2.0`](LICENSE-APACHE) OR [`MIT`](LICENSE-MIT) license. Certify each commit with `git commit -s` (`format.signoff = true`) so it carries:

```text
Signed-off-by: Your Name <you@example.com>
```

By adding `Signed-off-by:`, you attest that you wrote the contribution or otherwise have the legal right to submit it under the project's open-source licenses. AI agents must never forge `Signed-off-by:` on a human's behalf (`AGENTS.md`).

## Tests

- New behaviour ships with new tests in the same PR. No "tests in the next PR".
- Unit tests live alongside their target under `scripts/tests/<area>.test.js`.
- Run `make check` before opening or updating a pull request.
- The files listed under `coverage.include` in `vitest.config.js` enforce 99% statements, 95% branches, 99% functions, and 100% lines (`mcp/` enforces 100% across all metrics).
- For SSE or streaming responses, add a golden-file or shape assertion so schema drift cannot pass silently.

## Pull requests

Pull request descriptions follow [`.github/pull_request_template.md`](.github/pull_request_template.md):

1. Open with a two-line BLUF (`This PR ...`, blank line, outcome sentence).
2. Keep the required section order: `## Highlights ⭐️`, `## What's Changed`, `## Validation`, `## Checksums` (fenced `text` block), and `**Full Changelog**`.
3. Never use em dashes in PR bodies or release notes.

Keep PRs focused and reviewable.

## What we look for in review

- Correctness, including edge cases at the HTTP boundary (path traversal, malformed JSON, missing headers, oversized inputs).
- Performance on hot paths — the codebase uses isolate-scoped caches and zero-allocation patterns; new code should not regress those.
- Observability — every new endpoint emits structured logs and propagates the trace ID.
- Backwards compatibility on the public API — see the API versioning policy in [`README.md`](README.md).
- No new dependencies without a written rationale.

## What not to send

- Bulk mechanical reformatting unless agreed up front.
- Changes that mix unrelated fixes.
- Changes that introduce a feature flag or backwards-compatibility shim where a clean replacement would do.
- Generated artefacts (`manifest.json`, `cloudcdn-paths.d.ts`, `coverage/`) — these regenerate from source and should never be hand-edited.

## Adding a package to the `/dist/` marketplace

The Setapp-style discovery surface at <https://cloudcdn.pro/dist/> combines
curated package metadata with the owner's published GitHub releases:

- **Source of truth**:
  [`scripts/dist/packages-catalogue.json`](scripts/dist/packages-catalogue.json)
  contains curated packages and entries synchronised from GitHub metadata.
- **GitHub synchroniser**:
  [`scripts/dist/sync-github-releases.mjs`](scripts/dist/sync-github-releases.mjs)
  adds every owned, public, non-fork repository with a latest release while
  preserving curated metadata.
- **Generated artefact**:
  [`cdn/en/dist/_dist.json`](cdn/en/dist/_dist.json) contains the resolved
  versions read by the marketplace page.
- **Generator**:
  [`scripts/dist/generate-dist-catalogue.mjs`](scripts/dist/generate-dist-catalogue.mjs)
  fetches the latest version from every declared registry in parallel.
- **Refresh**: the Monday 06:00 UTC workflow in
  [`.github/workflows/cron-refresh-dist.yml`](.github/workflows/cron-refresh-dist.yml)
  synchronises GitHub releases, refreshes registry versions, and opens a PR
  for drift. It also supports manual runs from GitHub Actions.

### Adding a new package — 5-minute flow

1. **Synchronise GitHub Releases** when the repository has a published release:

   ```bash
   GITHUB_TOKEN="$(gh auth token)" npm run dist:sync-github
   ```

   Then refine the generated category, tagline, logo, registry, or install
   commands when the defaults do not capture the product accurately. For a
   registry-only package, append an entry to `packages[]`. The minimal shape:

   ```jsonc
   {
     "name": "Display Name",            // What the card shows
     "slug": "kebab-case",              // Stable internal id; must be unique
     "category": "cli",                 // One of categories[].id
     "tagline": "<=160 chars, one line",
     "repo": "sebastienrousseau/foo",   // GitHub repo (for the "Source ↗" link)
     "logo": "/foo/v1/logos/foo.svg",   // Optional; falls back to initials
     "registries": [
       { "type": "npm",             "name": "foo" },
       { "type": "crates.io",       "name": "foo" },
       { "type": "pypi",            "name": "foo" },
       { "type": "github-releases", "repo": "owner/foo" }
     ],
     "install": {
       // OS-aware install picker order:
       //   macos:   ['macos','npx','pipx','cargo install','cargo','pip','npm','pnpm','github']
       //   linux:   ['linux','npx','pipx','cargo install','cargo','pip','npm','pnpm','github']
       //   windows: ['windows','npx','cargo install','cargo','pip','pipx','npm','pnpm','github']
       "npm":  "npm install foo",
       "pnpm": "pnpm add foo"
     }
   }
   ```

2. **Add a logo** at `clients/<slug>/v1/logos/<slug>.svg` if you have one, otherwise omit `logo` and the card will render initials.

3. **Run the generator** to update the on-disk output:

   ```bash
   node scripts/dist/generate-dist-catalogue.mjs
   ```

   The script prints a warning for any package that has no live version on any declared registry.

4. **Run the tests**:

   ```bash
   npx vitest run scripts/tests/dist-catalogue.test.js
   ```

   The structural-invariant tests enforce: unique slugs, valid category refs, every package has at least one registry of a known type, every package has at least one install command, taglines ≤ 160 chars.

5. **Commit** `packages-catalogue.json` + `_dist.json` + the logo together. Don't hand-edit `_dist.json` — re-run the generator.

### Editing categories

To add a category, append to `categories[]` in `packages-catalogue.json`. The marketplace page renders sections in the order they appear there.

### Featuring a package on the hero

Set `"featured": "<slug>"` at the top of `packages-catalogue.json`. Whatever you pick is rendered as the big hero card above the category grids.

## Starter tasks for new contributors

Self-contained entry points suitable for first-time contributors are tagged with the [`good first issue`](https://github.com/sebastienrousseau/cloudcdn.pro/labels/good%20first%20issue) and [`help wanted`](https://github.com/sebastienrousseau/cloudcdn.pro/labels/help%20wanted) labels on the issue tracker, and fall into four well-scoped areas:

- **Parser fuzz seeds (`fuzz/`)**: Adding edge-case SVG, cookie, or HMAC corpus entries in `fuzz/replay.mjs` with deterministic assertions.
- **Locale copy refinements (`scripts/i18n/`)**: Improving phrasing in one of the 28 localized homepage dictionaries and regenerating via `npm run build:locales`.
- **Complexity baseline pruning (`eslint-suppressions.json`)**: Refactoring one legacy helper below the McCabe (`<= 10`) or function-length (`<= 60` lines) ceiling and running `npm run lint:prune`.
- **Marketplace entries (`scripts/dist/packages-catalogue.json`)**: Adding or refreshing package metadata following the 5-minute flow above.

## Code of conduct

Participation in this project is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). By contributing you agree to abide by it.

## License

Contributions are accepted under the project's dual MIT / Apache-2.0 license. By submitting a change you certify that you have the right to license it under those terms.
