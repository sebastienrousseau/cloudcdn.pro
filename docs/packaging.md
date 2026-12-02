<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->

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

Generate shell completions during packaging without starting the stdio server:

```bash
node mcp/index.js --completions bash > cloudcdn-mcp.bash
node mcp/index.js --completions zsh  > _cloudcdn-mcp
node mcp/index.js --completions fish > cloudcdn-mcp.fish
```

## Container image

The root [`Dockerfile`](https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/Dockerfile) packages `@sebastienrousseau/cloudcdn-mcp` on a digest-pinned `node:24-alpine` base image running as the unprivileged `node` user:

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
- **Signed Git tags**: Every `v*` and `mcp/v*` release tag carries an SSH cryptographic signature verified against maintainer keys.
- **Downstream package tracking**: Distribution status across package repositories is tracked via [Repology (`cloudcdn-mcp`)](https://repology.org/project/cloudcdn-mcp/versions).
