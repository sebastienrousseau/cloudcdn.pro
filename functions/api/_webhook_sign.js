// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Headers for one webhook delivery, shared by direct and queued delivery.
 *
 *   X-CloudCDN-Delivery-Id   unique per delivery: receivers dedupe on it
 *   X-CloudCDN-Timestamp     Unix seconds when signed
 *   X-CloudCDN-Signature     t=<timestamp>,v1=<hex HMAC-SHA256 of "<timestamp>.<body>">
 *   X-Webhook-Signature      sha256=<hex HMAC-SHA256 of the body>: legacy,
 *                            replayable, kept for one deprecation window
 *
 * Receivers should recompute v1, compare in constant time, and refuse a
 * timestamp more than a few minutes old.
 */

const enc = new TextEncoder();

async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * @param {string|null|undefined} secret  signing secret; no signature without one
 * @param {string} body                   exact request body
 * @param {{ now?: number, deliveryId?: string }} [opts]
 * @returns {Promise<Record<string, string>>}
 */
export async function webhookHeaders(secret, body, { now = Math.floor(Date.now() / 1000), deliveryId = crypto.randomUUID() } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': 'CloudCDN-Webhook/1.0',
    'X-CloudCDN-Delivery-Id': deliveryId,
    'X-CloudCDN-Timestamp': String(now),
  };
  if (secret) {
    headers['X-CloudCDN-Signature'] = `t=${now},v1=${await hmacHex(secret, `${now}.${body}`)}`;
    headers['X-Webhook-Signature'] = `sha256=${await hmacHex(secret, body)}`;
  }
  return headers;
}
