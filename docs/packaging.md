<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Packaging and Distribution Guide

Reference notes for downstream distribution maintainers and container operators packaging `@sebastienrousseau/cloudcdn-mcp` or hosting `cloudcdn.pro`.

## License grant

All source code, CLI entry points, shell completions, and documentation in this repository are dual-licensed under `Apache-2.0 OR MIT` ([`LICENSE-APACHE`](https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/LICENSE-APACHE), [`LICENSE-MIT`](https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/LICENSE-MIT)). Downstream distributions may package under either license at their option.

## Minimum toolchain policy

| Artifact | Runtime floor | Build inputs |
| :--- | :--- | :--- |
| `@sebastienrousseau/cloudcdn-mcp` (`mcp/`) | Node.js `>= 18.0.0` | `mcp/package.json`, `mcp/package-lock.json`, `mcp/vendor/` |
| `cloudcdn.pro` edge functions & tooling | Node.js `>= 20.0.0` | `package.json`, `package-lock.json`, `vendor/` |

## Dependency pin model and offline builds

Both `package-lock.json` and `mcp/package-lock.json` are committed and verified in CI with `npm ci --ignore-scripts`. In-house replacements (`vendor/nanoid-3.3.18.tgz`, `vendor/cross-spawn-7.1.2.tgz`, `mcp/vendor/cross-spawn-7.1.2.tgz`) are vendored inside the repository so offline builds require no external tarball fetches beyond the lockfile graph.

Generate the `cloudcdn-mcp(1)` roff man page and shell completions during packaging without starting the stdio server (or stage the complete FHS hierarchy via `make DESTDIR=/tmp/stage install` in [`GNUmakefile`](https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/GNUmakefile)):

```bash
node mcp/index.js --manpage          > cloudcdn-mcp.1
node mcp/index.js --completions bash > cloudcdn-mcp.bash
node mcp/index.js --completions zsh  > _cloudcdn-mcp
node mcp/index.js --completions fish > cloudcdn-mcp.fish
```

## Container image (`musl` Alpine base) and static binary distribution

The root [`Dockerfile`](https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/Dockerfile) packages `@sebastienrousseau/cloudcdn-mcp` on a digest-pinned `node:24-alpine` (`musl` libc) base image running as the unprivileged `node` user, while the `/dist/` marketplace distributes pre-built `musl` static binaries and single-file installers alongside `stratos`:

```bash
docker build --file Dockerfile --tag cloudcdn-mcp:local .
docker run --rm -i \
  -e CLOUDCDN_URL="https://cloudcdn.pro" \
  -e CLOUDCDN_ACCOUNT_KEY="$CLOUDCDN_ACCOUNT_KEY" \
  -e CLOUDCDN_ACCESS_KEY="$CLOUDCDN_ACCESS_KEY" \
  cloudcdn-mcp:local
```

## Provenance and Repology tracking

- **npm Trusted Publishing**: Every `mcp/v*` tag publishes `@sebastienrousseau/cloudcdn-mcp` via GitHub Actions OIDC with a Sigstore provenance attestation (`npm publish --provenance`).
- **Signed Git tags**: Every `v*` and `mcp/v*` release tag carries an SSH cryptographic signature verified offline against [`KEYS.asc`](https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/KEYS.asc) (see [`pkg/VERIFY.md`](https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/pkg/VERIFY.md)).
- **Generated distribution recipes**: Homebrew (`pkg/brew/cloudcdn-mcp.rb`), Arch Linux AUR (`pkg/aur/PKGBUILD`), and Nix (`pkg/nix/package.nix`) manifests are derived from `mcp/package.json` via `scripts/generate-pkg.mjs`.
- **Downstream package tracking**: Distribution status across package repositories is tracked via [Repology (`cloudcdn-mcp`)](https://repology.org/project/cloudcdn-mcp/versions).
