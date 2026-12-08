// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { parseResult } from '../helpers.js';
import { mkdtempSync, readFileSync, statSync, rmSync, writeFileSync } from 'node:fs';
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
  process.env.CLOUDCDN_MCP_SECRETS_DIR = join(secretsDir, 'secrets');
});

afterEach(() => {
  rmSync(secretsDir, { recursive: true, force: true });
  delete process.env.CLOUDCDN_MCP_SECRETS_DIR;
});

async function getTools() {
  process.env.CLOUDCDN_BASE_URL = 'https://test.cdn';
  process.env.CLOUDCDN_ACCOUNT_KEY = 'ak_test';
  const { registerTokenTools } = await import('../../lib/tools/tokens.js');
  const tools = {};
  const server = {
    tool: (name, ...args) => { tools[name] = args.at(-1); },
  };
  registerTokenTools(server);
  return tools;
}

describe('token tools', () => {
  it('token_list calls GET /api/tokens with AccountKey', async () => {
    mockFetch({ tokens: [{ id: 't_1', prefix: 'tk_abcd', scopes: ['assets:read'] }] });
    const tools = await getTools();
    const result = await tools.token_list({});
    const parsed = parseResult(result);
    expect(parsed.tokens[0].prefix).toBe('tk_abcd');

    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toContain('/api/tokens');
    expect(opts.headers.AccountKey).toBe('ak_test');
  });

  const created = {
    HttpCode: 201,
    Message: 'Token created.',
    Token: { id: 't_new', name: 'CI', secret: 'cdnsk_0123456789abcdef', scopes: ['assets:read'], expiresAt: 'x' },
  };

  it('token_create POSTs name + scopes + expiresInDays', async () => {
    mockFetch(created, 201);
    const tools = await getTools();
    await tools.token_create({
      name: 'CI deploy bot',
      scopes: ['storage:read', 'storage:write', 'ai:read'],
      expiresInDays: 30,
    });
    const body = JSON.parse(globalThis.fetch.mock.calls[0][1].body);
    expect(body).toEqual({ name: 'CI deploy bot', scopes: ['storage:read', 'storage:write', 'ai:read'], expiresInDays: 30 });
  });

  it('token_create keeps the secret out of the result and saves it to a 0600 file', async () => {
    mockFetch(created, 201);
    const tools = await getTools();
    const result = await tools.token_create({ name: 'CI', scopes: ['assets:read'] });
    const text = result.content[0].text;
    expect(result.isError).toBeUndefined();
    expect(text).not.toContain('cdnsk_0123456789abcdef');
    const parsed = parseResult(result);
    expect(parsed.Token.secret).toBe('[REDACTED]');
    const file = join(secretsDir, 'secrets', 'token-t_new.txt');
    expect(parsed.Token.secretFile).toBe(file);
    expect(text).toContain(file);
    expect(readFileSync(file, 'utf8')).toBe('cdnsk_0123456789abcdef\n');
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(statSync(join(secretsDir, 'secrets')).mode & 0o777).toBe(0o700);
  });

  it('token_create reports a failed save as an error and still hides the secret', async () => {
    writeFileSync(join(secretsDir, 'secrets'), 'not a directory');
    mockFetch(created, 201);
    const tools = await getTools();
    const result = await tools.token_create({ name: 'CI', scopes: ['assets:read'] });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).not.toContain('cdnsk_0123456789abcdef');
    expect(result.content[0].text).toMatch(/token_revoke/);
    expect(result.content[0].text).toContain('t_new');
  });

  it('token_create passes an API failure through as an error', async () => {
    mockFetch({ HttpCode: 400, Message: 'Invalid scopes' }, 400);
    const tools = await getTools();
    const result = await tools.token_create({ name: 'CI', scopes: ['assets:read'] });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Invalid scopes');
  });

  it('token_revoke DELETEs /api/tokens with id as a URL-encoded query param', async () => {
    mockFetch({ revoked: true });
    const tools = await getTools();
    await tools.token_revoke({ id: 't/with spaces & symbols' });
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(opts.method).toBe('DELETE');
    const u = new URL(url);
    expect(u.pathname).toBe('/api/tokens');
    // URL-encoded by the api-client rather than naively interpolated.
    expect(u.searchParams.get('id')).toBe('t/with spaces & symbols');
  });
});
