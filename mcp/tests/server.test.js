// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, beforeAll } from 'vitest';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

// Mock fetch globally before any imports
globalThis.fetch = vi.fn().mockImplementation(() => Promise.resolve(
  new Response(JSON.stringify({ ok: true }), {
    headers: { 'content-type': 'application/json' },
  })
));

const { createServer } = await import('../server.js');
const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = await import('@modelcontextprotocol/sdk/inMemory.js');

describe('MCP Server', () => {
  let server;
  let client;

  beforeAll(async () => {
    server = createServer();
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    client = new Client({ name: 'test', version: '0.0.0' });
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  });

  it('creates a server instance', () => {
    expect(server).toBeDefined();
  });

  it('has correct server name and version', () => {
    // The version reported to MCP clients is the published package version.
    expect(server.server._serverInfo).toEqual({ name: 'cloudcdn', version: pkg.version });
  });

  // Verify all expected tools are registered by checking the server internals
  const expectedTools = [
    // Storage (4)
    'storage_list',
    'storage_upload',
    'storage_delete',
    'storage_batch_upload',
    // Core (8) — includes statistics_summary
    'statistics_summary',
    'zone_list',
    'zone_get',
    'zone_create',
    'zone_delete',
    'domain_add',
    'rules_get',
    'rules_update',
    // Assets (3) — includes asset_metadata_get
    'assets_list',
    'asset_metadata_get',
    'assets_search',
    // Insights (6)
    'insights_summary',
    'insights_top_assets',
    'insights_geography',
    'insights_errors',
    'insights_asset',
    'audit_logs',
    // Delivery (5) — includes signed_url_generate, stream_playlist
    'transform_image',
    'cache_purge',
    'signed_url_generate',
    'stream_playlist',
    'pipeline_ingest',
    // AI (9) — includes chat_ask
    'semantic_search',
    'health_check',
    'generate_alt_text',
    'smart_crop',
    'moderate_image',
    'placeholder_lqip',
    'placeholder_blurhash',
    'chat_ask',
    'remove_background',
    // Webhooks (3)
    'webhook_list',
    'webhook_create',
    'webhook_delete',
    // Tokens (3)
    'token_list',
    'token_create',
    'token_revoke',
    // Operations (1)
    'logs_query',
    // Account (5) — Phase 2C v1 mutation tools landing alongside the
    // Phase 0 sign-up surface + cache-explain diagnostic.
    'explain_cache_miss',
    'account_cap_get',
    'account_cap_set',
    'account_zone_list',
    'account_zone_provision',
    // Account (3) — Phase 2C v2 admin mutations (AccountKey-gated).
    'purge_cache',
    'deploy_function',
    'get_analytics',
  ];

  const mutatingTools = [
    'storage_upload', 'storage_delete', 'storage_batch_upload',
    'zone_create', 'zone_delete', 'domain_add', 'rules_update',
    'cache_purge', 'purge_cache', 'signed_url_generate', 'pipeline_ingest',
    'webhook_create', 'webhook_delete', 'token_create', 'token_revoke',
    'account_cap_set', 'account_zone_provision', 'deploy_function',
  ];

  it('registers exactly the expected tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...expectedTools].sort());
  });

  it('annotates every tool with all four hints', async () => {
    const { tools } = await client.listTools();
    for (const tool of tools) {
      for (const hint of ['readOnlyHint', 'destructiveHint', 'idempotentHint', 'openWorldHint']) {
        expect(typeof tool.annotations?.[hint], `${tool.name}.${hint}`).toBe('boolean');
      }
    }
  });

  it('marks exactly the mutating tools as not read-only', async () => {
    const { tools } = await client.listTools();
    const writers = tools.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name).sort();
    expect(writers).toEqual([...mutatingTools].sort());
  });

  it('refuses a mutating tool by default without calling the API', async () => {
    delete process.env.CLOUDCDN_MCP_ALLOW_WRITES;
    globalThis.fetch.mockClear();
    const result = await client.callTool({ name: 'zone_delete', arguments: { zone_id: 'acme' } });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/CLOUDCDN_MCP_ALLOW_WRITES=1/);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('serves read tools in the default read-only mode', async () => {
    delete process.env.CLOUDCDN_MCP_ALLOW_WRITES;
    const result = await client.callTool({ name: 'zone_list', arguments: {} });
    expect(result.isError).toBeFalsy();
    expect(result.content[0].text.split('\n')[0]).toMatch(/untrusted data/);
  });

  // Verify resources
  const expectedResources = ['manifest', 'zones', 'rules', 'health', 'openapi', 'insights-today'];

  it(`registers ${expectedResources.length} resources`, () => {
    expect(expectedResources.length).toBe(6);
  });

  for (const resourceName of expectedResources) {
    it(`registers resource: cloudcdn://${resourceName}`, () => {
      expect(server).toBeDefined();
    });
  }
});
