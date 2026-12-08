// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const originalFetch = globalThis.fetch;
const originalBase = process.env.CLOUDCDN_BASE_URL;

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

async function client(base = 'https://test.cdn') {
  process.env.CLOUDCDN_BASE_URL = base;
  return import('../lib/api-client.js');
}

/** Run a request to completion while fake timers drive the backoff. */
async function settle(promise) {
  const outcome = promise.then((v) => ({ v }), (e) => ({ e }));
  await vi.runAllTimersAsync();
  const { v, e } = await outcome;
  if (e) throw e;
  return v;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  vi.spyOn(Math, 'random').mockReturnValue(0);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  globalThis.fetch = originalFetch;
  process.env.CLOUDCDN_BASE_URL = originalBase;
  vi.resetModules();
});

describe('api-client transport', () => {
  it('sends a 15 s timeout signal and refuses to follow redirects', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    globalThis.fetch = vi.fn().mockResolvedValue(json({ ok: true }));
    const { get } = await client();
    await get('/api/assets');
    const [, opts] = globalThis.fetch.mock.calls[0];
    expect(timeout).toHaveBeenCalledWith(15000);
    expect(opts.signal).toBeInstanceOf(AbortSignal);
    expect(opts.redirect).toBe('manual');
  });

  it('retries an idempotent GET on 5xx and returns the later success', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(json({ error: 'busy' }, 503))
      .mockResolvedValueOnce(json({ ok: true }));
    const { get } = await client();
    const res = await settle(get('/api/assets'));
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(res).toMatchObject({ ok: true, status: 200 });
  });

  it('gives up after two retries and returns the last 5xx', async () => {
    globalThis.fetch = vi.fn().mockImplementation(() => Promise.resolve(json({ error: 'down' }, 502)));
    const { del } = await client();
    const res = await settle(del('/api/webhooks'));
    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
    expect(res).toMatchObject({ ok: false, status: 502 });
  });

  it('retries network errors for PUT and rethrows when they persist', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    const { put } = await client();
    await expect(settle(put('/api/storage/a.svg', new Uint8Array([1])))).rejects.toThrow('fetch failed');
    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
  });

  it('retries HEAD after a network error', async () => {
    globalThis.fetch = vi.fn()
      .mockRejectedValueOnce(new TypeError('socket hang up'))
      .mockResolvedValueOnce(json({ ok: true }));
    const { head } = await client();
    const res = await settle(head('/api/health'));
    expect(res.ok).toBe(true);
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it('honours Retry-After (seconds) on 429 before retrying', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(json({ error: 'slow down' }, 429, { 'retry-after': '3' }))
      .mockResolvedValueOnce(json({ ok: true }));
    const { get } = await client();
    const pending = get('/api/assets');
    await vi.advanceTimersByTimeAsync(2999);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    const res = await pending;
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(res.ok).toBe(true);
  });

  it('honours an HTTP-date Retry-After', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-01-01T00:00:00Z'));
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(json({}, 503, { 'retry-after': 'Thu, 01 Jan 2026 00:00:02 GMT' }))
      .mockResolvedValueOnce(json({ ok: true }));
    const { get } = await client();
    const pending = get('/api/assets');
    await vi.advanceTimersByTimeAsync(1999);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect((await pending).ok).toBe(true);
  });

  it('does not retry when Retry-After exceeds the 10 s cap', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(json({ error: 'quota' }, 429, { 'retry-after': '60' }));
    const { get } = await client();
    const res = await settle(get('/api/assets'));
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(429);
  });

  it('falls back to jittered backoff when Retry-After is unparseable', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(json({}, 429, { 'retry-after': 'soon' }))
      .mockResolvedValueOnce(json({ ok: true }));
    const { get } = await client();
    const res = await settle(get('/api/assets'));
    expect(res.ok).toBe(true);
  });

  it('never retries a POST, even on 503 or a network error', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(json({}, 503));
    const { post } = await client();
    const res = await settle(post('/api/purge', { tags: ['a'] }));
    expect(res.status).toBe(503);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);

    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(settle(post('/api/purge', { tags: ['a'] }))).rejects.toThrow('fetch failed');
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it('does not retry 4xx other than 429', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(json({}, 404));
    const { get } = await client();
    const res = await settle(get('/api/assets'));
    expect(res.status).toBe(404);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it('treats a 3xx as an error and never follows it', async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 302,
      headers: new Headers({ location: 'https://evil.example/steal' }),
      body: { cancel },
    });
    const { get } = await client();
    const res = await settle(get('/api/assets'));
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(res.ok).toBe(false);
    expect(res.status).toBe(302);
    expect(res.data).toEqual({ error: 'redirect_refused', location: 'https://evil.example/steal' });
    expect(cancel).toHaveBeenCalled();
  });

  it('cancels unread non-JSON bodies', async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'image/webp' }),
      body: { cancel },
    });
    const { get } = await client();
    const res = await get('/api/transform');
    expect(res.data.contentType).toBe('image/webp');
    expect(cancel).toHaveBeenCalled();
  });

  it('cancels the body of a response it is about to retry', async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500, headers: new Headers(), body: { cancel } })
      .mockResolvedValueOnce(json({ ok: true }));
    const { get } = await client();
    await settle(get('/api/assets'));
    expect(cancel).toHaveBeenCalled();
  });

  it('returns the text body when responseType is text', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('event: done\ndata: {}\n\n', {
      headers: { 'content-type': 'text/event-stream' },
    }));
    const { post } = await client();
    const res = await post('/api/chat', { message: 'hi' }, { responseType: 'text' });
    expect(res.data).toBe('event: done\ndata: {}\n\n');
  });

  it('sends CLOUDCDN_STORAGE_KEY as AccessKey for the storage plane', async () => {
    process.env.CLOUDCDN_STORAGE_KEY = 'sk_test';
    globalThis.fetch = vi.fn().mockImplementation(() => Promise.resolve(json({})));
    const { get } = await client();
    await get('/api/storage/x/', { auth: 'storage' });
    expect(globalThis.fetch.mock.calls[0][1].headers.AccessKey).toBe('sk_test');
    delete process.env.CLOUDCDN_STORAGE_KEY;
    await get('/api/storage/x/', { auth: 'storage' });
    expect(globalThis.fetch.mock.calls[1][1].headers.AccessKey).toBeUndefined();
  });
});

