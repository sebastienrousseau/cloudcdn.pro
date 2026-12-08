// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// /dist/ is public: no session, no 302 to the dashboard login.

import { describe, it, expect, vi } from 'vitest';

const { onRequest } = await import('../../functions/dist/_middleware.js');

function ctx(url, env = {}) {
  return {
    request: new Request(url),
    env: { ASSETS: { fetch: vi.fn().mockResolvedValue(new Response('ok', { status: 200 })) }, ...env },
    next: vi.fn(),
  };
}

describe('dist middleware', () => {
  it.each([
    ['https://cloudcdn.pro/dist/', '/cdn/en/dist/'],
    ['https://cloudcdn.pro/dist/_dist.json', '/cdn/en/dist/_dist.json'],
    ['https://cloudcdn.pro/dist/stratos/install.sh', '/cdn/en/dist/stratos/install.sh'],
    ['https://cloudcdn.pro/dist/stratos/', '/cdn/en/dist/stratos/'],
  ])('serves %s from %s without a session', async (url, path) => {
    const c = ctx(url, { DASHBOARD_SECRET: 's' });
    const res = await onRequest(c);
    expect(res.status).toBe(200);
    expect(new URL(c.env.ASSETS.fetch.mock.calls[0][0].url).pathname).toBe(path);
  });

  it('keeps the query string', async () => {
    const c = ctx('https://cloudcdn.pro/dist/_dist.json?v=2');
    await onRequest(c);
    expect(c.env.ASSETS.fetch.mock.calls[0][0].url).toBe('https://cloudcdn.pro/cdn/en/dist/_dist.json?v=2');
  });

  it('never redirects to the dashboard login', async () => {
    const res = await onRequest(ctx('https://cloudcdn.pro/dist/', { DASHBOARD_SECRET: 's' }));
    expect(res.headers.get('location')).toBeNull();
  });
});
