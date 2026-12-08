// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Core control-plane MCP tools — zones, domains, edge rules, account stats.
 * AccountKey auth on every call.
 *
 * `get_analytics` is a deprecated alias of `statistics_summary` (same
 * endpoint and code path), kept so existing agent prompts keep working.
 *
 * @module @sebastienrousseau/cloudcdn-mcp/lib/tools/core
 */

import { z } from 'zod';
import * as api from '../api-client.js';
import { CREATE, DELETE, READ, UPDATE, op } from '../tool-kit.js';

const RANGE_DAYS = { '1h': 1, '24h': 1, '7d': 7, '30d': 30 };

/** GET /api/core/statistics — shared by statistics_summary and get_analytics. */
function statistics({ days, zone }) {
  return api.get('/api/core/statistics', { auth: 'account', params: { days, zone } });
}

const zonePath = (zoneId) => `/api/core/zones/${api.encodePath(zoneId)}`;

/**
 * Register the core tools (`statistics_summary`, `get_analytics`,
 * `zone_*`, `domain_add`, `rules_*`) on the given MCP server.
 *
 * @param {{ tool: Function }} server - The MCP server instance.
 * @returns {void}
 */
export function registerCoreTools(server) {
  registerStatisticsTools(server);
  registerZoneTools(server);
  registerRuleTools(server);
}

function registerStatisticsTools(server) {
  server.tool(
    'statistics_summary',
    'Account statistics from GET /api/core/statistics: request volume, bandwidth, cache hit ratio, top assets and geography over the last `days` (default 7), optionally scoped to one zone.',
    {
      days: z.number().int().min(1).max(90).optional().describe('Days to aggregate (1-90, default 7)'),
      zone: z.string().min(1).max(128).optional().describe('Zone slug (omit for account-wide)'),
    },
    ...op(READ, async (args) => statistics(args))
  );

  server.tool(
    'get_analytics',
    'Deprecated alias of statistics_summary (same endpoint); use statistics_summary. `range` maps to days: 1h and 24h -> 1, 7d -> 7, 30d -> 30.',
    {
      zone: z.string().min(1).max(128).optional().describe('Zone slug (omit for account-wide)'),
      range: z.enum(['1h', '24h', '7d', '30d']).default('24h').describe('Time range'),
    },
    ...op(READ, async ({ zone, range = '24h' }) => statistics({ zone, days: RANGE_DAYS[range] }))
  );
}

function registerZoneTools(server) {
  server.tool(
    'zone_list',
    'List all CDN zones (tenant namespaces) with file counts, storage usage, and categories.',
    {},
    ...op(READ, async () => api.get('/api/core/zones', { auth: 'account' }))
  );

  server.tool(
    'zone_get',
    'Get detailed information about a specific zone including all files, categories, formats, and storage usage.',
    { zone_id: z.string().describe('Zone identifier (e.g., "akande", "bankingonai")') },
    ...op(READ, async ({ zone_id }) => api.get(zonePath(zone_id), { auth: 'account' }))
  );

  server.tool(
    'zone_create',
    'Create a new CDN zone with standard v1/ directory scaffolding (banners, github, icons, logos, titles). Committed via Git.',
    {
      name: z.string()
        .min(2).max(64)
        .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/)
        .describe('Zone name (2-64 chars, lowercase alphanumeric and hyphens)'),
    },
    ...op(CREATE, async ({ name }) => api.post('/api/core/zones', { Name: name }, { auth: 'account' }))
  );

  server.tool(
    'zone_delete',
    'Delete an entire zone and all its files. This is DESTRUCTIVE and cannot be undone. Initiates edge cache purge.',
    { zone_id: z.string().describe('Zone identifier to delete') },
    ...op(DELETE, async ({ zone_id }) => api.del(zonePath(zone_id), { auth: 'account' }))
  );

  server.tool(
    'domain_add',
    'Add a custom domain to a zone. SSL/TLS certificate is provisioned automatically. Create a CNAME record pointing to cloudcdn-pro.pages.dev.',
    {
      zone_id: z.string().describe('Zone to attach the domain to'),
      hostname: z.string().describe('Fully qualified domain (e.g., "cdn.example.com")'),
    },
    ...op(CREATE, async ({ zone_id, hostname }) => (
      api.post(`${zonePath(zone_id)}/domains`, { Hostname: hostname }, { auth: 'account' })
    ))
  );
}

function registerRuleTools(server) {
  server.tool(
    'rules_get',
    'Read the current Cloudflare Pages edge configuration files (_headers and _redirects).',
    {},
    ...op(READ, async () => api.get('/api/core/rules', { auth: 'account' }))
  );

  server.tool(
    'rules_update',
    'Update the _headers or _redirects edge configuration file. Committed via Git, deployed in ~60-90 seconds.',
    {
      file: z.enum(['_headers', '_redirects']).describe('Which edge config file to update'),
      content: z.string().max(100000).describe('Full file content'),
    },
    ...op(UPDATE, async ({ file, content }) => (
      api.post('/api/core/rules', { File: file, Content: content }, { auth: 'account' })
    ))
  );
}
