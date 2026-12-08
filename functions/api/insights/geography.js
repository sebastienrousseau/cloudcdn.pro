// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Insights — Requests by country.
 * GET /api/insights/geography?days=7&zone=akande
 */
import { CORS_JSON_CACHED_300 } from '../_shared.js';
import { countriesSql, queryScoped, num } from '../_analytics_sql.js';
import { insightsResponse, insightsOptions } from './_insights.js';

export async function onRequestGet(context) {
  return insightsResponse(context, {
    cacheHeaders: CORS_JSON_CACHED_300,
    build: async ({ env, scope }) => {
      const rows = await queryScoped(env, scope, countriesSql(scope));
      return {
        Period: { Days: scope.days },
        Countries: rows.filter((r) => r.country).map((r) => ({ CountryCode: r.country, Requests: num(r.requests) })),
        DateFetched: new Date().toISOString(),
      };
    },
  });
}

export const onRequestOptions = insightsOptions;
