<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Artifact and Signature Verification Guide

Every release of `cloudcdn.pro` and `@sebastienrousseau/cloudcdn-mcp` carries cryptographic signatures and provenance metadata that can be verified offline or against public transparency logs.

## 1. Verify Git Commits and Release Tags (`KEYS.asc`)

Commits on `main` and annotated release tags (`v0.0.*` and `mcp/v*`) are signed with OpenSSH keys listed in [`KEYS.asc`](../KEYS.asc):

```bash
git config gpg.ssh.allowedSignersFile KEYS.asc
git verify-commit HEAD
git verify-tag v0.0.13
git verify-tag mcp/v0.1.2
```

## 2. Verify npm Sigstore SLSA v1 Provenance

`@sebastienrousseau/cloudcdn-mcp` is published exclusively via GitHub Actions OIDC Trusted Publishing (`release.yml`) with a Sigstore SLSA v1 provenance attestation:

```bash
npm audit signatures
curl -fsSL https://registry.npmjs.org/-/npm/v1/attestations/@sebastienrousseau%2fcloudcdn-mcp@0.1.2 | jq .
```

## 3. Verify GitHub Release Checksums, Detached Signatures, and SBOM

Download the release assets and `.sig` detached OpenSSH signatures from <https://github.com/sebastienrousseau/cloudcdn.pro/releases/latest>, compare `shasum -a 256` against the `## Checksums` block in the signed release notes, and verify each `.sig` offline against [`KEYS.asc`](../KEYS.asc):

```bash
shasum -a 256 _dist.json cloudcdn-paths.d.ts manifest.json tailwind.css
for f in _dist.json cloudcdn-paths.d.ts manifest.json tailwind.css; do
  ssh-keygen -Y verify -f KEYS.asc -I sebastienrousseau@users.noreply.github.com -n file -s "${f}.sig" < "$f"
done
```

## 4. Verify Deterministic Tarball Reproducibility

Pack `@sebastienrousseau/cloudcdn-mcp` twice under a fixed `SOURCE_DATE_EPOCH` and compare digests (enforced on every push in `.github/workflows/test.yml`):

```bash
mkdir -p /tmp/repro-a /tmp/repro-b
(cd mcp && SOURCE_DATE_EPOCH=1700000000 npm pack --pack-destination /tmp/repro-a)
(cd mcp && SOURCE_DATE_EPOCH=1700000000 npm pack --pack-destination /tmp/repro-b)
shasum -a 256 /tmp/repro-a/*.tgz /tmp/repro-b/*.tgz
```