describe('base URL policy', () => {
  it('refuses a plain-http base URL for a remote host', async () => {
    globalThis.fetch = vi.fn();
    const { get } = await client('http://cdn.example.com');
    await expect(get('/api/health')).rejects.toThrow(/https/);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('refuses a base URL that is not http(s) at all', async () => {
    globalThis.fetch = vi.fn();
    const { get } = await client('ftp://cdn.example.com');
    await expect(get('/api/health')).rejects.toThrow(/https/);
  });

  it.each([
    'http://localhost:8788',
    'http://127.0.0.1:8788',
    'http://[::1]:8788',
  ])('allows plain http for loopback %s', async (base) => {
    globalThis.fetch = vi.fn().mockResolvedValue(json({ ok: true }));
    const { get } = await client(base);
    const res = await get('/api/health');
    expect(res.ok).toBe(true);
    expect(globalThis.fetch.mock.calls[0][0].startsWith(base)).toBe(true);
  });

  it('checkBaseUrl reports unparseable values', async () => {
    const { checkBaseUrl } = await client();
    expect(() => checkBaseUrl('not a url')).toThrow(/valid URL/);
    expect(checkBaseUrl('https://cloudcdn.pro')).toBe('https://cloudcdn.pro');
  });
});

describe('encodePath', () => {
  it('encodes each segment and keeps the slashes', async () => {
    const { encodePath } = await client();
    expect(encodePath('clients/a b/v1/')).toBe('clients/a%20b/v1/');
    expect(encodePath('/clients/x?y#z.svg')).toBe('clients/x%3Fy%23z.svg');
    expect(encodePath('%2e%2e/tokens')).toBe('%252e%252e/tokens');
  });

  it.each(['..', '../tokens', 'a/./b', 'a/../../api/tokens'])('rejects dot segment in %s', async (p) => {
    const { encodePath } = await client();
    expect(() => encodePath(p)).toThrow(/dot segment/);
  });
});
