<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

<p align="center">
  <img src="https://cloudcdn.pro/cloudcdn/v1/logos/cloudcdn.svg" alt="CloudCDN logo" width="128" />
</p>

<h1 align="center">@sebastienrousseau/cloudcdn-mcp</h1>

<p align="center">
  Model Context Protocol server for <a href="https://cloudcdn.pro">CloudCDN</a> —
  lets AI agents autonomously manage digital assets (DAM), zones, transforms,
  analytics, and cache across Cloudflare's global edge network.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@sebastienrousseau/cloudcdn-mcp"><img src="https://img.shields.io/npm/v/@sebastienrousseau/cloudcdn-mcp?style=for-the-badge&logo=npm" alt="npm" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-%E2%89%A522-339933?style=for-the-badge&logo=node.js" alt="Node >= 22" /></a>
  <a href="https://modelcontextprotocol.io"><img src="https://img.shields.io/badge/MCP-1.12%2B-6366f1?style=for-the-badge" alt="MCP SDK" /></a>
  <a href="#testing"><img src="https://img.shields.io/badge/coverage-100%25-15803d?style=for-the-badge" alt="Coverage" /></a>
  <a href="#license"><img src="https://img.shields.io/badge/license-Apache--2.0%20OR%20MIT-blue?style=for-the-badge" alt="License" /></a>
</p>

---

## Contents

