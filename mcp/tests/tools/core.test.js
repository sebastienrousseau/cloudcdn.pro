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

describe('core tools', () => {
  async function getTools() {
    process.env.CLOUDCDN_BASE_URL = 'https://test.cdn';
    process.env.CLOUDCDN_ACCOUNT_KEY = 'ak_test';
    const { registerCoreTools } = await import('../../lib/tools/core.js');
    const tools = {};
    const server = {
      tool: (name, ...args) => { tools[name] = args.at(-1); },
    };
    registerCoreTools(server);
    return tools;
  }

  it('statistics_summary calls GET /api/core/statistics with AccountKey', async () => {
    mockFetch({ TotalZones: 67, TotalFiles: 1824 });
    const tools = await getTools();
    const result = await tools.statistics_summary({});
    const parsed = parseResult(result);
    expect(parsed.TotalZones).toBe(67);
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toContain('/api/core/statistics');
    expect(opts.headers.AccountKey).toBe('ak_test');
  });

  it('zone_list calls GET /api/core/zones with AccountKey', async () => {
    mockFetch([{ Id: 'akande', FileCount: 10 }]);
    const tools = await getTools();
    const result = await tools.zone_list({});
    const parsed = parseResult(result);
    expect(parsed[0].Id).toBe('akande');
    expect(globalThis.fetch.mock.calls[0][1].headers.AccountKey).toBe('ak_test');
  });

  it('zone_get calls GET /api/core/zones/{id}', async () => {
    mockFetch({ Id: 'akande', FileCount: 10, Files: [] });
    const tools = await getTools();
    await tools.zone_get({ zone_id: 'akande' });
    expect(globalThis.fetch.mock.calls[0][0]).toContain('/api/core/zones/akande');
  });

  it('zone_create calls POST /api/core/zones with Name', async () => {
    mockFetch({ HttpCode: 201, Id: 'newzone' });
    const tools = await getTools();
    await tools.zone_create({ name: 'newzone' });
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toContain('/api/core/zones');
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body).Name).toBe('newzone');
  });

  it('zone_delete calls DELETE /api/core/zones/{id}', async () => {
    mockFetch({ HttpCode: 200, FilesRemoved: 5 });
    const tools = await getTools();
    await tools.zone_delete({ zone_id: 'oldzone' });
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toContain('/api/core/zones/oldzone');
    expect(opts.method).toBe('DELETE');
  });

  it('domain_add calls POST /api/core/zones/{id}/domains', async () => {
    mockFetch({ HttpCode: 201, Hostname: 'cdn.example.com' });
    const tools = await getTools();
    await tools.domain_add({ zone_id: 'akande', hostname: 'cdn.example.com' });
    const [url, opts] = globalThis.fetch.mock.calls[0];
    expect(url).toContain('/api/core/zones/akande/domains');
    expect(JSON.parse(opts.body).Hostname).toBe('cdn.example.com');
  });

  it('rules_get calls GET /api/core/rules', async () => {
    mockFetch({ Headers: '/*\n  X-Frame-Options: DENY', Redirects: null });
    const tools = await getTools();
    const result = await tools.rules_get({});
    const parsed = parseResult(result);
    expect(parsed.Headers).toContain('X-Frame-Options');
  });

  it('rules_update calls POST /api/core/rules with File and Content', async () => {
    mockFetch({ HttpCode: 200, File: '_headers' });
    const tools = await getTools();
    await tools.rules_update({ file: '_headers', content: '/*\n  X-Frame-Options: DENY' });
    const [, opts] = globalThis.fetch.mock.calls[0];
    const body = JSON.parse(opts.body);
    expect(body.File).toBe('_headers');
    expect(body.Content).toContain('X-Frame-Options');
  });

  it('statistics_summary forwards optional days and zone', async () => {
    mockFetch({ Period: { Days: 30 } });
    const tools = await getTools();
    await tools.statistics_summary({ days: 30, zone: 'docs' });
    const url = new URL(globalThis.fetch.mock.calls[0][0]);
    expect(url.searchParams.get('days')).toBe('30');
    expect(url.searchParams.get('zone')).toBe('docs');
  });

  it('get_analytics is a deprecated alias that sends the AccountKey and maps range to days', async () => {
    mockFetch({ requests: 10 });
    const tools = await getTools();
    await tools.get_analytics({ zone: 'docs', range: '7d' });
    const [raw, opts] = globalThis.fetch.mock.calls[0];
    const url = new URL(raw);
    expect(url.pathname).toBe('/api/core/statistics');
    expect(opts.headers.AccountKey).toBe('ak_test');
    expect(url.searchParams.get('days')).toBe('7');
    expect(url.searchParams.get('zone')).toBe('docs');
    expect(url.searchParams.has('range')).toBe(false);

    for (const [range, days] of [['1h', '1'], ['24h', '1'], ['30d', '30']]) {
      mockFetch({});
      await tools.get_analytics({ range });
      expect(new URL(globalThis.fetch.mock.calls[0][0]).searchParams.get('days')).toBe(days);
    }
    mockFetch({});
    await tools.get_analytics({});
    expect(new URL(globalThis.fetch.mock.calls[0][0]).searchParams.get('days')).toBe('1');
  });

  it('encodes zone ids and refuses dot segments', async () => {
    mockFetch({});
    const tools = await getTools();
    await tools.zone_get({ zone_id: 'a b' });
    expect(globalThis.fetch.mock.calls[0][0]).toBe('https://test.cdn/api/core/zones/a%20b');

    mockFetch({});
    for (const call of [
      () => tools.zone_get({ zone_id: '..' }),
      () => tools.zone_delete({ zone_id: '../../tokens' }),
      () => tools.domain_add({ zone_id: '.', hostname: 'cdn.example.com' }),
    ]) {
      expect((await call()).isError).toBe(true);
    }
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
