// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as route from '../../functions/live/[[path]].js';
import { onRequest } from '../../functions/_middleware.js';
import { isReservedSlug } from '../../functions/api/_reserved.js';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>';
const NEW = '<svg xmlns="http://www.w3.org/2000/svg" id="new"/>';
const RAW = 'https://raw.githubusercontent.com/';
const ok = (text = SVG) => new Response(text, { status: 200 });
const down = () => new Response('Backend.max_conn reached', { status: 503 });

let copies;
let upstream;

function get(path, handler = route.onRequestGet, query = '') {
  const pending = [];
  const context = {
    request: new Request(`https://cloudcdn.pro/live/${path}${query}`),
    params: { path: path === '' ? undefined : path.split('/') },
    waitUntil: (p) => pending.push(p),
  };
  return handler(context).then(async (response) => {
    await Promise.all(pending);
    return response;
  });
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-27T12:00:00Z'), toFake: ['Date'] });
  copies = new Map();
  upstream = vi.fn();
  // Like Workers, which accepts only these two redirect modes.
  vi.stubGlobal('fetch', async (address, init = {}) => {
    if (!['follow', 'manual', undefined].includes(init.redirect)) throw new TypeError('Invalid redirect value');
    return upstream(address, init);
  });
  vi.stubGlobal('caches', {
    default: {
      match: async (key) => copies.get(key.url)?.clone(),
      put: async (key, value) => { copies.set(key.url, value); },
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('GET /live/<set>/<name>.svg', () => {
  it.each([
    ['sebastienrousseau/section-ai-dark.svg', 'sebastienrousseau/sebastienrousseau/main/assets/section-ai-dark.svg'],
    ['sebastienrousseau-data/card-rlg-light.svg', 'sebastienrousseau/sebastienrousseau/profile-data/assets/card-rlg-light.svg'],
    ['beonux/card-.github-dark.svg', 'beonux/.github/main/assets/card-.github-dark.svg'],
  ])('reads %s from its own repository', async (path, address) => {
    upstream.mockResolvedValueOnce(ok());
    const response = await get(path);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(SVG);
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(upstream.mock.calls[0][0]).toBe(RAW + address);
    expect(response.headers.get('Content-Type')).toBe('image/svg+xml; charset=utf-8');
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=300');
    expect(response.headers.get('Content-Security-Policy')).toContain('sandbox');
  });

  it.each([
    '', 'beonux', 'someone/hero-dark.svg', 'beonux/hero-dark.png', 'beonux/a/hero.svg',
    'beonux/../hero.svg', 'beonux/..svg', 'beonux/a..b.svg', 'beonux/%2e%2e.svg',
    'beonux/hero?.svg', `beonux/${'a'.repeat(90)}.svg`, 'constructor/hero.svg',
  ])('refuses %j without asking any source', async (path) => {
    const response = await get(path);
    expect(response.status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('refuses a crafted name quickly', () => {
    const start = performance.now();
    expect(route.sources(['beonux', `${'0'.repeat(79)}!`])).toBeNull();
    expect(route.sources(['beonux', `${'0-'.repeat(39)}!`])).toBeNull();
    expect(performance.now() - start).toBeLessThan(100);
  });

  it('tries again after a 503', async () => {
    upstream.mockResolvedValueOnce(down()).mockResolvedValueOnce(ok());
    expect((await get('beonux/hero-dark.svg')).status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it('uses the second source when GitHub stays down', async () => {
    upstream.mockResolvedValueOnce(down()).mockRejectedValueOnce(new Error('timed out')).mockResolvedValueOnce(ok());
    expect((await get('beonux/hero-dark.svg')).status).toBe(200);
    expect(upstream.mock.calls[2][0]).toBe('https://cdn.jsdelivr.net/gh/beonux/.github@main/assets/hero-dark.svg');
  });

  it('does not follow a redirect to another host', async () => {
    const moved = () => new Response(null, { status: 302, headers: { Location: 'https://example.com/x.svg' } });
    upstream.mockImplementation(async () => moved());
    expect((await get('beonux/hero-dark.svg')).status).toBe(502);
    expect(upstream.mock.calls.every(([, init]) => init.redirect === 'manual')).toBe(true);
  });

  it('serves a recent copy without asking again, whatever the query string', async () => {
    upstream.mockResolvedValueOnce(ok());
    await get('beonux/hero-dark.svg');
    const again = await get('beonux/hero-dark.svg', route.onRequestGet, '?x=1');
    expect(again.headers.get('X-Live')).toBe('copy');
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it('replaces an older copy', async () => {
    upstream.mockResolvedValueOnce(ok());
    await get('beonux/hero-dark.svg');
    vi.setSystemTime(new Date('2026-12-27T12:06:00Z'));
    upstream.mockResolvedValueOnce(ok(NEW));
    expect(await (await get('beonux/hero-dark.svg')).text()).toBe(NEW);
  });

  it('keeps the last good copy when every source fails', async () => {
    upstream.mockResolvedValueOnce(ok());
    await get('beonux/hero-dark.svg');
    vi.setSystemTime(new Date('2026-12-28T12:00:00Z'));
    upstream.mockImplementation(async () => down());
    const response = await get('beonux/hero-dark.svg');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(SVG);
    expect(response.headers.get('X-Live')).toBe('last-good');
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=60');
  });

  it('answers 502 that is never cached when there is nothing to serve', async () => {
    upstream.mockImplementation(async () => new Response('<html>busy</html>', { status: 200 }));
    const response = await get('beonux/hero-dark.svg');
    expect(response.status).toBe(502);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(copies.size).toBe(0);
  });

  it('answers 404 for a drawing that does not exist', async () => {
    upstream.mockResolvedValueOnce(new Response('404', { status: 404 }));
    expect((await get('beonux/none.svg')).status).toBe(404);
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it('answers HEAD with the headers only', async () => {
    upstream.mockResolvedValueOnce(ok());
    const response = await get('beonux/hero-dark.svg', route.onRequestHead);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
    expect(response.headers.get('Content-Type')).toContain('image/svg+xml');
  });
});

describe('/live/ in the middleware', () => {
  it('hands the request to the route and keeps its sandbox policy', async () => {
    upstream.mockResolvedValueOnce(ok());
    const fetchAsset = vi.fn();
    const response = await onRequest({
      request: new Request('https://cloudcdn.pro/live/beonux/hero-dark.svg'),
      env: { ASSETS: { fetch: fetchAsset } },
      next: () => get('beonux/hero-dark.svg'),
      waitUntil: () => {},
    });
    expect(response.status).toBe(200);
    expect(fetchAsset).not.toHaveBeenCalled();
    expect(response.headers.get('Content-Security-Policy')).toContain('sandbox');
  });

  it('reserves the name, so no account can claim it', () => {
    expect(isReservedSlug('live')).toBe(true);
  });
});
