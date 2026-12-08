// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Insights — Summary statistics.
 * GET /api/insights/summary?days=7&zone=akande
 *
 * Totals from Analytics Engine (one query, grouped by country). The edge
 * does not see Cloudflare's cache result for these requests, so
 * CacheHitRate stays "N/A".
 */
import { formatBytes, CORS_JSON_CACHED_60 } from '../_shared.js';
import { countriesSql, queryScoped, num } from '../_analytics_sql.js';
import { insightsResponse, insightsOptions } from './_insights.js';

export function summarise(rows) {
  let requests = 0, bytes = 0, countries = 0;
  for (const row of rows) {
    requests += num(row.requests);
    bytes += num(row.bytes);
    if (row.country) countries++;
  }
  return { requests, bytes, countries };
}

export async function onRequestGet(context) {
  return insightsResponse(context, {
    cacheHeaders: CORS_JSON_CACHED_60,
    build: async ({ env, scope }) => {
      const t = summarise(await queryScoped(env, scope, countriesSql(scope)));
      return {
        Period: { Days: scope.days, Zone: scope.zone || 'all' },
        TotalRequests: t.requests,
        TotalBandwidth: formatBytes(t.bytes),
        TotalBandwidthBytes: t.bytes,
        CacheHitRate: 'N/A',
        UniqueCountries: t.countries,
        DateFetched: new Date().toISOString(),
      };
    },
  });
}

export const onRequestOptions = insightsOptions;
