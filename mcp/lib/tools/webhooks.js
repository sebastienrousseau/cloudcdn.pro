// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Webhook MCP tools — list, create, and delete webhook subscriptions.
 * Deliveries are HMAC-SHA256 signed; the consumer Worker takes care of
 * the retry + DLQ flow. AccountKey auth on every call.
 *
 * @module @sebastienrousseau/cloudcdn-mcp/lib/tools/webhooks
 */

import { z } from 'zod';
import * as api from '../api-client.js';
import { randomBytes } from 'node:crypto';
import { CREATE, DELETE, READ, errorResult, op } from '../tool-kit.js';
import { saveSecret } from '../secrets.js';

/**
 * Save a server-generated signing secret once the webhook exists; the
 * response gains only the file path.
 */
async function stashWebhookSecret(res, secret) {
  if (!res.ok) return res;
  const webhook = res.data.Webhook;
  try {
    const secretFile = await saveSecret('webhook', webhook.id, secret);
    return { ...res, data: { ...res.data, Webhook: { ...webhook, secretFile } } };
  } catch (err) {
    return errorResult(`Error: webhook ${webhook.id} was registered but its signing secret could not be saved (${err.message}). `
      + 'The secret was not shown. Remove it with webhook_delete and fix CLOUDCDN_MCP_SECRETS_DIR before trying again.');
  }
}

/**
 * Register the webhook tools (`webhook_list`, `webhook_create`,
 * `webhook_delete`) on the given MCP server.
 *
 * @param {{ tool: Function }} server - The MCP server instance.
 * @returns {void}
 */
export function registerWebhookTools(server) {
  server.tool(
    'webhook_list',
    'List all registered webhooks.',
    {},
    ...op(READ, async () => {
      const res = await api.get('/api/webhooks', { auth: 'account' });
      return res;
    })
  );

  server.tool(
    'webhook_create',
    'Register a new webhook for CDN events (asset.created, asset.deleted, zone.created, etc.). Every delivery is HMAC-SHA256 signed. Omit `secret` and the server generates a 256-bit one, saves it to a 0600 file (CLOUDCDN_MCP_SECRETS_DIR, default ~/.config/cloudcdn-mcp/secrets) and returns only the path; the secret is never shown to the model.',
    {
      url: z.string().describe('Webhook delivery URL (must be https://)'),
      events: z.array(z.enum([
        'asset.created', 'asset.deleted', 'asset.updated',
        'zone.created', 'zone.deleted',
        'purge.completed', 'pipeline.completed',
      ])).describe('Events to subscribe to'),
      secret: z.string().min(32).max(256).optional()
        .describe('HMAC signing secret, at least 32 characters. Prefer omitting it so it is generated locally and never enters the conversation.'),
    },
    ...op({ ...CREATE, openWorldHint: true }, async ({ url, events, secret }) => {
      const signing = secret ?? randomBytes(32).toString('hex');
      const res = await api.post('/api/webhooks', { url, events, secret: signing }, { auth: 'account' });
      return secret ? res : stashWebhookSecret(res, signing);
    })
  );

  server.tool(
    'webhook_delete',
    'Remove a registered webhook by its ID.',
    { id: z.string().describe('Webhook ID to remove') },
    ...op(DELETE, async ({ id }) => {
      const res = await api.del('/api/webhooks', { auth: 'account', params: { id } });
      return res;
    })
  );
}
