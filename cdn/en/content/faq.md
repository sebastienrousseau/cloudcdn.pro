# CloudCDN: Frequently Asked Questions

## Getting Started

### What is CloudCDN?
CloudCDN is a Git-native image CDN. Push images to a GitHub repo, and they're automatically optimized (WebP + AVIF) and served globally from Cloudflare's 300+ edge locations with sub-100ms latency.

### How is CloudCDN different from Cloudinary or Imgix?
CloudCDN uses a Git-native workflow: no dashboard uploads, no SDKs. You `git push` and your assets are live. It is open source and self-hostable, while Cloudinary and Imgix are commercial hosted services.

### Does CloudCDN cost anything?
No. CloudCDN has no paid plans, no tiers, no trial and no billing. The code is open source under Apache-2.0 OR MIT, and you can run your own copy on your own Cloudflare account. The hosted service at cloudcdn.pro has no paid plans and no service-level agreement.

### Do I need to install anything?
No. You only need Git (2.34+) and an SSH key for signed commits. No Node.js, no package managers, no build tools. The CI/CD pipeline handles all image optimization server-side.

## File Formats

### What file formats are supported?
Upload: PNG, JPEG, SVG, ICO, WebP. The pipeline auto-generates WebP and AVIF variants for all PNG and JPEG uploads. SVG and ICO files are served as-is.

### What quality settings are used for auto-conversion?
WebP: quality 80 (near-lossless, ~60% smaller than PNG). AVIF: quality 65 (high efficiency, ~70% smaller than PNG). These are optimized for the best balance of visual quality and file size.

### Can I override the quality settings?
The image transformation API (`/api/transform`) accepts `q=1` to `q=100`. It requires authentication; see the next section.

### What about JPEG XL?
As of 2026, JPEG XL is behind a flag in Chrome and Firefox, with partial Safari support. We'll add JPEG XL auto-conversion once browser support reaches >80%. Currently, AVIF provides better compression at wider compatibility (93%+ browser support).

### What's the maximum file size?
25 MB per file for CDN delivery. Files over 25 MB remain in the Git repository but are excluded from the edge deployment. For reference, a high-quality 4K PNG is typically 5-15 MB.

## Performance

### How fast is asset delivery?
Median TTFB under 50ms in North America and Europe, under 100ms globally. Assets are served with immutable cache headers (1-year max-age), so repeat visits are served directly from the browser cache.

### How does caching work?
All assets are served with `Cache-Control: public, max-age=31536000, immutable`. Browsers and CDN edges cache files for one year. To update an asset, change the filename (e.g., `logo-v2.webp`): this is the standard cache-busting approach.

### What is the cache hit ratio?
Production assets typically see >95% cache hit ratio. The manifest.json file is cached for 60 seconds (with stale-while-revalidate) to stay fresh. The dashboard is never cached.

### Can I purge the cache manually?
Changing the filename is the normal way to publish a new version. The purge API (`POST /api/purge`) takes a purge key or a token with the `purge:write` scope, accepts up to 30 URLs or tags per request, and is limited to 100 purges per day.

## Image transformation API

### How does the transformation API work?
Call `/api/transform` with the asset's path in `url` and the options as query parameters:
```
https://cloudcdn.pro/api/transform?url=/project/image.png&w=800&h=600&fit=cover&format=auto&q=80
```
The endpoint requires authentication: a signed-in `__Host-cdn_session` cookie, or an `AccountKey` or `AccessKey` header. Anonymous requests get `401`. Requests with a Referer from another site get `403`. Limits: 50,000 transforms per month for the whole service, and 60 per minute, 1,000 per hour and 5,000 per day per IP.

Public pages should use the pre-generated responsive WebP files instead.

### What parameters are available?
- `w`: Width in pixels (e.g., `?w=400`)
- `h`: Height in pixels (e.g., `?h=300`)
- `fit`: Resize mode: `cover`, `contain`, `fill`, `inside`, `outside`
- `format`: Output format: `auto` (best for browser), `webp`, `avif`, `png`, `jpeg`
- `q`: Quality: 1-100 (default varies by format)
- `blur`: Gaussian blur: 1-250 (e.g., `?blur=20` for LQIP placeholder)
- `sharpen`: Sharpening: 1-10
- `gravity`: Crop anchor: `center`, `north`, `south`, `east`, `west`, `northeast`, `northwest`, `southeast`, `southwest`, `face`, `auto`

### Does CloudCDN support automatic format negotiation?
On `/api/transform`, `format=auto` (or no `format`) lets Cloudflare pick the output format from the browser's `Accept` header. Plain asset URLs do not negotiate: request the `.avif` or `.webp` file directly, or use a `<picture>` element.

## Setup & Workflow

### How do I upload assets?
```bash
git clone git@github.com:sebastienrousseau/cloudcdn.pro.git
cp my-logo.png cloudcdn.pro/my-project/images/logos/
cd cloudcdn.pro
git add my-project/
git commit -S -m "add my-project logo"
git push origin main
```
Within 1-2 minutes, your asset is live at `https://cloudcdn.pro/my-project/images/logos/my-logo.webp`. Pushing to `main` needs write access to the repository; other contributors open a pull request.

### Can I use a custom domain?
The hosted service has no self-serve custom-domain feature. Zone onboarding records a `<slug>.cdn.cloudcdn.pro` hostname and marks it as not live until edge routing ships. If you self-host, you can attach your own domain to your own Cloudflare Pages project.

### Does it work on macOS, Linux, and WSL2?
Yes. All platforms with Git and SSH. See the Setup Guide for platform-specific instructions including SSH key generation and Git signing configuration.

## Security

### Are signed commits mandatory?
Yes. All pushes to the main branch require signed commits (SSH Ed25519 or GPG). This ensures every asset change is cryptographically verified. See the Security Guide for setup.

### Is my data secure?
Assets are served over HTTPS (minimum TLS 1.2, TLS 1.3 enabled). The origin repository is on GitHub with branch protection and signed commits. The zone is on Cloudflare's Free plan, which includes Cloudflare's DDoS protection.

## Billing

### Is there billing, a trial or a bandwidth quota?
No. There are no paid plans, no trial, no bandwidth quota and no overage charges. The limits that exist are technical rate limits; see the Limits page.

### How do I get support?
Open a GitHub issue: <https://github.com/sebastienrousseau/cloudcdn.pro/issues>. There is no paid or priority support.

## Data handling

### What personal data does CloudCDN process?
Delivery records the path, status and country of each request in Cloudflare Analytics Engine. Rate limits use short-lived counters keyed by IP. The account system stores email, session IP address and user agent in Cloudflare D1, and the audit log keeps IP address and user agent for 90 days. See the Data handling and security page for details.

### Where is data stored?
Asset files are stored in the GitHub repository and cached at Cloudflare's edge locations worldwide. Account and audit data is stored in Cloudflare D1 and Workers KV. There are no data-residency options.
