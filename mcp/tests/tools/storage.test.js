// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseResult } from '../helpers.js';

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

async function getTools() {
  process.env.CLOUDCDN_BASE_URL = 'https://test.cdn';
  process.env.CLOUDCDN_ACCESS_KEY = 'read_only_key';
  process.env.CLOUDCDN_STORAGE_KEY = 'storage_key';
  const { registerStorageTools } = await import('../../lib/tools/storage.js');
  const tools = {};
  registerStorageTools({ tool: (name, ...args) => { tools[name] = args.at(-1); } });
  return tools;
}

describe('storage tools', () => {
  it('storage_list sends the storage key, not the read-only ACCESS_KEY', async () => {
    mockFetch([{ ObjectName: 'logo.svg', IsDirectory: false }]);
    const tools = await getTools();
    const result = await tools.storage_list({ path: 'clients/akande/v1/logos/' });
    expect(parseResult(result)[0].ObjectName).toBe('logo.svg');
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://test.cdn/api/storage/clients/akande/v1/logos/');
    expect(opts.headers.AccessKey).toBe('storage_key');
  });

  it('storage_list refuses a path that would escape /api/storage', async () => {
    mockFetch({});
    const tools = await getTools();
    const result = await tools.storage_list({ path: '../tokens' });
    expect(result.isError).toBe(true);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('storage_upload PUTs the decoded bytes with the storage key', async () => {
    mockFetch({ HttpCode: 201, Message: 'Uploaded' });
    const tools = await getTools();
    const result = await tools.storage_upload({
      path: 'clients/akande/v1/logos/new logo.svg',
      content_base64: btoa('<svg/>'),
    });
    expect(parseResult(result).HttpCode).toBe(201);
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://test.cdn/api/storage/clients/akande/v1/logos/new%20logo.svg');
    expect(opts.method).toBe('PUT');
    expect(opts.headers.AccessKey).toBe('storage_key');
    expect(new TextDecoder().decode(opts.body)).toBe('<svg/>');
  });

  it('storage_upload forwards the Checksum header when provided', async () => {
    mockFetch({ HttpCode: 201 });
    const tools = await getTools();
    await tools.storage_upload({ path: 'a/b.svg', content_base64: btoa('x'), checksum: 'abc' });
    expect(globalThis.fetch.mock.calls[0][1].headers.Checksum).toBe('abc');
  });

  it('storage_upload reports invalid base64 as an error without a request', async () => {
    mockFetch({});
    const tools = await getTools();
    const result = await tools.storage_upload({ path: 'a/b.svg', content_base64: '%%%' });
    expect(result.isError).toBe(true);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('storage_delete DELETEs with the storage key', async () => {
    mockFetch({ HttpCode: 200 });
    const tools = await getTools();
    await tools.storage_delete({ path: 'clients/akande/v1/logos/old.svg' });
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://test.cdn/api/storage/clients/akande/v1/logos/old.svg');
    expect(opts.method).toBe('DELETE');
    expect(opts.headers.AccessKey).toBe('storage_key');
  });

  it('storage_batch_upload POSTs /api/storage/batch with the storage key', async () => {
    mockFetch({ HttpCode: 201 });
    const tools = await getTools();
    const files = [{ path: 'a/b.svg', content: btoa('x'), encoding: 'base64' }];
    await tools.storage_batch_upload({ files });
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://test.cdn/api/storage/batch');
    expect(opts.method).toBe('POST');
    expect(opts.headers.AccessKey).toBe('storage_key');
    expect(JSON.parse(opts.body)).toEqual({ files });
  });

  it('reports a 415 content-policy refusal as an isError result with the server Message', async () => {
    const message = 'File type .html is not allowed by the storage content policy.';
    mockFetch({ HttpCode: 415, Message: message }, 415);
    const tools = await getTools();
    const result = await tools.storage_upload({ path: 'a/index.html', content_base64: btoa('<p>') });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/HTTP 415/);
    expect(result.content[0].text).toContain(message);

    mockFetch({ HttpCode: 415, Message: message }, 415);
    const batch = await tools.storage_batch_upload({ files: [{ path: 'a/x.js', content: btoa('x'), encoding: 'base64' }] });
    expect(batch.isError).toBe(true);
    expect(batch.content[0].text).toContain(message);
  });

  it('reports a 401 as an isError result', async () => {
    mockFetch({ HttpCode: 401 }, 401);
    const tools = await getTools();
    const result = await tools.storage_list({ path: '' });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/HTTP 401/);
  });
});
