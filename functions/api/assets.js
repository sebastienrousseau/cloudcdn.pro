// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Assets API — Paginated, filterable asset catalog.
 *
 * GET /api/assets?project=akande&format=svg&q=banner&page=1&per_page=50&sort=name&order=asc
 *
 * Performance targets:
 *   - 50K req/s via isolate-scoped manifest cache (parsed once, reused ~30s)
 *   - < 2ms TTFB via streaming JSON (headers sent before body is built)
 *   - Constant memory via generator-based item yielding
 */

import { getManifest, authenticateRead, streamJsonArray, extractParams, checkRateLimit, errorResponse, rateLimitHeaders, headFromGet } from './_shared.js';
import { authenticateWithScope } from './tokens.js';
import { ownedSlugs, filterOwnedAssets } from './_tenancy.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'AccessKey, Content-Type',
  'Content-Type': 'application/json',
};

const DEFAULT_PER_PAGE = 50;
const MAX_PER_PAGE = 200;

function applyFilters(manifest, { project, category, format, query }) {
  let assets = manifest;
  if (project) assets = assets.filter(a => a.project === project);
  if (category) assets = assets.filter(a => a.category === category);
  if (format) assets = assets.filter(a => a.format === format);
  if (query) assets = assets.filter(a => a.name.toLowerCase().includes(query) || a.path.toLowerCase().includes(query));
  return assets;
}

function parseListParams(url) {
  const params = extractParams(url);
  return {
    project: params.get('project') || null,
    category: params.get('category') || null,
    format: params.get('format') || null,
    query: params.get('q')?.trim().toLowerCase() || null,
    page: Math.max(parseInt(params.get('page') || '1', 10), 1),
    perPage: Math.min(Math.max(parseInt(params.get('per_page') || String(DEFAULT_PER_PAGE), 10), 1), MAX_PER_PAGE),
    sort: params.get('sort') || 'name',
    order: params.get('order') === 'desc' ? 'desc' : 'asc',
  };
}

// One collator per isolate: localeCompare() builds one per call, which
// dominates sorting a manifest of thousands of entries.
const COLLATOR = new Intl.Collator('en');

function comparator(sort, order) {
  const asc = sort === 'size'
    ? (a, b) => a.size - b.size
    : sort === 'project'
    ? (a, b) => COLLATOR.compare(a.project, b.project)
    : (a, b) => COLLATOR.compare(a.name, b.name);
  return order === 'desc' ? (a, b) => asc(b, a) : asc;
}

export async function onRequestGet(context) {
  const { request, env } = context;

  const principal = await authenticateWithScope(request, env, 'assets:read', () => authenticateRead(request, env));
  if (!principal) {
    return new Response(JSON.stringify({ HttpCode: 401, Message: 'Authentication required. Provide a valid API key in the request header. Use "AccessKey" for storage and asset operations, "AccountKey" for zone management, or a scoped Bearer token with "assets:read".' }), { status: 401, headers: CORS });
  }

  // Rate limit: 1000 req/minute per IP
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const rl = await checkRateLimit(env, `rl:assets:${ip}`, 1000, 60);
  if (!rl.allowed) {
    return errorResponse(429, 'TooManyRequests', 'Rate limit exceeded for assets endpoint. Maximum 1000 requests per minute per IP address. Wait before retrying.', { retryAfter: '60', limit: rl.limit });
  }

  const { project, category, format, query, page, perPage, sort, order } = parseListParams(request.url);

  // Cached manifest — parsed once per isolate, reused for ~30s
  let manifest;
  try {
    manifest = await getManifest(env, request.url);
  } catch {
    return new Response(JSON.stringify({ HttpCode: 503, Message: 'The asset manifest could not be loaded from the edge cache. This may indicate a deployment is in progress. Retry the request in a few seconds or check the system status.' }), { status: 503, headers: CORS });
  }

  // Account principals only ever see their own zone slugs.
  const visible = filterOwnedAssets(manifest, await ownedSlugs(env, principal));
  const assets = applyFilters(visible, { project, category, format, query });

  // Sort a copy: with no filter, `assets` is the isolate-wide cached
  // manifest, and sorting it in place reorders it for every reader.
  const sorted = [...assets].sort(comparator(sort, order));

  // Paginate
  const totalItems = sorted.length;
  const totalPages = Math.max(Math.ceil(totalItems / perPage), 1);
  const start = (page - 1) * perPage;
  const pageItems = sorted.slice(start, start + perPage);

  // Stream response — TTFB < 2ms, constant memory
  return streamJsonArray({
    envelope: {
      Pagination: { Page: page, PerPage: perPage, TotalItems: totalItems, TotalPages: totalPages },
      Filters: { Project: project, Category: category, Format: format, Query: query },
      DateFetched: new Date().toISOString(),
    },
    arrayKey: 'Data',
    items: pageItems,
    headers: rateLimitHeaders(rl),
  });
}

export const onRequestHead = headFromGet(onRequestGet);

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { ...CORS, 'Access-Control-Max-Age': '86400' } });
}
