# CloudCDN limits

These are technical limits set in the code of the hosted service at cloudcdn.pro. They are not plan quotas: CloudCDN has no paid plans. A self-hosted copy can change them.

## File limits

| Limit | Value |
|-------|-------|
| Maximum file size (CDN delivery) | 25 MB |
| Maximum file size (Git repository) | No hard limit (GitHub LFS available) |
| Supported image formats | PNG, JPEG, WebP, AVIF, SVG, ICO |
| Supported video formats | MP4 (≤25 MB) |
| Maximum filename length | 255 characters |
| URL case sensitivity | Yes, paths are case-sensitive |

## Bandwidth

There is no bandwidth quota and no overage charge. Delivery runs on Cloudflare's network under the maintainer's Cloudflare account.

## Deployment limits

| Limit | Value |
|-------|-------|
| Maximum files per deployment | 20,000 |
| Maximum deployment size | No hard cap (incremental uploads) |
| Concurrent deployments | 1 (queued if overlapping) |
| Deploy frequency | No limit (triggered on every push to main) |

## Image transformation API (`/api/transform`)

The endpoint requires authentication (a `__Host-cdn_session` cookie, or an `AccountKey` or `AccessKey` header). Anonymous requests get `401`.

| Limit | Value |
|-------|-------|
| Monthly transforms (whole service, shared) | 50,000 |
| Per IP | 60 per minute, 1,000 per hour, 5,000 per day |
| Max output dimensions | 8192 x 8192 px |
| Quality parameter | 1-100 |
| Blur radius | 1-250 |
| Output formats | auto, webp, avif, png, jpeg |

## API and rate limits

| Endpoint | Limit |
|----------|-------|
| Asset delivery | No per-user limit (Cloudflare edge) |
| manifest.json | No per-user limit (60-second edge cache) |
| Concierge chat API | 1,000 queries per month for the whole service, 10 per minute per IP |
| Cache purge API | 100 purges per day, 30 URLs or tags per request |

## Storage

There is no storage quota. The practical limit is GitHub's repository size guidance (ideally under 5 GB, with GitHub LFS for larger files).

## Auto-conversion

| Limit | Value |
|-------|-------|
| Formats generated per upload | 2 (WebP + AVIF) |
| Max concurrent conversions (CI) | Based on the GitHub Actions runner |
| Conversion timeout | 6 hours (GitHub Actions limit) |

## Concierge AI

| Limit | Value |
|-------|-------|
| Monthly queries | 1,000 (whole service) |
| Per IP | 10 per minute |
| Session queries (client-side) | 100 |
| Message length | 1,000 characters |
| Response max tokens | 512 |

## What happens at limits

- **Concierge monthly limit reached:** the API returns `429 limit_reached` until the next month.
- **Concierge per-IP limit reached:** the API returns `429 rate_limited`; try again in a minute.
- **Transform monthly limit reached:** the API returns `429 limit_reached`.
- **Transform per-IP limit reached:** the API returns `429` with a `Retry-After` header.
- **Purge daily limit reached:** the API returns `429` until the next day.
- **File too large:** files over 25 MB are excluded from the CDN but remain in Git.
