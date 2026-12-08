<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Observability

CloudCDN emits one Workers Analytics Engine data point per instrumented request via `recordMetric()` in `functions/api/_shared.js`. The dataset is `cloudcdn_analytics`, bound on production as `env.METRICS`.

This doc covers (1) the schema you're querying, (2) ready-to-run SQL patterns, and (3) where it slots into the rest of the observability surface (deep health checks, audit log, rate-limit headers).

## Schema

The middleware calls `recordMetric(env, { tenant, endpoint, status, source, durationMs, traceId, country, bytes })` once per request. Each call produces:

| Column | Source | Meaning |
| :--- | :--- | :--- |
| `index1` | `tenant` | Who the request counts for: the project slug of a served asset (from its `Cache-Tag`, so only deployed projects appear), else `api` or `site`. The sampling key, and the account dimension `/api/insights/*` filters on |
| `blob1` | `endpoint` | Path requested, e.g. `/api/search`, `/akande/v1/logos/logo.svg` |
| `blob2` | `status` | HTTP response code (string-encoded) |
| `blob3` | `source` | The response's `X-Mode` (for example `ai`, `cached`, `curated`), empty for most routes |
| `blob4` | `traceId` | The W3C trace id: the `X-Request-ID` header and a problem's `instance` |
| `blob5` | `country` | `request.cf.country` (ISO 3166-1 alpha-2) |
| `blob6` | `kind` | `request` for these rows. Other rows share the dataset: `csp` reports and the spend rows `_quota.js` writes (`index1` = account id, `blob1` = kind, `double1` = USD) |
| `double1` | `durationMs` | Edge handler duration; useful for percentiles |
| `double2` | `bytes` | Response `Content-Length` (0 when streamed without one) |
| `timestamp` | auto | UTC write time |
| `_sample_interval` | auto | WAE sampling factor; multiply aggregations by it for accurate totals |

Three rules to remember when querying:

1. **Always weight aggregations** by `_sample_interval`. Use `sum(_sample_interval)`, `sumWeighted` or `quantileWeighted`; raw `count()`/`sum()` under-report once WAE samples.
2. **Filter `blob6 = 'request'`** to count requests only.
3. **Filter by `index1`** (or by `timestamp`) before grouping. Indexed columns are read-cheap; everything else is a table scan.

Rows written before v0.0.33 have the path in `index1` and no `blob6`, so request queries start counting at that release. The dataset keeps 92 days.

## How the API reads it

`functions/api/_analytics_sql.js` runs these queries through the SQL API (`POST /accounts/{account_id}/analytics_engine/sql`) with `CLOUDFLARE_ACCOUNT_ID` and an `ANALYTICS_API_TOKEN` that has only **Account Analytics: Read** (`SECRETS.md`). `/api/insights/*`, `/api/core/statistics` and `GET /api/analytics` answer 503 when those are unset and 502 when a query fails. An account API key with `insights:read` sees only its own zones: the query carries `index1 IN (<the account's zone slugs>)`.

## Ready-to-run queries

All queries target the `cloudcdn_analytics` dataset. Run them via `wrangler analytics-engine sql "<query>"` or the Cloudflare dashboard's WAE explorer.

### Request volume by endpoint (last hour)

```sql
SELECT
  blob1 AS endpoint,
  sum(_sample_interval) AS requests
FROM cloudcdn_analytics
WHERE blob6 = 'request' AND timestamp > NOW() - INTERVAL '1' HOUR
GROUP BY endpoint
ORDER BY requests DESC
LIMIT 50
```

### Requests and bytes per tenant (last 7 days)

```sql
SELECT
  index1 AS tenant,
  sum(_sample_interval) AS requests,
  sum(_sample_interval * double2) AS bytes
FROM cloudcdn_analytics
WHERE blob6 = 'request' AND timestamp > NOW() - INTERVAL '7' DAY
GROUP BY tenant
ORDER BY requests DESC
```

### Latency percentiles per endpoint (last hour)

```sql
SELECT
  blob1 AS endpoint,
  quantileWeighted(0.50)(double1, _sample_interval) AS p50_ms,
  quantileWeighted(0.95)(double1, _sample_interval) AS p95_ms,
  quantileWeighted(0.99)(double1, _sample_interval) AS p99_ms,
  sum(_sample_interval) AS requests
FROM cloudcdn_analytics
WHERE blob6 = 'request' AND timestamp > NOW() - INTERVAL '1' HOUR
GROUP BY endpoint
HAVING requests > 100
ORDER BY p95_ms DESC
LIMIT 20
```

