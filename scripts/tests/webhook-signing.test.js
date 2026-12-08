// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// Webhook deliveries carry a timestamped signature over `<ts>.<body>` and
// a delivery id, so receivers can reject replays, and never follow a
// redirect, which could send the request to a host the URL check refused.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { createHmac } from 'node:crypto';
import { webhookHeaders } from '../../functions/api/_webhook_sign.js';
import { dispatchWebhook } from '../../functions/api/webhooks.js';
import { webhookQueueHandler } from '../../functions/api/webhook_consumer.js';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

const SECRET = 's'.repeat(40);
const BODY = '{"event":"asset.created"}';
const hmac = (data) => createHmac('sha256', SECRET).update(data).digest('hex');

describe('webhookHeaders', () => {
  it('signs the timestamp and body together and names the delivery', async () => {
    const h = await webhookHeaders(SECRET, BODY, { now: 1796688000, deliveryId: 'd-1' });
    expect(h['X-CloudCDN-Timestamp']).toBe('1796688000');
    expect(h['X-CloudCDN-Delivery-Id']).toBe('d-1');
    expect(h['X-CloudCDN-Signature']).toBe(`t=1796688000,v1=${hmac(`1796688000.${BODY}`)}`);
    expect(h['X-Webhook-Signature']).toBe(`sha256=${hmac(BODY)}`);
  });

  it('sends a fresh UUID and the current time by default, and no signature without a secret', async () => {
    const h = await webhookHeaders(null, BODY);
    expect(h['X-CloudCDN-Delivery-Id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(Math.abs(Number(h['X-CloudCDN-Timestamp']) - Date.now() / 1000)).toBeLessThan(5);
    expect(h['X-CloudCDN-Signature']).toBeUndefined();
    expect(h['X-Webhook-Signature']).toBeUndefined();
  });
});

function kv(hooks) {
  return { get: vi.fn(async () => JSON.stringify(hooks)), put: vi.fn() };
}

describe('delivery', () => {
  it('direct delivery signs with a timestamp and refuses redirects', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('ok'));
    await dispatchWebhook({ RATE_KV: kv([{ active: true, events: ['asset.created'], url: 'https://hook.example.com', secret: SECRET }]) }, 'asset.created', {});
    const [, opts] = globalThis.fetch.mock.calls[0];
    expect(opts.redirect).toBe('manual');
    const ts = opts.headers['X-CloudCDN-Timestamp'];
    expect(opts.headers['X-CloudCDN-Signature']).toBe(`t=${ts},v1=${hmac(`${ts}.${opts.body}`)}`);
  });

  it('queue delivery does the same and retries a 3xx instead of following it', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 302, headers: { Location: 'http://169.254.169.254/' } }));
    const msg = { body: { webhookId: 'w', url: 'https://hook.example.com', secret: SECRET, event: 'asset.created', body: BODY, attempt: 0 }, attempts: 1, ack: vi.fn(), retry: vi.fn() };
    await webhookQueueHandler({ messages: [msg] }, {}, {});
    const [, opts] = globalThis.fetch.mock.calls[0];
    expect(opts.redirect).toBe('manual');
    expect(opts.headers['X-CloudCDN-Signature']).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    expect(msg.ack).not.toHaveBeenCalled();
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });
});