- [Install](#install) — npm, npx, from source
- [Quick Start](#quick-start) — wire it into Claude Desktop in 30 seconds
- [Programmatic usage](#programmatic-usage) — embed the server in your own host
- [Tools (42)](#tools-42) — every callable, grouped by API plane
- [Read-only by default](#read-only-by-default) — enabling write tools, secrets, untrusted data
- [Resources (6)](#resources-6) — read-only context exposed to the agent
- [Configuration](#configuration) — environment variables
- [Host configs](#host-configs) — Claude Code, Claude Desktop, Cursor, VS Code, Windsurf
- [Examples](#examples) — runnable scripts under `examples/`
- [Local development](#local-development)
- [Testing](#testing)
- [License](#license)

---

## Install

```bash
# Run directly (no install — recommended for MCP hosts)
npx @sebastienrousseau/cloudcdn-mcp

# Or install globally to get a `cloudcdn-mcp` binary on $PATH
npm install -g @sebastienrousseau/cloudcdn-mcp

# Or as a project dependency
npm install @sebastienrousseau/cloudcdn-mcp
# yarn add @sebastienrousseau/cloudcdn-mcp
# pnpm add @sebastienrousseau/cloudcdn-mcp

# CLI flags, generated manpage, and shell completions (bash, zsh, fish)
cloudcdn-mcp --help
cloudcdn-mcp --version
cloudcdn-mcp --manpage > cloudcdn-mcp.1
cloudcdn-mcp --completions zsh > ~/.zfunc/_cloudcdn-mcp
```

**Minimum runtime:** Node.js >= 22 (ESM-only). Container builds are also supported via the repository root [`Dockerfile`](https://github.com/sebastienrousseau/cloudcdn.pro/blob/main/Dockerfile).

---

## Quick Start

```jsonc
// ~/Library/Application Support/Claude/claude_desktop_config.json
{
  "mcpServers": {
    "cloudcdn": {
      "command": "npx",
      "args": ["-y", "@sebastienrousseau/cloudcdn-mcp"],
      "env": {
        "CLOUDCDN_ACCESS_KEY": "sk_live_...",
        "CLOUDCDN_ACCOUNT_KEY": "ak_live_..."
      }
    }
  }
}
```

Restart Claude Desktop. The agent now has tools and read-only resources for driving your CloudCDN tenant. The server identifies itself to the host as `cloudcdn`.

The server starts **read-only**: tools that change state answer with an error
until you add `"CLOUDCDN_MCP_ALLOW_WRITES": "1"` (plus `CLOUDCDN_STORAGE_KEY`
and `CLOUDCDN_PURGE_KEY` if you want storage writes and cache purges) to the
`env` block. See [Read-only by default](#read-only-by-default).

---

## Programmatic usage

Embed the server in your own host — custom transport, hosted MCP gateway, integration tests:

```js
// host.mjs
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from '@sebastienrousseau/cloudcdn-mcp/server';

// 1. Build the server with all tools and resources registered.
const server = createServer();

// 2. Attach a transport. Stdio is the default for desktop MCP hosts;
//    swap in a Streamable HTTP or SSE transport for a hosted gateway.
const transport = new StdioServerTransport();
await server.connect(transport);

// 3. Tool handlers read CLOUDCDN_ACCESS_KEY / CLOUDCDN_STORAGE_KEY /
//    CLOUDCDN_ACCOUNT_KEY / CLOUDCDN_PURGE_KEY and
//    CLOUDCDN_MCP_ALLOW_WRITES from process.env at call time.
```

The thin HTTP client is also exported if you want to talk to the CloudCDN
REST API directly from outside an MCP context:

```js
import { get, post } from '@sebastienrousseau/cloudcdn-mcp/api-client';

// AccessKey-gated read.
const { ok, data } = await get('/api/assets', {
  auth: 'access',
  params: { project: 'akande', format: 'svg', per_page: 20 },
});

if (ok) console.log(`Found ${data.results.length} assets`);
```

---

## Tools (42)

Every tool carries MCP annotations (`readOnlyHint`, `destructiveHint`,
`idempotentHint`, `openWorldHint`). Tools marked **W** change state and are
refused unless `CLOUDCDN_MCP_ALLOW_WRITES=1`.

| Tool | Plane | Auth | Description |
|---|---|---|---|
| `storage_list` | Storage | StorageKey | List files at a directory path |
| `storage_upload` **W** | Storage | StorageKey | Upload a file (committed via Git, deployed in ~60–90 s); disallowed types and active SVG get HTTP 415 |
| `storage_delete` **W** | Storage | StorageKey | Delete a file |
| `storage_batch_upload` **W** | Storage | StorageKey | Upload up to 50 files in one atomic commit; same 415 content policy |
| `statistics_summary` | Core | AccountKey | Request volume, bandwidth, cache ratio, top assets over `days`, optional `zone` |
| `get_analytics` | Core | AccountKey | Deprecated alias of `statistics_summary` (`range` mapped to days) |
| `zone_list` | Core | AccountKey | List all tenant zones |
| `zone_get` | Core | AccountKey | Get zone details with all files |
| `zone_create` **W** | Core | AccountKey | Create a new zone with standard scaffolding |
| `zone_delete` **W** | Core | AccountKey | Delete a zone (destructive) |
| `domain_add` **W** | Core | AccountKey | Add a custom domain to a zone |
| `rules_get` | Core | AccountKey | Read edge rules (`_headers`, `_redirects`) |
| `rules_update` **W** | Core | AccountKey | Update edge rules via Git |
| `assets_list` | Assets | AccessKey | Browse / filter / paginate the asset catalog |
| `asset_metadata_get` | Assets | AccessKey | Full metadata for a single asset (incl. AI-derived fields) |
| `assets_search` | Assets | AccessKey | Search assets by name / path |
| `insights_summary` | Insights | AccessKey | Analytics summary (requests, bandwidth, cache ratio) |
| `insights_top_assets` | Insights | AccessKey | Most-requested assets |
| `insights_geography` | Insights | AccessKey | Request distribution by country |
| `insights_errors` | Insights | AccessKey | Error breakdown (4xx / 5xx) |
| `insights_asset` | Insights | AccessKey | Per-asset daily request + error roll-ups |
| `audit_logs` | Insights | AccountKey | 90-day immutable audit log of every control-plane mutation |
| `transform_image` | Delivery | AccessKey | Check a transform and return its `/api/transform` URL (resize / format / blur / sharpen) |
| `cache_purge` **W** | Delivery | PurgeKey | Purge cache by URL, surrogate tag, or everything (exactly one) |
| `purge_cache` **W** | Delivery | PurgeKey | Deprecated alias of `cache_purge` |
| `stream_playlist` | Delivery | Public | HLS master playlist URL for a stock video (`video` name) |
| `pipeline_ingest` **W** | Delivery | AccountKey | Scaffold a zone from a single SVG |
| `semantic_search` | AI | Public | Natural-language asset search (Vectorize + fuzzy fallback) |
| `health_check` | AI | Public (`deep`: AccountKey) | Service health; `deep: true` probes the bindings |
| `generate_alt_text` | AI | AccessKey | AI-generated accessibility alt text for an image |
| `smart_crop` | AI | AccessKey | Subject-aware crop `gravity` value for transform |
| `moderate_image` | AI | AccessKey | Content safety classifier across 5 categories |
| `placeholder_lqip` | AI | Public | Low-quality image placeholder (data-URI) |
| `placeholder_blurhash` | AI | Public | Content hash + data-URI pair for deduped placeholders |
| `chat_ask` | AI | Public | RAG concierge — degrades to curated FAQ on AI quota |
| `webhook_list` | Webhooks | AccountKey | List registered webhooks |
| `webhook_create` **W** | Webhooks | AccountKey | Subscribe an HTTPS URL to event types; signing secret generated and saved locally |
| `webhook_delete` **W** | Webhooks | AccountKey | Revoke a webhook |
| `token_list` | Auth | AccountKey | List API tokens (redacted) |
| `token_create` **W** | Auth | AccountKey | Mint a scoped API token; the secret is saved to a local file, never returned |
| `token_revoke` **W** | Auth | AccountKey | Revoke an API token by ID |
| `logs_query` | Operations | AccountKey | Page operational logs |

### Removed tools

These tools were removed because they could not work. Agents or prompts that
call them get an unknown-tool error.

| Tool | Why |
|---|---|
| `signed_url_generate` | There is no endpoint that mints signed URLs; `/api/signed` only verifies them. |
| `deploy_function` | There is no edge rule engine; it posted a rule object to `/api/core/rules`, which only accepts `_headers` / `_redirects` files (use `rules_update`). |
| `remove_background` | The endpoint is a stub that always returns HTTP 501. |
| `explain_cache_miss`, `account_cap_get`, `account_cap_set`, `account_zone_list`, `account_zone_provision` | Their endpoints need a browser session cookie, which an MCP server cannot hold. They will come back once CloudCDN offers an OAuth flow for MCP clients; until then use the dashboard. |

---

## Read-only by default

- **Writes are off.** Tools marked **W** above return an MCP error result
  (`isError: true`) explaining how to enable them, and make no request.
  Set `CLOUDCDN_MCP_ALLOW_WRITES=1` to allow them. Search-style tools that
  use POST without changing state (such as `chat_ask`) are not affected.
- **Secrets stay out of the conversation.** `token_create` and
  `webhook_create` save the one-time token secret or generated signing
  secret to a `0600` file under `CLOUDCDN_MCP_SECRETS_DIR` (default
  `$XDG_CONFIG_HOME/cloudcdn-mcp/secrets`, else
  `~/.config/cloudcdn-mcp/secrets`) and return only the path. Read the
  secret from that file yourself. Any `secret` / `password` field in an API
  response is replaced with `[REDACTED]`.
- **Remote data is marked untrusted.** Tool results start with a line telling
  the model that the JSON below is data from the CloudCDN API, not
  instructions.
- **Failures are errors.** HTTP 4xx/5xx responses, timeouts and refusals come
  back with `isError: true` and the server's message.
- **Transport.** 15 s timeout per request; GET, HEAD, PUT and DELETE are
  retried up to twice on network errors, 429 and 5xx (honouring
  `Retry-After` up to 10 s); redirects are never followed; the base URL must
  be `https://` except for `localhost`, `127.0.0.1` and `[::1]`.

---

## Resources (6)

| URI | Description |
|---|---|
| `cloudcdn://manifest` | Full asset manifest (names, paths, projects, sizes) |
| `cloudcdn://zones` | All zones with file counts and storage usage |
| `cloudcdn://rules` | Current `_headers` and `_redirects` edge configuration |
| `cloudcdn://health` | Live deep health snapshot — binding state + per-binding latency (needs `CLOUDCDN_ACCOUNT_KEY`) |
| `cloudcdn://openapi` | Full OpenAPI 3.1 spec — every path, schema, example |
| `cloudcdn://insights/today` | Today's analytics summary (requests, bandwidth, cache hit ratio) |

---

## Configuration

All settings are environment variables read at startup; tool handlers fail
with a structured MCP error if a key required for the call is unset.

| Variable | Required for | Description |
|---|---|---|
| `CLOUDCDN_ACCESS_KEY` | Assets, Insights, Transform, AI vision | Read-only key (`ACCESS_KEY`), sent as `AccessKey` |
| `CLOUDCDN_STORAGE_KEY` | Storage (list, upload, delete) | Storage key (`STORAGE_KEY`), sent as `AccessKey`; the storage API refuses the read-only key |
| `CLOUDCDN_ACCOUNT_KEY` | Core, Pipeline, Webhooks, Tokens, Logs, Audit, deep health | Account-admin key (`ak_live_…`) |
| `CLOUDCDN_PURGE_KEY` | `cache_purge` | Cache-purge key (`pk_live_…`) |
| `CLOUDCDN_ANALYTICS_KEY` | Analytics endpoints | Optional analytics key |
| `CLOUDCDN_MCP_ALLOW_WRITES` | Write tools | Set to `1` to enable tools that change state. Default: read-only. |
| `CLOUDCDN_MCP_SECRETS_DIR` | `token_create`, `webhook_create` | Where one-time secrets are saved (default `~/.config/cloudcdn-mcp/secrets`) |
| `CLOUDCDN_BASE_URL` | All | Defaults to `https://cloudcdn.pro` (`CLOUDCDN_URL` also accepted). Must be `https://` unless it is `localhost`, `127.0.0.1` or `[::1]`; point at `http://localhost:8788` for local Wrangler dev. |

---

## Host configs

<details>
<summary><strong>Claude Code</strong> — <code>~/.claude/settings.json</code></summary>

```json
{
  "mcpServers": {
    "cloudcdn": {
      "command": "npx",
      "args": ["-y", "@sebastienrousseau/cloudcdn-mcp"],
      "env": {
        "CLOUDCDN_ACCESS_KEY": "sk_live_...",
        "CLOUDCDN_ACCOUNT_KEY": "ak_live_..."
      }
    }
  }
}
```

</details>

<details>
<summary><strong>Cursor</strong> — <code>.cursor/mcp.json</code> in your project root</summary>

```json
{
  "mcpServers": {
    "cloudcdn": {
      "command": "npx",
      "args": ["-y", "@sebastienrousseau/cloudcdn-mcp"],
      "env": {
        "CLOUDCDN_ACCESS_KEY": "sk_live_...",
        "CLOUDCDN_ACCOUNT_KEY": "ak_live_..."
      }
    }
  }
}
```

</details>

<details>
<summary><strong>VS Code (GitHub Copilot Chat)</strong> — <code>.vscode/mcp.json</code></summary>

```json
{
  "servers": {
    "cloudcdn": {
      "command": "npx",
      "args": ["-y", "@sebastienrousseau/cloudcdn-mcp"],
      "env": {
        "CLOUDCDN_ACCESS_KEY": "sk_live_...",
        "CLOUDCDN_ACCOUNT_KEY": "ak_live_..."
      }
    }
  }
}
```

</details>

---

## Examples

Runnable scripts live under [`examples/`](./examples/). Set the env vars
first, then `node examples/<name>.mjs`:

| Script | What it does |
|---|---|
| [`quickstart-stdio.mjs`](./examples/quickstart-stdio.mjs) | Boots the server on stdio — the same code path `npx` uses |
| [`programmatic-embed.mjs`](./examples/programmatic-embed.mjs) | Builds a `createServer()` instance with a custom transport |
| [`semantic-search.mjs`](./examples/semantic-search.mjs) | Calls the underlying `/api/search` endpoint via the API client |
| [`cache-purge.mjs`](./examples/cache-purge.mjs) | Purges a URL via `/api/purge` (requires `CLOUDCDN_PURGE_KEY`) |
| [`transform-image.mjs`](./examples/transform-image.mjs) | Builds a width-400 WebP transform URL |

---

## Local development

```bash
git clone https://github.com/sebastienrousseau/cloudcdn.pro.git
cd cloudcdn.pro/mcp
npm ci

# Point the server at a local Wrangler dev instance of the CloudCDN API.
export CLOUDCDN_BASE_URL="http://localhost:8788"
export CLOUDCDN_ACCESS_KEY="sk_test_local"
export CLOUDCDN_ACCOUNT_KEY="ak_test_local"
export CLOUDCDN_MCP_ALLOW_WRITES=1   # only if you want the write tools"

node index.js
```

---

## Testing

```bash
npm test              # vitest run — all unit + regression tests
npm run test:watch    # interactive
npm run test:coverage # v8 coverage report, 100% gate
```

Coverage thresholds are pinned at **100% statements / branches / functions / lines**
in `vitest.config.js`. CI fails on any drop.

---

## License

Dual-licensed under your choice of the [Apache License 2.0](LICENSE-APACHE) or
the [MIT license](LICENSE-MIT).
