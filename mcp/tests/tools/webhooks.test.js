// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { parseResult } from '../helpers.js';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.CLOUDCDN_MCP_ALLOW_WRITES = '1';

const originalFetch = globalThis.fetch;

function mockFetch(data = {}, status = 200) {
  globalThis.fetch = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(data), {
      status,
      headers: { 'content-type': 'application/json' },
    })
  );
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.resetModules();
});

let secretsDir;

beforeEach(() => {
  secretsDir = mkdtempSync(join(tmpdir(), 'cloudcdn-mcp-test-'));
  process.env.CLOUDCDN_MCP_SECRETS_DIR = secretsDir;
});

afterEach(() => {
  rmSync(secretsDir, { recursive: true, force: true });
  delete process.env.CLOUDCDN_MCP_SECRETS_DIR;
});

async function getTools() {
  process.env.CLOUDCDN_BASE_URL = 'https://test.cdn';
  process.env.CLOUDCDN_ACCOUNT_KEY = 'ak_test';
  const { registerWebhookTools } = await import('../../lib/tools/webhooks.js');
  const tools = {};
  const server = {
    tool: (name, ...args) => { tools[name] = args.at(-1); },
  };
  registerWebhookTools(server);
  return tools;
}

describe('webhook tools', () => {
  it('webhook_list calls GET /api/webhooks with AccountKey', async () => {
    mockFetch({ webhooks: [{ id: 'wh_1', url: 'https://example.com/hook' }] });
    const tools = await getTools();
    const result = await tools.webhook_list({});
    const parsed = parseResult(result);
    expect(parsed.webhooks[0].id).toBe('wh_1');

    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toContain('/api/webhooks');
    expect(opts.headers.AccountKey).toBe('ak_test');
  });

  const registered = { HttpCode: 201, Message: 'Webhook registered.', Webhook: { id: 'wh_new', url: 'https://example.com/hook', hasSecret: true } };

  it('webhook_create generates a 64-hex secret locally, saves it and never returns it', async () => {
    mockFetch(registered, 201);
    const tools = await getTools();
    const result = await tools.webhook_create({
      url: 'https://example.com/hook',
      events: ['asset.created', 'zone.deleted'],
    });
    const [, opts] = globalThis.fetch.mock.calls[0];
    expect(opts.method).toBe('POST');
    const body = JSON.parse(opts.body);
    expect(body.url).toBe('https://example.com/hook');
    expect(body.events).toEqual(['asset.created', 'zone.deleted']);
    expect(body.secret).toMatch(/^[0-9a-f]{64}$/);

    expect(result.content[0].text).not.toContain(body.secret);
    const file = join(secretsDir, 'webhook-wh_new.txt');
    expect(parseResult(result).Webhook.secretFile).toBe(file);
    expect(readFileSync(file, 'utf8')).toBe(`${body.secret}\n`);
  });

  it('webhook_create sends a caller-supplied secret and does not save it', async () => {
    mockFetch(registered, 201);
    const tools = await getTools();
    const secret = 's'.repeat(32);
    const result = await tools.webhook_create({ url: 'https://example.com/hook', events: ['asset.created'], secret });
    expect(JSON.parse(globalThis.fetch.mock.calls[0][1].body).secret).toBe(secret);
    expect(result.content[0].text).not.toContain(secret);
    expect(parseResult(result).Webhook.secretFile).toBeUndefined();
  });

  it('webhook_create reports a failed save as an error naming webhook_delete', async () => {
    rmSync(secretsDir, { recursive: true, force: true });
    writeFileSync(secretsDir, 'not a directory');
    mockFetch(registered, 201);
    const tools = await getTools();
    const result = await tools.webhook_create({ url: 'https://example.com/hook', events: ['asset.created'] });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/webhook_delete/);
    expect(result.content[0].text).toContain('wh_new');
  });

  it('webhook_create passes an API failure through as an error', async () => {
    mockFetch({ HttpCode: 400, Message: 'Invalid events' }, 400);
    const tools = await getTools();
    const result = await tools.webhook_create({ url: 'https://example.com/hook', events: ['asset.created'] });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Invalid events');
  });

  it('webhook_delete DELETEs /api/webhooks with id as a URL-encoded query param', async () => {
    mockFetch({ deleted: true });
    const tools = await getTools();
    await tools.webhook_delete({ id: 'wh/with spaces & symbols' });
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(opts.method).toBe('DELETE');
    const u = new URL(url);
    expect(u.pathname).toBe('/api/webhooks');
    // Confirms the api-client URL-encoded the id rather than interpolating raw.
    expect(u.searchParams.get('id')).toBe('wh/with spaces & symbols');
  });
});
