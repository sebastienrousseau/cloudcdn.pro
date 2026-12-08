// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Scoped-API-token MCP tools — list, create, and revoke tokens. Secrets
 * are SHA-256 hashed at rest and returned by the API exactly once at
 * creation time. AccountKey auth on every call.
 *
 * The one-time secret never reaches the model: token_create saves it to a
 * 0600 file (see lib/secrets.js) and returns only the file path.
 *
 * @module @sebastienrousseau/cloudcdn-mcp/lib/tools/tokens
 */

import { z } from 'zod';
import * as api from '../api-client.js';
import { CREATE, DELETE, READ, errorResult, op } from '../tool-kit.js';
import { saveSecret } from '../secrets.js';

/**
 * Move the one-time secret from a token-creation response into a local
 * file; the response keeps only the file path.
 */
async function stashTokenSecret(res) {
  const token = res.data?.Token;
  if (!res.ok || typeof token?.secret !== 'string') return res;
  try {
    const secretFile = await saveSecret('token', token.id, token.secret);
    return { ...res, data: { ...res.data, Token: { ...token, secret: undefined, secretFile } } };
  } catch (err) {
    return errorResult(`Error: token ${token.id} was created but its secret could not be saved (${err.message}). `
      + 'The secret was not shown. Revoke it with token_revoke and fix CLOUDCDN_MCP_SECRETS_DIR before trying again.');
  }
}

/**
 * Register the token tools (`token_list`, `token_create`, `token_revoke`)
 * on the given MCP server.
 *
 * @param {{ tool: Function }} server - The MCP server instance.
 * @returns {void}
 */
export function registerTokenTools(server) {
  server.tool(
    'token_list',
    'List all API tokens (secrets redacted, only prefix shown).',
    {},
    ...op(READ, async () => {
      const res = await api.get('/api/tokens', { auth: 'account' });
      return res;
    })
  );

  server.tool(
    'token_create',
    'Create a new scoped API token. The secret is shown by the API only once; this tool never returns it to the model but saves it to a 0600 file (CLOUDCDN_MCP_SECRETS_DIR, default ~/.config/cloudcdn-mcp/secrets) and returns the path for the user to read.',
    {
      name: z.string().max(100).describe('Human-readable token name (e.g., "CI deploy bot")'),
      scopes: z.array(z.enum([
        'storage:read', 'storage:write', 'assets:read', 'insights:read',
        'zones:read', 'zones:write', 'purge:write', 'pipeline:write',
        'webhooks:read', 'webhooks:write', 'ai:read',
      ])).describe('Permission scopes for this token'),
      expiresInDays: z.number().int().min(1).max(365).default(90).optional().describe('Token lifetime in days'),
    },
    ...op(CREATE, async ({ name, scopes, expiresInDays }) => {
      const res = await api.post('/api/tokens', { name, scopes, expiresInDays }, { auth: 'account' });
      return stashTokenSecret(res);
    })
  );

  server.tool(
    'token_revoke',
    'Revoke an API token by its ID. The token will immediately stop working.',
    { id: z.string().describe('Token ID to revoke') },
    ...op(DELETE, async ({ id }) => {
      const res = await api.del('/api/tokens', { auth: 'account', params: { id } });
      return res;
    })
  );
}
