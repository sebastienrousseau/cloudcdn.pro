// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseResult } from '../helpers.js';

process.env.CLOUDCDN_MCP_ALLOW_WRITES = '1';

const originalFetch = globalThis.fetch;

function mockFetch(data = {}) {
  globalThis.fetch = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(data), {
      headers: { 'content-type': 'application/json' },
    })
  );
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.resetModules();
});

describe('ai tools', () => {
  async function getTools() {
    process.env.CLOUDCDN_BASE_URL = 'https://test.cdn';
    process.env.CLOUDCDN_ACCESS_KEY = 'read_key';
    process.env.CLOUDCDN_ACCOUNT_KEY = 'ak_test';
    const { registerAiTools } = await import('../../lib/tools/ai.js');
    const tools = {};
    const server = {
      tool: (name, ...args) => { tools[name] = args.at(-1); },
    };
    registerAiTools(server);
    return tools;
  }

  it('semantic_search passes q and limit to /api/search', async () => {
    mockFetch({ results: [{ name: 'logo.svg', score: 0.95 }], count: 1 });
    const tools = await getTools();
    const result = await tools.semantic_search({ q: 'dark blue banking logo', limit: 10 });
    const parsed = parseResult(result);
    expect(parsed.results[0].name).toBe('logo.svg');

    const url = new URL(globalThis.fetch.mock.calls[0][0]);
    expect(url.pathname).toBe('/api/search');
    expect(url.searchParams.get('q')).toBe('dark blue banking logo');
    expect(url.searchParams.get('limit')).toBe('10');
  });

  it('health_check calls /api/health with no auth', async () => {
    mockFetch({ status: 'ok', bindings: { assets: true, kv: true } });
    const tools = await getTools();
    const result = await tools.health_check({});
    const parsed = parseResult(result);
    expect(parsed.status).toBe('ok');

    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toContain('/api/health');
    expect(opts.headers.AccessKey).toBeUndefined();
    expect(opts.headers.AccountKey).toBeUndefined();
  });

  it('health_check deep=true asks for ?deep=1 with the AccountKey', async () => {
    mockFetch({ status: 'ok', checks: {} });
    const tools = await getTools();
    await tools.health_check({ deep: true });
    const [raw, opts] = globalThis.fetch.mock.calls[0];
    expect(new URL(raw).searchParams.get('deep')).toBe('1');
    expect(opts.headers.AccountKey).toBe('ak_test');
  });

  it.each([
    ['generate_alt_text', '/api/ai/alt-text', { alt: 'A red square.' }],
    ['smart_crop', '/api/ai/smart-crop', { gravity: 'north' }],
    ['moderate_image', '/api/ai/moderate', { verdict: 'safe' }],
  ])('%s GETs %s with the read-only AccessKey', async (name, path, data) => {
    mockFetch(data);
    const tools = await getTools();
    const result = await tools[name]({ url: '/x.png' });
    expect(parseResult(result)).toEqual(data);
    const [raw, opts] = globalThis.fetch.mock.calls[0];
    const url = new URL(raw);
    expect(url.pathname).toBe(path);
    expect(url.searchParams.get('url')).toBe('/x.png');
    expect(opts.method).toBe('GET');
    expect(opts.headers.AccessKey).toBe('read_key');
  });

  it('placeholder_lqip GETs /api/lqip with url/size/blur params', async () => {
    mockFetch({ lqip: 'data:image/webp;base64,xyz', width: 32 });
    const tools = await getTools();
    await tools.placeholder_lqip({ url: '/x.png', size: 16, blur: 20 });
    const url = new URL(globalThis.fetch.mock.calls[0][0]);
    expect(url.pathname).toBe('/api/lqip');
    expect(url.searchParams.get('url')).toBe('/x.png');
    expect(url.searchParams.get('size')).toBe('16');
    expect(url.searchParams.get('blur')).toBe('20');
  });

  it('placeholder_lqip omits optional params when not supplied', async () => {
    mockFetch({ lqip: 'data:image/webp;base64,xyz', width: 32 });
    const tools = await getTools();
    await tools.placeholder_lqip({ url: '/x.png' });
    const url = new URL(globalThis.fetch.mock.calls[0][0]);
    expect(url.searchParams.get('url')).toBe('/x.png');
    expect(url.searchParams.has('size')).toBe(false);
    expect(url.searchParams.has('blur')).toBe(false);
  });

  it('placeholder_blurhash GETs /api/blurhash', async () => {
    mockFetch({ hash: 'a'.repeat(40), dataUri: 'data:image/webp;base64,xyz' });
    const tools = await getTools();
    await tools.placeholder_blurhash({ url: '/x.png', size: 24 });
    const url = new URL(globalThis.fetch.mock.calls[0][0]);
    expect(url.pathname).toBe('/api/blurhash');
    expect(url.searchParams.get('size')).toBe('24');
  });

  it('placeholder_blurhash omits size when not supplied', async () => {
    mockFetch({ hash: 'a'.repeat(40) });
    const tools = await getTools();
    await tools.placeholder_blurhash({ url: '/x.png' });
    const url = new URL(globalThis.fetch.mock.calls[0][0]);
    expect(url.searchParams.has('size')).toBe(false);
  });

  function mockSse(body) {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(body, {
      headers: { 'content-type': 'text/event-stream' },
    }));
  }

  it('chat_ask POSTs { message } and assembles the SSE stream', async () => {
    mockSse("event: metadata\ndata: {\"sources\":[\"faq.md\"],\"confidence\":\"high\",\"remaining\":5,\"degraded\":false,\"source\":\"ai\"}\n\nevent: token\ndata: {\"text\":\"Use /api/purge \"}\n\nevent: token\ndata: {\"text\":\"with tags.\"}\n\n: keep-alive\n\nevent: ping\ndata: {}\n\nevent: done\ndata: {\"followUps\":[\"What is a tag?\"]}\n\n");
    const tools = await getTools();
    const result = await tools.chat_ask({ question: 'how do I purge by tag' });
    expect(parseResult(result)).toEqual({
      answer: 'Use /api/purge with tags.',
      sources: ['faq.md'],
      confidence: 'high',
      source: 'ai',
      degraded: false,
      followUps: ['What is a tag?'],
    });
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toBe('https://test.cdn/api/chat');
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual({ message: 'how do I purge by tag' });
  });

  it('chat_ask surfaces an error event as an isError result', async () => {
    mockSse('event: token\ndata: {"text":"partial"}\n\nevent: error\ndata: {"error":"Stream interrupted"}\n\n');
    const tools = await getTools();
    const result = await tools.chat_ask({ question: 'q' });
    expect(result.isError).toBe(true);
    expect(parseResult(result).error).toBe('Stream interrupted');
  });

  it('chat_ask passes a JSON error (e.g. 429) through as an isError result', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'rate_limited' }), {
      status: 429,
      headers: { 'content-type': 'application/json', 'retry-after': '60' },
    }));
    const tools = await getTools();
    const result = await tools.chat_ask({ question: 'q' });
    expect(result.isError).toBe(true);
    expect(parseResult(result).error).toBe('rate_limited');
  });

  it('turns a non-Error rejection into an isError result', async () => {
    process.env.CLOUDCDN_BASE_URL = 'https://test.cdn';
    globalThis.fetch = vi.fn().mockRejectedValue({ toString: () => 'opaque-failure' });
    const { registerAiTools } = await import('../../lib/tools/ai.js');
    const tools = {};
    registerAiTools({
      tool: (name, ...args) => { tools[name] = args.at(-1); },
    });
    const result = await tools.semantic_search({ q: 'x' });
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('opaque-failure');
  });

  it('no longer registers remove_background (the endpoint is a 501 stub)', async () => {
    const tools = await getTools();
    expect(tools.remove_background).toBeUndefined();
  });
});
