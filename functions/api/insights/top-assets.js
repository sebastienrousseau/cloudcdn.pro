// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Insights — Most requested assets.
 * GET /api/insights/top-assets?days=7&limit=20&zone=akande
 */
import { CORS_JSON_CACHED_300 } from '../_shared.js';
import { topPathsSql, queryScoped, num } from '../_analytics_sql.js';
import { insightsResponse, insightsOptions } from './_insights.js';

function readLimit(url) {
  const n = parseInt(url.searchParams.get('limit') || '20', 10);
  return Math.min(Math.max(Number.isFinite(n) ? n : 20, 1), 100);
}

export async function onRequestGet(context) {
  return insightsResponse(context, {
    cacheHeaders: CORS_JSON_CACHED_300,
    build: async ({ env, url, scope }) => {
      const rows = await queryScoped(env, scope, topPathsSql(scope, readLimit(url)));
      return {
        Period: { Days: scope.days },
        Assets: rows.map((r) => ({ Path: r.path, Requests: num(r.requests) })),
        DateFetched: new Date().toISOString(),
      };
    },
  });
}

export const onRequestOptions = insightsOptions;