`HAVING requests > 100` filters out cold endpoints where one outlier dominates the percentile.

### Error rate by endpoint (last hour)

```sql
SELECT
  blob1 AS endpoint,
  sumIf(_sample_interval, toInt32(blob2) >= 400) AS errors,
  sum(_sample_interval) AS total,
  sumIf(_sample_interval, toInt32(blob2) >= 400) / sum(_sample_interval) * 100 AS error_pct
FROM cloudcdn_analytics
WHERE blob6 = 'request' AND timestamp > NOW() - INTERVAL '1' HOUR
GROUP BY endpoint
HAVING total > 50
ORDER BY error_pct DESC
LIMIT 20
```

### Status-code distribution (last 24h)

```sql
SELECT
  blob2 AS status,
  sum(_sample_interval) AS requests
FROM cloudcdn_analytics
WHERE blob6 = 'request' AND timestamp > NOW() - INTERVAL '24' HOUR
GROUP BY status
ORDER BY requests DESC
```

### Cache vs AI vs static traffic mix (last hour)

```sql
SELECT
  blob3 AS source,
  sum(_sample_interval) AS requests,
  quantileWeighted(0.95)(double1, _sample_interval) AS p95_ms
FROM cloudcdn_analytics
WHERE blob6 = 'request' AND timestamp > NOW() - INTERVAL '1' HOUR
GROUP BY source
ORDER BY requests DESC
```

### Drill into one request by trace ID

```sql
SELECT
  timestamp,
  blob1 AS endpoint,
  blob2 AS status,
  double1 AS duration_ms
FROM cloudcdn_analytics
WHERE blob4 = 'paste-trace-id-here' AND blob6 = 'request'
ORDER BY timestamp
LIMIT 100
```

The trace ID is the same string returned in the `X-Request-ID` response header on every API call, so the path from "user reports slow request" → "WAE row for that exact request" is one paste away.

### Bursty endpoints (5-minute windows over the last hour)

```sql
SELECT
  toStartOfInterval(timestamp, INTERVAL '5' MINUTE) AS bucket,
  blob1 AS endpoint,
  sum(_sample_interval) AS requests
FROM cloudcdn_analytics
WHERE blob6 = 'request' AND timestamp > NOW() - INTERVAL '1' HOUR
GROUP BY bucket, endpoint
HAVING requests > 200
ORDER BY bucket DESC, requests DESC
```

Useful for spotting traffic spikes that might be tripping rate limits.

## Where this fits in the rest of the platform

WAE is the *sampled high-volume* layer. Two complementary signals:

| Source | Cardinality | Latency to query | Use when… |
| :--- | :--- | :--- | :--- |
| **`/api/health?deep=1`** | One snapshot | Real-time | Operator paging — "is anything broken right now" |
| **WAE (`cloudcdn_analytics`)** | Every request, sampled | ~30 s lag | Trends, percentiles, per-endpoint slicing |
| **Audit log (KV, `audit:<date>`)** | Mutations only (token/webhook/zone) | Real-time | "Who did what" forensic trail |
| **Worker exception logs (`wrangler tail`)** | Failures only | Real-time | Live debugging — 1101 / uncaught exceptions |

Rate-limit headers (`X-RateLimit-Limit`, `X-RateLimit-Remaining`) are returned per response on every gated endpoint, so clients can shape their request pacing without ever needing to query WAE.

## Adding new metric dimensions

`recordMetric()` accepts a fixed shape today (`endpoint`, `status`, `source`, `durationMs`, `traceId`). To add another column:

1. Extend the destructured signature in `functions/api/_shared.js#recordMetric`.
2. Add the new value to the next free slot: `blobs[N]` for strings (capacity: 20 blobs), `doubles[N]` for numbers (capacity: 20 doubles). `indexes[0]` is taken by the tenant and is the sampling key, so never put an unbounded value such as a raw path in it.
3. Update this doc's schema table.
4. The WAE write path is forward-compatible: older rows just have null for the new slot, so deploying the change is zero-downtime.

Avoid putting user-identifying values in `blobs`/`indexes` — WAE retains data for 92 days and is queryable by anyone with the account API token. Trace IDs are safe (server-generated UUIDs); IPs and bearer-token prefixes are not.
