<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Benchmarks & SLO Thresholds

Reproducible local measurements and live edge service-level objectives (SLOs) enforced in `cloudcdn.pro`.

---

## Live edge SLO gates (`scripts/tests/load.k6.js`)

`.github/workflows/edge-load-smoke.yml` runs a post-deploy and daily `k6` probe (`2` VUs for `10s` after cache warm-up) against `https://cloudcdn.pro`, enforcing four blocking thresholds defined in `scripts/tests/load.k6.js`:

| Metric | Enforced threshold | Workload |
| :--- | ---: | :--- |
| `edge_ttfb` | `p(95) < 200 ms` | Cached static tenant SVG/PNG assets with immutable 1-year `Cache-Control` |
| `http_req_duration` | `p(95) < 500 ms` | Combined end-to-end request duration across static + API probes |
| `api_ttfb` | `p(95) < 750 ms` | Dynamic Workers API endpoints (`/api/auto`, `/api/transform`, `/api/search`) |
| `errors` | `rate < 0.01` (`< 1%`) | Unexpected HTTP status codes or failed response assertions |

### Reproducing the load test locally

Start a local Pages runtime first so you never hit production accidentally (the script enforces a two-variable seatbelt before touching `cloudcdn.pro`):

```bash
npm run build:public && npx wrangler pages dev public --port 8788
k6 run --vus 10 --duration 10s scripts/tests/load.k6.js
```

---

## Local build and verification timings

Measured locally on Apple Silicon (macOS, Node.js `v22`, npm `11`) against the repository's committed 3,775-asset corpus:

| Operation | Command | Observed result |
| :--- | :--- | ---: |
| Asset manifest + TypeScript path codegen (3,775 assets) | `npm run build:manifest` | `~195 ms` |
| Root unit & integration suite (96 files, 3,843 tests) | `npm test` | `~4.7 s` |
| MCP server test suite (15 files, 150 tests) | `npm --prefix mcp test` | `~1.1 s` |

Re-run any row directly on your machine:

```bash
time npm run build:manifest
npm test
npm --prefix mcp test
```
