# CloudCDN: API Reference

## Base URL
```
https://cloudcdn.pro
```

## Asset URL Format
```
https://cloudcdn.pro/{project}/images/{category}/{filename}.{format}
```

Example:
```
https://cloudcdn.pro/akande/images/banners/banner-akande.webp
```

## Image transformation API

`GET /api/transform?url={path}&{options}` resizes and converts an asset on the fly through Cloudflare image resizing. `url` is a path on this site (for example `/project/images/logo.png`); absolute URLs are rejected.

**Authentication:** required. Send a signed-in `__Host-cdn_session` cookie, or an `AccountKey` or `AccessKey` header. Anonymous requests get `401 unauthenticated`. Requests with a Referer from another site get `403 hotlink_blocked`.

**Limits:** 50,000 transforms per month for the whole service, and 60 per minute, 1,000 per hour and 5,000 per day per IP. Public pages should use the pre-generated responsive WebP files instead.

### Resize
| Parameter | Type | Description | Example |
|-----------|------|-------------|---------|
| `w` | integer | Width in pixels (1-8192) | `?w=800` |
| `h` | integer | Height in pixels (1-8192) | `?h=600` |
| `fit` | string | Resize behavior | `?fit=cover` |

**Fit modes:**
- `cover`: Resize to fill dimensions, crop excess (default)
- `contain`: Resize to fit within dimensions, preserve aspect ratio
- `fill`: Stretch to exact dimensions (ignores aspect ratio)
- `inside`: Resize to fit, never enlarge
- `outside`: Resize to cover, never shrink

### Format Conversion
| Parameter | Type | Description | Example |
|-----------|------|-------------|---------|
| `format` | string | Output format | `?format=auto` |
| `q` | integer | Quality (1-100) | `?q=80` |

**Format values:**
- `auto`: Let Cloudflare choose the format from the browser `Accept` header
- `webp`: Force WebP output
- `avif`: Force AVIF output
- `png`: Force PNG output
- `jpeg`: Force JPEG output

### Effects
| Parameter | Type | Description | Example |
|-----------|------|-------------|---------|
| `blur` | integer | Gaussian blur (1-250) | `?blur=20` |
| `sharpen` | integer | Sharpen (1-10) | `?sharpen=3` |
| `gravity` | string | Crop anchor point | `?gravity=face` |

**Gravity values:** `center`, `north`, `south`, `east`, `west`, `northeast`, `northwest`, `southeast`, `southwest`, `face`, `auto`.

### Chaining Parameters
Combine multiple parameters with `&`:
```
https://cloudcdn.pro/api/transform?url=/project/image.png&w=400&h=300&fit=cover&format=auto&q=75&sharpen=2
```

### LQIP (Low Quality Image Placeholder)
Generate a tiny blurred placeholder for progressive loading:
```
https://cloudcdn.pro/api/transform?url=/project/image.png&w=40&blur=50&q=20
```
This produces a ~500 byte placeholder that can be inlined as a base64 data URI.

## Asset Manifest

### GET /manifest.json
Returns a JSON array of all assets in the CDN.

**Response:**
```json
[
  {
    "name": "banner-akande.webp",
    "path": "akande/images/banners/banner-akande.webp",
    "project": "akande",
    "category": "banners",
    "format": "webp",
    "size": 10850
  }
]
```

**Fields:**
| Field | Type | Description |
|-------|------|-------------|
| `name` | string | Filename |
| `path` | string | Full path relative to CDN root |
| `project` | string | Project directory name |
| `category` | string | Subdirectory category (banners, icons, logos, etc.) |
| `format` | string | File extension (png, webp, avif, svg, ico) |
| `size` | integer | File size in bytes |

**Caching:** `max-age=60` with `stale-while-revalidate=300`, CORS enabled.

## HTTP Headers

### Asset Responses
```
Cache-Control: public, max-age=31536000, immutable
Access-Control-Allow-Origin: *
Content-Type: image/webp
```

### Error Responses
| Status | Meaning |
|--------|---------|
| `200` | Success |
| `304` | Not Modified (conditional request) |
| `404` | Asset not found |
| `401` | Authentication required (for example `/api/transform`) |
| `429` | Rate limit exceeded |

API errors (`/api/*`) are RFC 9457 Problem Details, sent as
`application/problem+json` with `type`, `title`, `status`, `detail` and
`instance`. `instance` holds the trace id, the same value as the
`X-Request-ID` header; quote it when reporting a problem. The older
`error`, `HttpCode` and `Message` members are still included;
`HttpCode` and `Message` are deprecated and will be removed no earlier
than 2027-12-08.

## Cache purging

`POST /api/purge` purges URLs under `https://cloudcdn.pro/`, cache tags, or everything. Authenticate with a purge key in the `x-api-key` header, or a bearer token with the `purge:write` scope.

```bash
curl -X POST "https://cloudcdn.pro/api/purge" \
  -H "x-api-key: {purge_key}" \
  -H "Content-Type: application/json" \
  -d '{"urls":["https://cloudcdn.pro/project/image.webp"]}'
```

Up to 30 URLs or tags per request, and 100 purges per day.

## Rate Limits
These are technical limits of the hosted service. There are no paid plans or tiers.

| Endpoint | Limit |
|----------|-------|
| Asset delivery | No per-user limit (Cloudflare edge) |
| Manifest.json | No per-user limit (60-second cache) |
| Concierge chat | 1,000 queries/month for the whole service, 10/minute per IP |
| Image transforms | 50,000/month for the whole service; 60/minute, 1,000/hour, 5,000/day per IP |
| Cache purge | 100/day |

## SDKs & Integration

### HTML (Responsive with format fallback)
```html
<picture>
  <source srcset="https://cloudcdn.pro/p/img/logo.avif" type="image/avif">
  <source srcset="https://cloudcdn.pro/p/img/logo.webp" type="image/webp">
  <img src="https://cloudcdn.pro/p/img/logo.png" alt="Logo" width="200" height="200" loading="lazy">
</picture>
```

### React
```jsx
function CdnImage({ project, path, alt, width, height, ...props }) {
  const base = `https://cloudcdn.pro/${project}/${path}`;
  return (
    <picture>
      <source srcSet={`${base.replace(/\.\w+$/, '.avif')}`} type="image/avif" />
      <source srcSet={`${base.replace(/\.\w+$/, '.webp')}`} type="image/webp" />
      <img src={base} alt={alt} width={width} height={height} loading="lazy" {...props} />
    </picture>
  );
}
```

### Next.js
```jsx
// next.config.js
module.exports = {
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'cloudcdn.pro' }],
  },
};

// Component
import Image from 'next/image';
<Image src="https://cloudcdn.pro/project/images/logo.webp" alt="Logo" width={200} height={200} />
```

### CSS
```css
.hero {
  background-image: url('https://cloudcdn.pro/project/images/banners/hero.webp');
  background-image: image-set(
    url('https://cloudcdn.pro/project/images/banners/hero.avif') type('image/avif'),
    url('https://cloudcdn.pro/project/images/banners/hero.webp') type('image/webp')
  );
}
```

### Markdown
```markdown
![Logo](https://cloudcdn.pro/project/images/logos/logo.webp)
```
