<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Migration Guide

Upgrade instructions for operators, API consumers, and MCP agent configurations across major and package-namespace transitions in `cloudcdn.pro`.

## 1. Migrating from `@cloudcdn/mcp-server` (`0.1.0`) to `@sebastienrousseau/cloudcdn-mcp` (`0.1.1+`)

In October 2026 (`v0.0.6`), the Model Context Protocol server moved under the `@sebastienrousseau` npm scope with OIDC Trusted Publishing, Sigstore SLSA provenance, dual `Apache-2.0 OR MIT` license texts packed inside the tarball, and (`0.1.2+`) `--help`, `--version`, `--manpage`, and `--completions <bash|zsh|fish>` CLI flags.

### Host configuration diff (`.mcp.json` / `claude_desktop_config.json`)

Replace `@cloudcdn/mcp-server` with `@sebastienrousseau/cloudcdn-mcp`:

```json
{
  "mcpServers": {
    "cloudcdn": {
      "command": "npx",
      "args": ["-y", "@sebastienrousseau/cloudcdn-mcp"],
      "env": {
        "CLOUDCDN_BASE_URL": "https://cloudcdn.pro",
        "CLOUDCDN_ACCESS_KEY": "sk_live_...",
        "CLOUDCDN_ACCOUNT_KEY": "ak_live_..."
      }
    }
  }
}
```

### Programmatic ESM imports

Update package specifiers in custom MCP hosts or integration tests:

```js
// Before (0.1.0)
// import { createServer } from '@cloudcdn/mcp-server/server';

// After (0.1.1+)
import { createServer } from '@sebastienrousseau/cloudcdn-mcp/server';
```

All 50 tool names, input schemas (`zod` v4 compatible), and 6 resource URIs remain backwards-compatible, enforced on every commit by `scripts/semver-check.mjs`.

---

## 2. Migrating Legacy KV API Tokens to Scoped D1 Tokens

Deployments created prior to D1 token storage stored API token metadata in Workers KV (`TOKENS_KV`). Current deployments store SHA-256 token digests and fine-grained scopes (`storage:write`, `pipeline:write`, `purge:write`, `zones:read`, ...) in Cloudflare D1 (`DB`).

Run the idempotent migration script with your Cloudflare credentials configured:

```bash
node scripts/migrate-legacy-tokens-to-d1.mjs --dry-run
node scripts/migrate-legacy-tokens-to-d1.mjs
```

Existing bearer tokens continue working unchanged once their SHA-256 digests and scope rows are imported into D1.

---

## 3. HTTP API Versioning (`X-API-Version`)

Every `/api/*` response includes `X-API-Version: 2026-04-01` and an `apiVersion` envelope field ([`docs/POLICIES.md`](docs/POLICIES.md)):

- **Support window**: Each published `X-API-Version` remains supported for at least **12 months**.
- **Advance notice**: Routes or fields scheduled for retirement emit RFC 8594 `Deprecation` and `Sunset` headers at least **90 days** before removal.
- **Automated enforcement**: `npm run check:semver` (`scripts/semver-check.mjs`) compares `cdn/en/api-reference/openapi.json` against the previous release tag in CI and blocks unversioned route or method removals.
