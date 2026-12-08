// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Insights — Error responses by status code, with each code's top paths.
 * GET /api/insights/errors?days=7&zone=akande
 *
 * Two queries: exact totals per status, and the most frequent
 * (status, path) pairs for the TopPaths lists.
 */
import { CORS_JSON_CACHED_60 } from '../_shared.js';
import { DATASET, requestWhere, queryScoped, num } from '../_analytics_sql.js';
import { insightsResponse, insightsOptions } from './_insights.js';

const ERRORS_ONLY = ["blob2 >= '400'"];
const PATH_ROWS = 500;

export function errorsSql(scope) {
  return {
    totals: `SELECT blob2 AS status, SUM(_sample_interval) AS requests FROM ${DATASET} ${requestWhere(scope, ERRORS_ONLY)} GROUP BY status ORDER BY requests DESC`,
    paths: `SELECT blob2 AS status, blob1 AS path, SUM(_sample_interval) AS requests FROM ${DATASET} ${requestWhere(scope, ERRORS_ONLY)} GROUP BY status, path ORDER BY requests DESC LIMIT ${PATH_ROWS}`,
  };
}

export function shapeErrors(totals, paths) {
  const byStatus = new Map();
  for (const row of paths) {
    const list = byStatus.get(row.status) || [];
    if (list.length < 10) list.push({ Path: row.path, Count: num(row.requests) });
    byStatus.set(row.status, list);
  }
  return totals.map((row) => ({
    StatusCode: parseInt(row.status, 10),
    Count: num(row.requests),
    TopPaths: byStatus.get(row.status) || [],
  }));
}

export async function onRequestGet(context) {
  return insightsResponse(context, {
    cacheHeaders: CORS_JSON_CACHED_60,
    build: async ({ env, scope }) => {
      const sql = errorsSql(scope);
      const [totals, paths] = await Promise.all([queryScoped(env, scope, sql.totals), queryScoped(env, scope, sql.paths)]);
      const errors = shapeErrors(totals, paths);
      return {
        Period: { Days: scope.days },
        Errors: errors,
        Note: errors.length === 0 ? 'No error responses in this period.' : undefined,
        DateFetched: new Date().toISOString(),
      };
    },
  });
}

export const onRequestOptions = insightsOptions;
