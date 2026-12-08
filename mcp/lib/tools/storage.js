// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Storage-plane MCP tools — read/write the Bunny.net-compatible object store
 * that backs CloudCDN.
 *
 * Auth: the storage API accepts only the storage key (STORAGE_KEY) in the
 * `AccessKey` header, for reads as well as writes; the read-only
 * ACCESS_KEY is refused there. Set CLOUDCDN_STORAGE_KEY.
 *
 * Content policy: uploads (PUT /api/storage/{path}, POST
 * /api/storage/batch) are refused with HTTP 415 for a disallowed file type
 * or an SVG with active content; the result is an isError carrying the
 * server's Message.
 *
 * @module @sebastienrousseau/cloudcdn-mcp/lib/tools/storage
 */

import { z } from 'zod';
import * as api from '../api-client.js';
import { DELETE, READ, UPDATE, op } from '../tool-kit.js';

const CONTENT_POLICY = 'Allowed: raster images, passive SVG (no scripts or active content), woff/woff2/ttf/otf, mp4, m3u8 and md. '
  + 'HTML, JS, XML, PDF, JSON and TXT are refused with HTTP 415, as is a Content-Type that does not match the extension.';

/**
 * Register the storage tools (`storage_list`, `storage_upload`,
 * `storage_delete`, `storage_batch_upload`) on the given MCP server.
 *
 * @param {{ tool: Function }} server - The MCP server instance.
 * @returns {void}
 */
export function registerStorageTools(server) {
  server.tool(
    'storage_list',
    'List files and subdirectories at a storage path. Returns Bunny.net-compatible file entries with names, sizes, and timestamps. Needs CLOUDCDN_STORAGE_KEY.',
    { path: z.string().describe('Directory path to list (e.g., "clients/akande/v1/logos/")') },
    ...op(READ, async ({ path }) => api.get(`/api/storage/${api.encodePath(path)}`, { auth: 'storage' }))
  );

  server.tool(
    'storage_upload',
    `Upload a file to the CDN. The file is committed via Git and deployed to 300+ edge locations in ~60-90 seconds. ${CONTENT_POLICY} Needs CLOUDCDN_STORAGE_KEY.`,
    {
      path: z.string().describe('Destination path (e.g., "clients/akande/v1/logos/logo.svg")'),
      content_base64: z.string().describe('File content encoded as base64'),
      checksum: z.string().optional().describe('Optional SHA-256 hex checksum for integrity verification'),
    },
    ...op(UPDATE, async ({ path, content_base64, checksum }) => {
      const target = `/api/storage/${api.encodePath(path)}`;
      const body = Uint8Array.from(atob(content_base64), c => c.charCodeAt(0));
      const headers = checksum ? { Checksum: checksum } : {};
      return api.put(target, body, { auth: 'storage', headers });
    })
  );

  server.tool(
    'storage_delete',
    'Delete a file from the CDN. Removes it from the repository and initiates an edge cache purge. Needs CLOUDCDN_STORAGE_KEY.',
    { path: z.string().describe('File path to delete (e.g., "clients/akande/v1/logos/old.svg")') },
    ...op(DELETE, async ({ path }) => api.del(`/api/storage/${api.encodePath(path)}`, { auth: 'storage' }))
  );

  server.tool(
    'storage_batch_upload',
    `Upload up to 50 files in a single atomic Git commit. More efficient than individual uploads for multiple assets. ${CONTENT_POLICY} Needs CLOUDCDN_STORAGE_KEY.`,
    {
      files: z.array(z.object({
        path: z.string().describe('Destination path for this file'),
        content: z.string().describe('Base64-encoded file content'),
        encoding: z.enum(['base64']).default('base64'),
      })).max(50).describe('Array of file objects to upload'),
    },
    ...op(UPDATE, async ({ files }) => api.post('/api/storage/batch', { files }, { auth: 'storage' }))
  );
}
