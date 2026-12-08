// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseResult } from '../helpers.js';

process.env.CLOUDCDN_MCP_ALLOW_WRITES = '1';

const originalFetch = globalThis.fetch;

function mockFetch(data = {}, status = 200, contentType = 'application/json') {
  globalThis.fetch = vi.fn().mockResolvedValue(
    new Response(
      contentType === 'application/json' ? JSON.stringify(data) : 'binary',
      { status, headers: { 'content-type': contentType, 'content-length': '1234' } }
    )
  );
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.resetModules();
});

describe('delivery tools', () => {
  async function getTools() {
    process.env.CLOUDCDN_BASE_URL = 'https://test.cdn';
    process.env.CLOUDCDN_ACCOUNT_KEY = 'ak_test';
    process.env.CLOUDCDN_PURGE_KEY = 'pk_test';
    process.env.CLOUDCDN_ACCESS_KEY = 'read_key';
    const { registerDeliveryTools } = await import('../../lib/tools/delivery.js');
    const tools = {};
    const server = {
      tool: (name, ...args) => { tools[name] = args.at(-1); },
    };
    registerDeliveryTools(server);
    return tools;
  }

  it('transform_image builds correct URL with params', async () => {
    mockFetch(null, 200, 'image/webp');
    const tools = await getTools();
    const result = await tools.transform_image({ url: '/akande/v1/logos/logo.svg', w: 128, format: 'webp' });
    const parsed = parseResult(result);
    expect(parsed.transform_url).toContain('/api/transform');
    expect(parsed.transform_url).toContain('w=128');
    expect(parsed.transform_url).toContain('format=webp');
    expect(parsed.status).toBe(200);
  });

  it('transform_image skips explicitly undefined params and falls back to null content_type', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        headers: { 'content-type': 'application/json' },
      })
    );
    const tools = await getTools();
    const result = await tools.transform_image({
      url: '/akande/v1/logos/logo.svg',
      w: undefined,
      h: undefined,
    });
    const parsed = parseResult(result);
    expect(parsed.transform_url).toContain('url=');
    expect(parsed.transform_url).not.toContain('w=');
    expect(parsed.content_type).toBeNull();
  });

  it('transform_image authenticates with the read-only AccessKey', async () => {
    mockFetch(null, 200, 'image/webp');
    const tools = await getTools();
    await tools.transform_image({ url: '/a.svg', w: 64 });
    expect(globalThis.fetch.mock.calls[0][1].headers.AccessKey).toBe('read_key');
  });

  it('transform_image reports a failed transform as an error', async () => {
    mockFetch({ error: 'unauthenticated' }, 401);
    const tools = await getTools();
    const result = await tools.transform_image({ url: '/a.svg' });
    expect(result.isError).toBe(true);
  });

  it('cache_purge refuses a call with no purge mode, without a request', async () => {
    mockFetch({ success: true });
    const tools = await getTools();
    const result = await tools.cache_purge({});
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(/exactly one/);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('cache_purge refuses more than one purge mode', async () => {
    mockFetch({ success: true });
    const tools = await getTools();
    const result = await tools.cache_purge({ urls: ['https://cloudcdn.pro/a.svg'], tags: ['x'] });
    expect(result.isError).toBe(true);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('cache_purge sends urls to POST /api/purge with the purge key', async () => {
    mockFetch({ success: true });
    const tools = await getTools();
    await tools.cache_purge({ urls: ['https://cloudcdn.pro/akande/v1/logos/logo.svg'] });
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://test.cdn/api/purge');
    expect(opts.headers['x-api-key']).toBe('pk_test');
    expect(JSON.parse(opts.body)).toEqual({ urls: ['https://cloudcdn.pro/akande/v1/logos/logo.svg'] });
  });

  it('cache_purge sends purge_everything', async () => {
    mockFetch({ success: true });
    const tools = await getTools();
    await tools.cache_purge({ purge_everything: true });
    expect(JSON.parse(globalThis.fetch.mock.calls[0][1].body)).toEqual({ purge_everything: true });
  });

  it('cache_purge sends tags array', async () => {
    mockFetch({ success: true });
    const tools = await getTools();
    await tools.cache_purge({ tags: ['hero', 'home'] });
    expect(JSON.parse(globalThis.fetch.mock.calls[0][1].body)).toEqual({ tags: ['hero', 'home'] });
  });

  it('purge_cache is a deprecated alias using the purge key and the real body shape', async () => {
    mockFetch({ success: true });
    const tools = await getTools();
    await tools.purge_cache({ everything: true });
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://test.cdn/api/purge');
    expect(opts.headers['x-api-key']).toBe('pk_test');
    expect(JSON.parse(opts.body)).toEqual({ purge_everything: true });

    mockFetch({ success: true });
    await tools.purge_cache({ tags: ['logos'] });
    expect(JSON.parse(globalThis.fetch.mock.calls[0][1].body)).toEqual({ tags: ['logos'] });

    mockFetch({ success: true });
    const mixed = await tools.purge_cache({ urls: ['https://cloudcdn.pro/a.svg'], everything: true });
    expect(mixed.isError).toBe(true);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('stream_playlist GETs /api/stream?video= and returns the playlist URL', async () => {
    mockFetch(null, 200, 'application/vnd.apple.mpegurl');
    const tools = await getTools();
    const result = await tools.stream_playlist({ video: 'nature' });
    const u = new URL(globalThis.fetch.mock.calls[0][0]);
    expect(u.pathname).toBe('/api/stream');
    expect(u.searchParams.get('video')).toBe('nature');
    const parsed = parseResult(result);
    expect(parsed.playlist_url).toBe('https://test.cdn/api/stream?video=nature');
    expect(parsed.content_type).toBe('application/vnd.apple.mpegurl');
  });

  it('stream_playlist reports an unknown video as an error', async () => {
    mockFetch({ error: 'Invalid video' }, 400);
    const tools = await getTools();
    const result = await tools.stream_playlist({ video: 'nope' });
    expect(result.isError).toBe(true);
  });

  it('no longer registers signed_url_generate (no minting endpoint exists)', async () => {
    const tools = await getTools();
    expect(tools.signed_url_generate).toBeUndefined();
  });

  it('pipeline_ingest sends POST /api/pipeline with mode and svg', async () => {
    mockFetch({ HttpCode: 201, Files: ['clients/test/v1/logos/test.svg'] });
    const tools = await getTools();
    await tools.pipeline_ingest({
      mode: 'client',
      name: 'test',
      svg: btoa('<svg></svg>'),
      generateFavicon: true,
      generateIcons: true,
      generateBanners: true,
    });
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toContain('/api/pipeline');
    expect(opts.headers.AccountKey).toBe('ak_test');
    const body = JSON.parse(opts.body);
    expect(body.mode).toBe('client');
    expect(body.name).toBe('test');
  });
});
