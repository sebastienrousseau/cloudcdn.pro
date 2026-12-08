// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Endpoints being retired keep answering for the 90-day notice in
// docs/POLICIES.md and announce it with RFC 9745 Deprecation and
// RFC 8594 Sunset headers.

import { describe, it, expect, vi } from 'vitest';
import { withDeprecation } from '../../functions/api/_deprecation.js';
import * as logsApi from '../../functions/api/logs.js';
import * as analyticsApi from '../../functions/api/analytics.js';

describe('withDeprecation', () => {
  it('adds Deprecation, Sunset and a successor Link without touching the body', async () => {
    const res = withDeprecation(new Response('{"a":1}', { status: 200, headers: { 'X-Keep': '1' } }), {
      deprecatedAt: '2026-12-08T00:00:00Z', sunset: '2027-03-08T00:00:00Z', successor: '/api/insights/summary',
    });
    expect(res.headers.get('Deprecation')).toBe('@1796688000');
    expect(res.headers.get('Sunset')).toBe('Mon, 08 Mar 2027 00:00:00 GMT');
    expect(res.headers.get('Link')).toBe('</api/insights/summary>; rel="successor-version"');
    expect(res.headers.get('X-Keep')).toBe('1');
    expect(await res.json()).toEqual({ a: 1 });
  });
});

describe('GET /api/logs', () => {
  it('is deprecated: it has no writer, so it can only ever return nothing', async () => {
    const { onRequestGet } = logsApi;
    const kv = { get: vi.fn().mockResolvedValue(null), list: vi.fn().mockResolvedValue({ keys: [], list_complete: true }) };
    const res = await onRequestGet({ request: new Request('https://cloudcdn.pro/api/logs'), env: { RATE_KV: kv } });
    expect(res.headers.get('Deprecation')).toMatch(/^@\d+$/);
    expect(res.headers.get('Sunset')).toBe('Mon, 08 Mar 2027 00:00:00 GMT');
  });
});

describe('POST /api/analytics', () => {
  it('still carries its notice through the shared helper', async () => {
    const { onRequestPost } = analyticsApi;
    const res = await onRequestPost();
    expect(res.headers.get('Deprecation')).toBe('@1796688000');
    expect(res.headers.get('Sunset')).toBe('Mon, 08 Mar 2027 00:00:00 GMT');
  });
});
