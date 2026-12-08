// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

/**
 * Insights — Per-asset request analytics.
 *
 * GET /api/insights/asset?path=clients/akande/v1/logos/logo.svg&days=7
 *
 * Auth: AccountKey, AccessKey, or an API key with insights:read (an
 * account key sees only paths of its own zones).
 *
 * One Analytics Engine query, grouped by UTC day and status, answers
 * "how is THIS asset performing": requests per day and its error
 * responses by status. The path matches with or without a leading slash.
 */
import { errorResponse, CORS_JSON } from '../_shared.js';
import { DATASET, requestWhere, queryScoped, sqlString, num, utcDates } from '../_analytics_sql.js';
import { insightsResponse, insightsOptions } from './_insights.js';

const DISALLOWED = ['\0', '..', '//', "'", '\\'];

export function pathProblem(path) {
  if (!path) {
    return errorResponse(400, 'MissingPath', 'The "path" query parameter is required. Provide the asset path you want analytics for (e.g. ?path=clients/acme/v1/logos/logo.svg).');
  }
  if (path.length > 2048) return errorResponse(400, 'PathTooLong', 'Path exceeds the 2048-character maximum.');
  if (DISALLOWED.some((s) => path.includes(s))) {
    return errorResponse(400, 'InvalidPath', 'Path contains disallowed sequences. Use a clean asset path without traversal, empty segments, quotes or backslashes.');
  }
  return null;
}

export function assetSql(scope, path) {
  const candidates = path.startsWith('/') ? [path, path.slice(1)] : ['/' + path, path];
  const match = `blob1 IN (${candidates.map(sqlString).join(', ')})`;
  return `SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, blob2 AS status, SUM(_sample_interval) AS requests FROM ${DATASET} ${requestWhere(scope, [match])} GROUP BY day, status`;
}

function addRow(day, row) {
  const n = num(row.requests);
  day.Requests += n;
  if (parseInt(row.status, 10) >= 400) day.Errors[row.status] = (day.Errors[row.status] || 0) + n;
}

export function shapeAsset(rows, dates) {
  const days = new Map(dates.map((d) => [d, { Date: d, Requests: 0, Errors: {} }]));
  for (const row of rows) {
    const day = days.get(String(row.day).slice(0, 10));
    if (day) addRow(day, row);
  }
  const daily = [...days.values()];
  const errors = {};
  for (const day of daily) {
    for (const [status, n] of Object.entries(day.Errors)) errors[status] = (errors[status] || 0) + n;
  }
  return { daily, errors, total: daily.reduce((s, d) => s + d.Requests, 0) };
}

export async function onRequestGet(context) {
  return insightsResponse(context, {
    cacheHeaders: CORS_JSON,
    build: async ({ env, url, scope }) => {
      const path = url.searchParams.get('path') || '';
      const problem = pathProblem(path);
      if (problem) return problem;
      const shaped = shapeAsset(await queryScoped(env, scope, assetSql(scope, path)), utcDates(scope.days));
      return {
        Path: path,
        Period: { Days: scope.days },
        TotalRequests: shaped.total,
        Errors: shaped.errors,
        Daily: shaped.daily,
        DateFetched: new Date().toISOString(),
      };
    },
  });
}

export const onRequestOptions = insightsOptions;
