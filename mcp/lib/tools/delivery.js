// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Edge-delivery MCP tools — transforms, cache purge, HLS playlists, and
 * the asset pipeline.
 *
 * Auth is per-tool: `transform_image` sends the read-only AccessKey (the
 * endpoint refuses anonymous callers), `stream_playlist` is public,
 * `cache_purge` uses the purge key (`x-api-key`), `pipeline_ingest` uses
 * the AccountKey. `purge_cache` is a deprecated alias of `cache_purge`.
 *
 * @module @sebastienrousseau/cloudcdn-mcp/lib/tools/delivery
 */

import { z } from 'zod';
import * as api from '../api-client.js';
import { CREATE, PURGE, READ, errorResult, op } from '../tool-kit.js';

/**
 * POST /api/purge with exactly one mode; shared by cache_purge and its
 * deprecated alias purge_cache.
 */
function purge({ urls, tags, purge_everything }) {
  const modes = { urls, tags, purge_everything: purge_everything === true ? true : undefined };
  const chosen = Object.entries(modes).filter(([, v]) => v !== undefined);
  if (chosen.length !== 1) {
    return errorResult('Error: pass exactly one of urls, tags or purge_everything (everything for purge_cache). Nothing was purged.');
  }
  return api.post('/api/purge', Object.fromEntries(chosen), { auth: 'purge' });
}

/** Build an absolute CDN URL for display (the API call itself goes through the client). */
function cdnUrl(path, params) {
  const url = new URL(path, api.BASE_URL);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }
  return url.toString();
}

/**
 * Register the delivery tools (`transform_image`, `cache_purge`,
 * `purge_cache`, `stream_playlist`, `pipeline_ingest`) on the given MCP
 * server.
 *
 * @param {{ tool: Function }} server - The MCP server instance.
 * @returns {void}
 */
export function registerDeliveryTools(server) {
  registerTransformTool(server);
  registerPurgeTools(server);
  registerMediaTools(server);
}

function registerTransformTool(server) {
  server.tool(
    'transform_image',
    'Check an image transform and return its /api/transform URL (resize, format conversion, blur, sharpen). The image is not downloaded. The URL needs an AccessKey/AccountKey header or a signed-in session to fetch. Rate limited.',
    {
      url: z.string().describe('Relative asset path (e.g., "/akande/v1/logos/akande.svg")'),
      w: z.number().int().min(1).max(8192).optional().describe('Width in pixels'),
      h: z.number().int().min(1).max(8192).optional().describe('Height in pixels'),
      fit: z.enum(['cover', 'contain', 'fill', 'inside', 'outside']).optional(),
      format: z.enum(['auto', 'webp', 'avif', 'png', 'jpeg']).optional(),
      q: z.number().int().min(1).max(100).optional().describe('Quality (1-100)'),
      blur: z.number().int().min(1).max(250).optional(),
      sharpen: z.number().int().min(1).max(10).optional(),
      gravity: z.enum([
        'center', 'north', 'south', 'east', 'west',
        'northeast', 'northwest', 'southeast', 'southwest',
        'face', 'auto',
      ]).optional(),
    },
    ...op(READ, async (params) => {
      const res = await api.get('/api/transform', { auth: 'access', params });
      return {
        ok: res.ok,
        status: res.status,
        data: {
          transform_url: cdnUrl('/api/transform', params),
          status: res.status,
          ok: res.ok,
          content_type: res.data?.contentType || null,
        },
      };
    })
  );
}

function registerPurgeTools(server) {
  server.tool(
    'cache_purge',
    'Purge the Cloudflare CDN cache by specific URLs, surrogate tags, or everything. Rate limited to 100/day. Pass exactly one of urls, tags, or purge_everything. Needs CLOUDCDN_PURGE_KEY.',
    {
      urls: z.array(z.string()).max(30).optional().describe('Array of full URLs to purge (must start with https://cloudcdn.pro/)'),
      tags: z.array(z.string()).max(30).optional().describe('Array of cache tags to purge (alphanumeric with hyphens)'),
      purge_everything: z.boolean().optional().describe('Set true to purge ALL cached content'),
    },
    ...op(PURGE, async (args) => purge(args))
  );

  server.tool(
    'purge_cache',
    'Deprecated alias of cache_purge (same code path); use cache_purge. Pass exactly one of urls, tags, or everything: true. Needs CLOUDCDN_PURGE_KEY.',
    {
      urls: z.array(z.string().url()).max(30).optional().describe('Specific URLs to purge (max 30)'),
      tags: z.array(z.string().min(1).max(128)).max(30).optional().describe('Cache-Tag values to purge (max 30)'),
      everything: z.boolean().optional().describe('Purge the entire zone'),
    },
    ...op(PURGE, async ({ urls, tags, everything }) => purge({ urls, tags, purge_everything: everything }))
  );
}

function registerMediaTools(server) {
  server.tool(
    'stream_playlist',
    'Check and return the HLS master playlist URL for a stock video (`/api/stream?video=<name>`), ready for an HLS-compatible player. Unknown names come back as an error listing the available videos.',
    {
      video: z.string().min(1).max(64).describe('Stock video name (e.g. "nature", "mount_fuji", "black")'),
    },
    ...op(READ, async ({ video }) => {
      const res = await api.get('/api/stream', { params: { video } });
      if (!res.ok) return res;
      return {
        ok: true,
        status: res.status,
        data: { playlist_url: cdnUrl('/api/stream', { video }), content_type: res.data.contentType },
      };
    })
  );

  server.tool(
    'pipeline_ingest',
    'Scaffold a full zone from a single SVG upload. Creates logos, icons, favicon, and directory structure in a single atomic commit. An SVG with active content (scripts, event handlers) is refused with HTTP 415.',
    {
      mode: z.enum(['client', 'stock']).describe('"client" creates a full zone scaffold, "stock" uploads to shared library'),
      name: z.string().optional().describe('Zone name (required for client mode)'),
      svg: z.string().describe('Base64-encoded SVG content'),
      generateFavicon: z.boolean().default(true).optional(),
      generateIcons: z.boolean().default(true).optional(),
      generateBanners: z.boolean().default(true).optional(),
    },
    ...op(CREATE, async (params) => api.post('/api/pipeline', params, { auth: 'account' }))
  );
}
