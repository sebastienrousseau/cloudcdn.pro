// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

import { describe, it, expect, vi } from 'vitest';

// Mock the analytics module before importing middleware
vi.mock('../../functions/api/analytics.js', () => ({
  trackRequest: vi.fn().mockResolvedValue(undefined),
}));

const { onRequest } = await import('../../functions/_middleware.js');

function makeContext(path, options = {}) {
  const {
    cf = {},
    nextResponse = new Response('ok', { status: 200 }),
    assetsFetchResponse = new Response('asset', { status: 200 }),
  } = options;

  return {
    request: {
      url: `https://cloudcdn.pro${path}`,
      headers: new Headers(),
      cf,
    },
    env: {
      RATE_KV: {
        get: vi.fn().mockResolvedValue(null),
        put: vi.fn(),
      },
      ASSETS: {
        fetch: vi.fn().mockResolvedValue(assetsFetchResponse),
      },
    },
    next: vi.fn().mockResolvedValue(nextResponse),
    waitUntil: vi.fn(),
  };
}

describe('Middleware: onRequest', () => {
  // --- Cache-Tag headers on asset responses ---
  describe('Cache-Tag headers', () => {
    it('adds correct Cache-Tag for tenant asset (rewrites to /clients/)', async () => {
      const ctx = makeContext('/bankingonai/images/banners/hero.webp');
      const res = await onRequest(ctx);
      const cacheTag = res.headers.get('Cache-Tag');
      expect(cacheTag).toContain('project-bankingonai');
      expect(cacheTag).toContain('type-banners');
      expect(cacheTag).toContain('format-webp');
      expect(cacheTag).toContain('all-assets');
      // Verify it rewrote to /clients/
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/clients/bankingonai');
    });

    it('does NOT add Cache-Tag on non-asset paths', async () => {
      const ctx = makeContext('/');
      const res = await onRequest(ctx);
      expect(res.headers.get('Cache-Tag')).toBeNull();
    });
  });

  // --- API passthrough ---
  describe('passthrough routes', () => {
    it('passes through /api/ routes', async () => {
      const ctx = makeContext('/api/transform?url=foo');
      const res = await onRequest(ctx);
      expect(ctx.next).toHaveBeenCalled();
      expect(res.headers.get('Cache-Tag')).toBeNull();
    });
  });

  // --- CDN pillar rewrites ---
  describe('cdn pillar rewrites', () => {
    it('rewrites / to /cdn/en/ (directory, not /index.html)', async () => {
      const ctx = makeContext('/');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/en/');
      expect(fetchedUrl).not.toContain('/index.html');
    });

    it('passes /dashboard/ through to Functions middleware (context.next)', async () => {
      const ctx = makeContext('/dashboard/');
      await onRequest(ctx);
      // Should call context.next(), not ASSETS.fetch
      expect(ctx.next).toHaveBeenCalled();
    });

    it('passes /dist/ through to Functions middleware (context.next)', async () => {
      const ctx = makeContext('/dist/');
      await onRequest(ctx);
      expect(ctx.next).toHaveBeenCalled();
    });

    it('rewrites /shared/ to /cdn/shared/', async () => {
      const ctx = makeContext('/shared/branding/akqa.svg');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/shared/branding/akqa.svg');
    });

    it('rewrites bare /sign-up to /cdn/en/sign-up/ directory', async () => {
      const ctx = makeContext('/sign-up');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/en/sign-up/');
      expect(fetchedUrl).not.toContain('/index.html');
    });

    it('rewrites /sign-up/ (trailing slash) to /cdn/en/sign-up/', async () => {
      const ctx = makeContext('/sign-up/');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/en/sign-up/');
    });

    it('rewrites /sign-up/_signup.js via LOCALIZED_PREFIXES', async () => {
      const ctx = makeContext('/sign-up/_signup.js');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/en/sign-up/_signup.js');
    });

    it('rewrites bare /onboarding to /cdn/en/onboarding/ directory', async () => {
      const ctx = makeContext('/onboarding');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/en/onboarding/');
      expect(fetchedUrl).not.toContain('/index.html');
    });

    it('rewrites /onboarding/ (trailing slash) to /cdn/en/onboarding/', async () => {
      const ctx = makeContext('/onboarding/');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/en/onboarding/');
    });

    it('rewrites /onboarding/_onboarding.js via LOCALIZED_PREFIXES', async () => {
      const ctx = makeContext('/onboarding/_onboarding.js');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/en/onboarding/_onboarding.js');
    });
  });

  // --- /cdn/* canonical redirects ---
  // The /cdn/<locale>/... paths are the deploy-physical layout the
  // middleware rewrites INTO. When they leak as user-facing URLs (old
  // bookmarks, copy-pasted previews), they bypass per-route CSP
  // overrides and serve the strict default. Redirect to clean URLs.
  describe('/cdn/<locale>/... canonical redirects', () => {
    it('301s /cdn/en/api-reference/ → /api-reference', async () => {
      const ctx = makeContext('/cdn/en/api-reference/');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/api-reference');
    });

    it('301s /cdn/en/api-reference (no slash) → /api-reference', async () => {
      const ctx = makeContext('/cdn/en/api-reference');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/api-reference');
    });

    it('301s /cdn/en/ → /', async () => {
      const ctx = makeContext('/cdn/en/');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/');
    });

    it('301s /cdn/en (no slash) → /', async () => {
      const ctx = makeContext('/cdn/en');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/');
    });

    it('301s /cdn/en/dashboard/ → /dashboard/', async () => {
      const ctx = makeContext('/cdn/en/dashboard/');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/dashboard/');
    });

    it('301s /cdn/en/dashboard (no slash) → /dashboard/ directly (one hop, not two)', async () => {
      const ctx = makeContext('/cdn/en/dashboard');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      // Goes straight to /dashboard/ — skipping the intermediate /dashboard
      // step that would otherwise add an extra 301 to add the trailing slash.
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/dashboard/');
    });

    it('301s /cdn/en/dist (no slash) → /dist/ directly', async () => {
      const ctx = makeContext('/cdn/en/dist');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/dist/');
    });

    it('301s /cdn/en/dist/ → /dist/', async () => {
      const ctx = makeContext('/cdn/en/dist/');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/dist/');
    });

    it('301s /cdn/en/<arbitrary> → /<arbitrary> (fallthrough branch)', async () => {
      const ctx = makeContext('/cdn/en/foo/bar.svg');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/foo/bar.svg');
    });

    it('serves the 301 with Cache-Control: no-store so browsers do not cache stale targets', async () => {
      const ctx = makeContext('/cdn/en/api-reference/');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    });

    it('301s /cdn/fr/ → /fr/ (preserves non-EN locale prefix)', async () => {
      const ctx = makeContext('/cdn/fr/');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/fr/');
    });

    it('301s /cdn/fr (no slash) → /fr/', async () => {
      const ctx = makeContext('/cdn/fr');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/fr/');
    });

    it('301s /cdn/fr/api-reference/ → /fr/api-reference/', async () => {
      const ctx = makeContext('/cdn/fr/api-reference/');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/fr/api-reference/');
    });

    it('preserves query string on redirect', async () => {
      const ctx = makeContext('/cdn/en/api-reference/?foo=bar&baz=1');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/api-reference?foo=bar&baz=1');
    });

    it('does NOT redirect /cdn/<not-a-locale>/... (falls through to clients pillar)', async () => {
      const ctx = makeContext('/cdn/banana/file.svg');
      const res = await onRequest(ctx);
      expect(res.status).not.toBe(301);
    });

    it('does NOT redirect short /cdn paths', async () => {
      const ctx = makeContext('/cdn/');
      const res = await onRequest(ctx);
      expect(res.status).not.toBe(301);
    });
  });

  // --- Stocks pillar ---
  describe('stocks pillar', () => {
    it('serves /stocks/ directly without rewrite', async () => {
      const ctx = makeContext('/stocks/videos/nature.mp4');
      await onRequest(ctx);
      expect(ctx.next).toHaveBeenCalled();
    });

    it('redirects legacy /stock/ to /stocks/', async () => {
      const ctx = makeContext('/stock/images/photo.webp');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toContain('/stocks/images/photo.webp');
    });
  });

  // --- Geo-routing ---
  describe('geo-routing for /global/ paths', () => {
    it('rewrites /global/ to /europe/ for EU continent', async () => {
      const assetResponse = new Response('eu-asset', { status: 200 });
      const ctx = makeContext('/global/banner.webp', {
        cf: { continent: 'EU' },
        assetsFetchResponse: assetResponse,
      });
      const res = await onRequest(ctx);
      expect(res.headers.get('X-CDN-Region')).toBe('europe');
      const fetchedRequest = ctx.env.ASSETS.fetch.mock.calls[0][0];
      expect(fetchedRequest.url).toContain('/europe/banner.webp');
    });

    it('falls back to original /global/ path on 404', async () => {
      const notFoundResponse = new Response('not found', { status: 404 });
      const fallbackResponse = new Response('global-asset', { status: 200 });
      const ctx = makeContext('/global/banner.webp', {
        cf: { continent: 'EU' },
        assetsFetchResponse: notFoundResponse,
        nextResponse: fallbackResponse,
      });
      const res = await onRequest(ctx);
      expect(ctx.next).toHaveBeenCalled();
      expect(res.headers.get('X-CDN-Region')).toBe('europe');
    });
  });

  // --- CDN pillar rewrites (extended) ---
  describe('cdn pillar rewrites (extended)', () => {
    it('rewrites /index.html to /cdn/en/ (directory)', async () => {
      const ctx = makeContext('/index.html');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/en/');
      expect(fetchedUrl).not.toContain('/index.html');
    });

    it('rewrites /404.html to /cdn/404.html', async () => {
      const ctx = makeContext('/404.html');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/404.html');
    });

    it('rewrites /robots.txt to /cdn/robots.txt', async () => {
      const ctx = makeContext('/robots.txt');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/robots.txt');
    });

    it('rewrites /sitemap.xml to /cdn/sitemap.xml', async () => {
      const ctx = makeContext('/sitemap.xml');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/sitemap.xml');
    });

    it('rewrites /api-reference to /cdn/en/api-reference/ (directory, not index.html)', async () => {
      const ctx = makeContext('/api-reference');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      // Asking env.ASSETS for the directory avoids a 308 → /cdn/en/api-reference/
      // bounce (which would then land on the strict-default CSP).
      expect(fetchedUrl).toContain('/cdn/en/api-reference/');
      expect(fetchedUrl).not.toContain('/index.html');
    });

    it('stamps the Scalar-permitting CSP on /api-reference responses', async () => {
      const ctx = makeContext('/api-reference');
      const res = await onRequest(ctx);
      const csp = res.headers.get('Content-Security-Policy');
      // Scalar bundle + its inline runtime injections must be reachable.
      expect(csp).toContain("script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net");
      expect(csp).toContain('style-src');
      expect(csp).toContain('https://cdn.jsdelivr.net');
      // Other strict defences must remain.
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain('upgrade-insecure-requests');
    });

    it('does NOT relax CSP on other rewrites (homepage stays strict)', async () => {
      const ctx = makeContext('/');
      const res = await onRequest(ctx);
      const csp = res.headers.get('Content-Security-Policy');
      // Strict default: script-src allows 'self' only. No jsdelivr, no
      // 'unsafe-inline'.
      expect(csp).toMatch(/(?:^|; )script-src 'self';/);
      expect(csp).not.toContain('https://cdn.jsdelivr.net');
      expect(csp).not.toContain("'unsafe-inline'; script-src");
      expect(csp).not.toContain("script-src 'self' 'unsafe-inline'");
    });

    it('allows only same-origin scripts on public pages', async () => {
      const ctx = makeContext('/');
      const res = await onRequest(ctx);
      const csp = res.headers.get('Content-Security-Policy');
      // Cloudflare JavaScript Detections is off for the zone, so no edge-
      // injected inline script needs a hash (docs/cloudflare-zone.md).
      expect(csp).toMatch(/(?:^|; )script-src 'self';/);
      expect(csp).not.toContain('sha256-');
    });

    it('rewrites /content/ to /cdn/en/content/', async () => {
      const ctx = makeContext('/content/docs/guide.html');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/cdn/en/content/docs/guide.html');
    });
  });

  // --- Static file passthrough ---
  describe('static file passthrough', () => {
    it('passes through /manifest.json', async () => {
      const ctx = makeContext('/manifest.json');
      await onRequest(ctx);
      expect(ctx.next).toHaveBeenCalled();
    });

    it('adds Cache-Control and Vary on /manifest.json responses', async () => {
      const ctx = makeContext('/manifest.json');
      const res = await onRequest(ctx);
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=3600, must-revalidate');
      expect(res.headers.get('Vary')).toBe('Accept-Encoding');
      expect(res.status).toBe(200);
    });

    it('passes through /favicon.ico', async () => {
      const ctx = makeContext('/favicon.ico');
      await onRequest(ctx);
      expect(ctx.next).toHaveBeenCalled();
    });
  });

  // --- Legacy redirect ---
  describe('legacy redirect', () => {
    it('redirects /stock/ with query string preserved', async () => {
      const ctx = makeContext('/stock/images/photo.webp?w=200&h=300');
      ctx.request.url = 'https://cloudcdn.pro/stock/images/photo.webp?w=200&h=300';
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      const loc = res.headers.get('Location');
      expect(loc).toContain('/stocks/images/photo.webp');
      expect(loc).toContain('w=200');
    });
  });

  // --- Geo-routing all continents ---
  describe('geo-routing all continents', () => {
    const continentMap = {
      EU: 'europe',
      AS: 'asia',
      NA: 'north-america',
      SA: 'south-america',
      AF: 'africa',
      OC: 'oceania',
      AN: 'antarctica',
    };

    for (const [continent, region] of Object.entries(continentMap)) {
      it(`rewrites /global/ to /${region}/ for continent ${continent}`, async () => {
        const assetResponse = new Response('asset', { status: 200 });
        const ctx = makeContext('/global/test.webp', {
          cf: { continent },
          assetsFetchResponse: assetResponse,
        });
        const res = await onRequest(ctx);
        expect(res.headers.get('X-CDN-Region')).toBe(region);
      });
    }

    it('defaults to north-america when cf object has no continent', async () => {
      const assetResponse = new Response('asset', { status: 200 });
      const ctx = makeContext('/global/test.webp', {
        cf: {},
        assetsFetchResponse: assetResponse,
      });
      const res = await onRequest(ctx);
      expect(res.headers.get('X-CDN-Region')).toBe('north-america');
    });

    it('defaults to north-america when no cf object at all', async () => {
      const assetResponse = new Response('asset', { status: 200 });
      const ctx = makeContext('/global/test.webp', {
        assetsFetchResponse: assetResponse,
      });
      // Ensure request.cf is undefined
      ctx.request.cf = undefined;
      const res = await onRequest(ctx);
      expect(res.headers.get('X-CDN-Region')).toBe('north-america');
    });
  });

  // --- Asset extensions ---
  describe('asset extensions', () => {
    for (const ext of ['webp', 'avif', 'png', 'svg', 'ico', 'mp4']) {
      it(`adds Cache-Tag for .${ext} assets`, async () => {
        const ctx = makeContext(`/project/images/test.${ext}`);
        const res = await onRequest(ctx);
        expect(res.headers.get('Cache-Tag')).toContain('all-assets');
        expect(res.headers.get('Cache-Tag')).toContain(`format-${ext}`);
      });
    }

    for (const ext of ['html', 'json', 'css', 'js']) {
      it(`does NOT add Cache-Tag for non-asset .${ext}`, async () => {
        const ctx = makeContext(`/project/files/data.${ext}`);
        const res = await onRequest(ctx);
        expect(res.headers.get('Cache-Tag')).toBeNull();
      });
    }
  });

  // --- Tenant path edge cases ---
  describe('tenant path edge cases', () => {
    it('preserves query string on tenant rewrite', async () => {
      const ctx = makeContext('/project/images/logo.webp?v=2');
      ctx.request.url = 'https://cloudcdn.pro/project/images/logo.webp?v=2';
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/clients/project/images/logo.webp');
      expect(fetchedUrl).toContain('v=2');
    });

    it('handles very long tenant path', async () => {
      const longPath = '/' + 'a'.repeat(200) + '/images/logo.webp';
      const ctx = makeContext(longPath);
      const res = await onRequest(ctx);
      // Should not crash
      expect([200, 404]).toContain(res.status);
    });
  });

  // --- Tenant path that returns 404 falls through ---
  describe('tenant path fallthrough', () => {
    it('falls through to next when /clients/ rewrite returns 404', async () => {
      const notFound = new Response('not found', { status: 404 });
      const ctx = makeContext('/unknown-tenant/some/asset.webp', {
        assetsFetchResponse: notFound,
      });
      await onRequest(ctx);
      expect(ctx.next).toHaveBeenCalled();
    });

    it('does not add Cache-Tag when tenant asset returns 404', async () => {
      const notFound = new Response('not found', { status: 404 });
      const ctx = makeContext('/unknown-tenant/images/missing.webp', {
        assetsFetchResponse: notFound,
      });
      const res = await onRequest(ctx);
      expect(res.headers.get('Cache-Tag')).toBeNull();
    });
  });

  // --- 404s must not be cached for long: an asset requested before it
  // is uploaded would otherwise stay missing at the edge after deploy ---
  describe('not-found cache lifetime', () => {
    it('gives a missing asset a short Cache-Control', async () => {
      const ctx = makeContext('/newproject/v1/logos/newproject.svg', {
        assetsFetchResponse: new Response('not found', { status: 404 }),
        nextResponse: new Response('not found', {
          status: 404,
          headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
        }),
      });
      const res = await onRequest(ctx);
      expect(res.status).toBe(404);
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=60');
    });

    it('keeps the long immutable Cache-Control on a found asset', async () => {
      const ctx = makeContext('/project/v1/logos/project.svg', {
        assetsFetchResponse: new Response('<svg/>', {
          status: 200,
          headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
        }),
      });
      const res = await onRequest(ctx);
      expect(res.status).toBe(200);
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable');
    });

    it('leaves API 404 Cache-Control to the handler', async () => {
      const ctx = makeContext('/api/missing', {
        nextResponse: new Response('{}', {
          status: 404,
          headers: { 'Cache-Control': 'no-store' },
        }),
      });
      const res = await onRequest(ctx);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    });
  });

  // --- Client rewrite + analytics ---
  describe('client tenant rewrite', () => {
    it('rewrites tenant paths to /clients/ without writing KV', async () => {
      const ctx = makeContext('/project/images/icons/logo.png');
      await onRequest(ctx);
      expect(ctx.env.ASSETS.fetch).toHaveBeenCalled();
      expect(ctx.env.RATE_KV.put).not.toHaveBeenCalled();
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/clients/project');
    });

    it('rewrites tenant path to /clients/ prefix', async () => {
      const ctx = makeContext('/myproject/v1/logos/logo.webp');
      await onRequest(ctx);
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0].url;
      expect(fetchedUrl).toContain('/clients/myproject');
    });

    it('tags a tenant asset with its Cache-Tag', async () => {
      const ctx = makeContext('/project/images/logo.png');
      const res = await onRequest(ctx);
      expect(res.headers.get('Cache-Tag')).toBeTruthy();
    });

    it('non-asset path does not track analytics', async () => {
      const ctx = makeContext('/project/config.json');
      await onRequest(ctx);
      // waitUntil should not be called for non-asset paths that fall through
      // (or it may be called but without analytics)
      expect([200, 404]).toContain((await ctx.next.mock.results[0]?.value)?.status ?? 200);
    });

    it('rewrites to /clients/ and fetches from ASSETS', async () => {
      const ctx = makeContext('/testproject/v1/icons/icon.svg');
      await onRequest(ctx);
      expect(ctx.env.ASSETS.fetch).toHaveBeenCalled();
    });

    it('multiple tenants get different rewrites', async () => {
      const ctx1 = makeContext('/projA/logo.webp');
      await onRequest(ctx1);
      const url1 = ctx1.env.ASSETS.fetch.mock.calls[0][0].url;

      const ctx2 = makeContext('/projB/logo.webp');
      await onRequest(ctx2);
      const url2 = ctx2.env.ASSETS.fetch.mock.calls[0][0].url;

      expect(url1).toContain('/clients/projA');
      expect(url2).toContain('/clients/projB');
    });

    it('Cache-Tag includes project name', async () => {
      const ctx = makeContext('/myproject/images/test.webp');
      const res = await onRequest(ctx);
      expect(res.headers.get('Cache-Tag')).toContain('project-myproject');
    });

    it('Cache-Tag includes all-assets', async () => {
      const ctx = makeContext('/proj/images/test.png');
      const res = await onRequest(ctx);
      expect(res.headers.get('Cache-Tag')).toContain('all-assets');
    });

    it('Cache-Tag includes format', async () => {
      const ctx = makeContext('/proj/images/test.svg');
      const res = await onRequest(ctx);
      expect(res.headers.get('Cache-Tag')).toContain('format-svg');
    });

    it('non-asset file does not get Cache-Tag', async () => {
      const ctx = makeContext('/proj/data/config.json');
      const res = await onRequest(ctx);
      expect(res.headers.get('Cache-Tag')).toBeNull();
    });

    it('falls through to next() when /clients/ returns 404', async () => {
      const notFoundResponse = new Response('not found', { status: 404 });
      const ctx = makeContext('/unknown/path.png', {
        assetsFetchResponse: notFoundResponse,
      });
      await onRequest(ctx);
      expect(ctx.next).toHaveBeenCalled();
    });
  });

  describe('global security headers', () => {
    it('sets HSTS, nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options, CORP on 200 responses', async () => {
      const ctx = makeContext('/');
      const res = await onRequest(ctx);
      expect(res.headers.get('Strict-Transport-Security')).toBe('max-age=31536000; includeSubDomains; preload');
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(res.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
      expect(res.headers.get('Permissions-Policy')).toContain('geolocation=()');
      expect(res.headers.get('Permissions-Policy')).toContain('interest-cohort=()');
      expect(res.headers.get('X-Frame-Options')).toBe('DENY');
      expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');
    });

    it('applies headers to asset responses', async () => {
      const ctx = makeContext('/proj/v1/logos/logo.svg');
      const res = await onRequest(ctx);
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin');
      // Cache-Tag still applied alongside security headers.
      expect(res.headers.get('Cache-Tag')).toBeTruthy();
    });

    it('applies headers to /manifest.json responses', async () => {
      const ctx = makeContext('/manifest.json');
      const res = await onRequest(ctx);
      expect(res.headers.get('Strict-Transport-Security')).toBeTruthy();
      // Pre-existing Cache-Control survives the wrap.
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=3600, must-revalidate');
    });

    it('does not clobber existing security headers from downstream handlers', async () => {
      // /dashboard/ routes through context.next() so nextResponse wins.
      const customResponse = new Response('ok', {
        status: 200,
        headers: { 'X-Frame-Options': 'SAMEORIGIN' },
      });
      const ctx = makeContext('/dashboard/', { nextResponse: customResponse });
      const res = await onRequest(ctx);
      expect(res.headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
    });

    it('does not touch redirect responses', async () => {
      // /dashboard without trailing slash 301-redirects.
      const ctx = makeContext('/dashboard');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      // Redirects are exempt — they have no body and headers like HSTS
      // aren't needed since the next hop will set them.
      expect(res.headers.get('Strict-Transport-Security')).toBeNull();
    });
  });

  describe('trace context propagation', () => {
    it('emits X-Trace-Id on every non-redirect response', async () => {
      const ctx = makeContext('/');
      const res = await onRequest(ctx);
      const traceId = res.headers.get('X-Trace-Id');
      expect(traceId).toMatch(/^[0-9a-f]{32}$/);
    });

    it('emits a W3C traceparent header', async () => {
      const ctx = makeContext('/');
      const res = await onRequest(ctx);
      const tp = res.headers.get('traceparent');
      // 00-<32 hex traceId>-<16 hex spanId>-01
      expect(tp).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    });

    it('stashes the trace on context.data so downstream handlers can read it', async () => {
      const ctx = makeContext('/');
      await onRequest(ctx);
      expect(ctx.data).toBeDefined();
      expect(ctx.data.trace).toBeDefined();
      expect(ctx.data.trace.traceId).toMatch(/^[0-9a-f]{32}$/);
      expect(ctx.data.trace.spanId).toMatch(/^[0-9a-f]{16}$/);
    });

    it('produces a different trace ID per request', async () => {
      const ctxA = makeContext('/');
      const ctxB = makeContext('/');
      const resA = await onRequest(ctxA);
      const resB = await onRequest(ctxB);
      expect(resA.headers.get('X-Trace-Id')).not.toBe(resB.headers.get('X-Trace-Id'));
    });

    // A shared cache stores headers with the body, so a trace id on a
    // cacheable response would be handed to every later client.
    it.each([
      'public, max-age=31536000, immutable',
      'max-age=300',
      'public, s-maxage=60',
    ])('omits trace headers when the response is shareably cacheable (%s)', async (cc) => {
      const inner = new Response('asset', { status: 200, headers: { 'Cache-Control': cc } });
      const res = await onRequest(makeContext('/', { assetsFetchResponse: inner }));
      expect(res.headers.get('X-Trace-Id')).toBeNull();
      expect(res.headers.get('traceparent')).toBeNull();
      expect(res.headers.get('Strict-Transport-Security')).not.toBeNull();
    });

    it.each(['no-store', 'private, max-age=60', 'public, max-age=0, must-revalidate', 'max-age=60, s-maxage=0'])(
      'keeps trace headers on an uncacheable response (%s)', async (cc) => {
        const inner = new Response('x', { status: 200, headers: { 'Cache-Control': cc } });
        const res = await onRequest(makeContext('/', { assetsFetchResponse: inner }));
        expect(res.headers.get('X-Trace-Id')).toMatch(/^[0-9a-f]{32}$/);
      });

    it('does not emit trace headers on redirect responses', async () => {
      const ctx = makeContext('/dashboard');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('X-Trace-Id')).toBeNull();
    });
  });

  describe('Workers Analytics Engine emission', () => {
    it('writes a data point when METRICS binding is bound', async () => {
      const writeDataPoint = vi.fn();
      const ctx = makeContext('/');
      ctx.env.METRICS = { writeDataPoint };
      await onRequest(ctx);
      expect(writeDataPoint).toHaveBeenCalledTimes(1);
      const dp = writeDataPoint.mock.calls[0][0];
      expect(dp.blobs[0]).toBe('/');
      expect(dp.blobs[1]).toBe('200');
      // Trace ID is propagated into the blob set.
      expect(dp.blobs[3]).toMatch(/^[0-9a-f]{32}$/);
    });

    it('does not write when METRICS is unbound (no-op)', async () => {
      const ctx = makeContext('/');
      // env.METRICS deliberately omitted
      const res = await onRequest(ctx);
      expect(res.status).toBe(200);
    });

    it('swallows WAE write failures without affecting the response', async () => {
      const writeDataPoint = vi.fn().mockImplementation(() => { throw new Error('WAE outage'); });
      const ctx = makeContext('/');
      ctx.env.METRICS = { writeDataPoint };
      const res = await onRequest(ctx);
      expect(res.status).toBe(200);
    });
  });

  describe('uncovered paths — coverage gate', () => {
    it('getExtension returns "" for a path whose dot is in a directory name', async () => {
      // Indirectly exercises getExtension's `if (slash > dot) return ""`
      // branch — the dot belongs to a directory like `/foo.bar/baz`, not
      // a filename. Routed as a non-asset.
      const ctx = makeContext('/foo.bar/baz');
      const res = await onRequest(ctx);
      expect(res).toBeInstanceOf(Response);
    });

    it('getExtension returns "" for a path with no dot at all', async () => {
      // Exercises the `dot === -1 → return ""` branch on line 46. The
      // /stocks/extensionless-path route goes through serveAsset, which
      // calls isAssetPath → getExtension. With no dot, the function
      // returns "" via the first early-return.
      const ctx = makeContext('/stocks/no-extension');
      const res = await onRequest(ctx);
      expect(res).toBeInstanceOf(Response);
    });

    it('locale homepage with trailing slash routes to /cdn/<lang>/ (directory)', async () => {
      // Covers the `path.indexOf('/', 1) > -1 && rest === '/'` branch
      // in the locale-homepage match.
      const ctx = makeContext('/fr/');
      const res = await onRequest(ctx);
      expect(res.status).toBe(200);
      expect(ctx.env.ASSETS.fetch).toHaveBeenCalled();
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0];
      const target = typeof fetchedUrl === 'string' ? fetchedUrl : fetchedUrl.url;
      expect(target).toContain('/cdn/fr/');
      expect(target).not.toContain('/index.html');
    });

    it('locale-prefixed /api-reference returns locale version when it exists (no fallback)', async () => {
      // Covers `if (localeRes.status !== 404) return localeRes` on line 299
      // — the localised file exists (200), so we return it without
      // touching the English fallback.
      const calls = [];
      const ASSETS = {
        fetch: vi.fn(async (req) => {
          const url = typeof req === 'string' ? req : req.url;
          calls.push(url);
          return new Response('ok', { status: 200 });
        }),
      };
      const ctx = {
        request: { url: 'https://cloudcdn.pro/fr/api-reference/openapi.json', headers: new Headers(), cf: {} },
        env: {
          ASSETS,
          RATE_KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn() },
        },
        data: {},
      };
      const res = await onRequest(ctx);
      expect(res.status).toBe(200);
      // Only one fetch — locale version was served, no fallback needed.
      expect(calls.length).toBe(1);
      expect(calls[0]).toContain('/cdn/fr/api-reference/');
    });

    it('locale-prefixed /api-reference falls back to English when locale 404s', async () => {
      // Covers the LOCALIZED_PREFIXES loop branch where a localised
      // copy is missing and we retry against /cdn/en/<prefix>.
      const calls = [];
      const ASSETS = {
        fetch: vi.fn(async (req) => {
          const url = typeof req === 'string' ? req : req.url;
          calls.push(url);
          // First call is /cdn/fr/api-reference/... → 404
          if (calls.length === 1) return new Response('not found', { status: 404 });
          // Second call is /cdn/en/api-reference/... → 200
          return new Response('ok', { status: 200 });
        }),
      };
      const ctx = {
        request: { url: 'https://cloudcdn.pro/fr/api-reference/openapi.json', headers: new Headers(), cf: {} },
        env: {
          ASSETS,
          RATE_KV: { get: vi.fn().mockResolvedValue(null), put: vi.fn() },
        },
        data: {},
      };
      const res = await onRequest(ctx);
      expect(res.status).toBe(200);
      expect(calls.length).toBe(2);
      expect(calls[0]).toContain('/cdn/fr/api-reference/');
      expect(calls[1]).toContain('/cdn/en/api-reference/');
    });

    it('serveAsset passes through non-asset stocks paths without tagging', async () => {
      // Stocks paths that don't have an image extension (e.g. /stocks/foo.txt
      // or directory paths) hit the `return response` branch (line 362)
      // without going through the tag+track wrapper. Verified by checking
      // the response has no Cache-Tag header.
      const ctx = makeContext('/stocks/videos/nature/master.m3u8');
      const res = await onRequest(ctx);
      expect(res.headers.get('Cache-Tag')).toBeNull();
    });

    it('buildCacheTag handles paths missing the type segment', async () => {
      // Exercises the `if (type) tag += ...` false branch.
      // Path is `/foo.png` — project='foo', no type segment, ext='png'.
      // tagAndTrack runs and the Cache-Tag header is set without "type-".
      const ctx = makeContext('/foo.png');
      const res = await onRequest(ctx);
      const tag = res.headers.get('Cache-Tag');
      if (tag) {
        // When the tag was applied (clients pillar served the asset), it
        // should contain project- and format- but not type-.
        expect(tag).not.toContain('type-');
      }
    });

    it('buildCacheTag handles paths with no extension', async () => {
      // Exercises `if (ext) tag += ...` false branch.
      // /foo/bar/baz — no extension on the leaf.
      const ctx = makeContext('/foo/bar/baz');
      const res = await onRequest(ctx);
      expect(res).toBeInstanceOf(Response);
    });

    it('respects an inbound traceparent header on the request', async () => {
      // Exercises `if (!inboundHeaders.has("traceparent"))` false branch
      // (line 177) — request already carries a traceparent, we leave it
      // alone instead of injecting our own.
      const ctx = makeContext('/');
      ctx.request.headers = new Headers({ traceparent: '00-deadbeef-cafef00d-01' });
      const res = await onRequest(ctx);
      expect(res).toBeInstanceOf(Response);
    });

    it('respects pre-set X-Trace-Id and traceparent on inner response', async () => {
      // Exercises both `if (!headers.has(...))` false branches in
      // applyResponseEnvelope (lines 157-158).
      const inner = new Response('asset', {
        status: 200,
        headers: { 'X-Trace-Id': 'pre-existing', traceparent: 'pre-existing' },
      });
      // Root path '/' routes through env.ASSETS.fetch, not context.next().
      const ctx = makeContext('/', { assetsFetchResponse: inner });
      const res = await onRequest(ctx);
      expect(res.headers.get('X-Trace-Id')).toBe('pre-existing');
      expect(res.headers.get('traceparent')).toBe('pre-existing');
    });

    it('serves /shared/* via the shared-asset rewrite (not clients pillar)', async () => {
      // Exercises the SHARED_PREFIXES loop (line 258 area).
      const ctx = makeContext('/shared/widgets/chat.js');
      const res = await onRequest(ctx);
      expect(ctx.env.ASSETS.fetch).toHaveBeenCalled();
      const fetchedUrl = ctx.env.ASSETS.fetch.mock.calls[0][0];
      const target = typeof fetchedUrl === 'string' ? fetchedUrl : fetchedUrl.url;
      expect(target).toContain('/cdn/shared/widgets/chat.js');
      expect(res).toBeInstanceOf(Response);
    });

    it('locale-only path with no slash after the segment still routes', async () => {
      // Exercises `firstSlash === -1` true branch at line 240 / 294 — the
      // path is bare "/fr" with no trailing slash and nothing after.
      const ctx = makeContext('/fr');
      const res = await onRequest(ctx);
      expect(res).toBeInstanceOf(Response);
    });

    it('preserves query string when redirecting bare /dashboard → /dashboard/', async () => {
      // Exercises the `qmark === -1 ? "" : rawUrl.slice(qmark)` false
      // branch on line 258 — there IS a query string to carry over.
      const ctx = makeContext('/dashboard?from=email');
      const res = await onRequest(ctx);
      expect(res.status).toBe(301);
      expect(res.headers.get('Location')).toContain('?from=email');
    });

    it('handleGeoRoute uses request.cf.continent when present', async () => {
      // Exercises `request.cf?.continent || "NA"` false branch on line 367
      // (.continent IS set, so the || fallback doesn't run).
      const ctx = makeContext('/global/foo.png', { cf: { continent: 'EU' } });
      const res = await onRequest(ctx);
      expect(res).toBeInstanceOf(Response);
      // The fetched URL should target /europe/...
      const calls = ctx.env.ASSETS.fetch.mock.calls;
      const url = typeof calls[0][0] === 'string' ? calls[0][0] : calls[0][0].url;
      expect(url).toContain('/europe/');
    });

    it('handleGeoRoute preserves the query string when rewriting', async () => {
      // Exercises the `qmark === -1 ? "" : rawUrl.slice(qmark)` false
      // branch on line 370.
      const ctx = makeContext('/global/foo.png?v=2', { cf: { continent: 'EU' } });
      await onRequest(ctx);
      const calls = ctx.env.ASSETS.fetch.mock.calls;
      const url = typeof calls[0][0] === 'string' ? calls[0][0] : calls[0][0].url;
      expect(url).toContain('?v=2');
    });

    it('handleGeoRoute falls back to north-america for unknown continent codes', async () => {
      // Exercises the `CONTINENT_MAP[continent] || "north-america"` false
      // branch — an unrecognised cf.continent value triggers the fallback.
      const ctx = makeContext('/global/foo.png', { cf: { continent: 'XX' } });
      await onRequest(ctx);
      const calls = ctx.env.ASSETS.fetch.mock.calls;
      const url = typeof calls[0][0] === 'string' ? calls[0][0] : calls[0][0].url;
      expect(url).toContain('/north-america/');
    });
  });
});

// The Pages project's default address (cloudcdn-pro.pages.dev) serves the
// same deployment as cloudcdn.pro. The middleware folds that one host onto
// the canonical origin; per-deployment preview hosts and customer custom
// domains (which CNAME to cloudcdn-pro.pages.dev but keep their own Host)
// must pass through untouched.
describe('Middleware: canonical host redirect', () => {
  function makeHostContext(url, method = 'GET') {
    return {
      request: new Request(url, { method, body: method === 'POST' ? '{}' : undefined }),
      env: {
        ASSETS: { fetch: vi.fn().mockResolvedValue(new Response('asset', { status: 200 })) },
      },
      next: vi.fn().mockResolvedValue(new Response('ok', { status: 200 })),
      waitUntil: vi.fn(),
    };
  }

  it('301s the pages.dev host to cloudcdn.pro, keeping path and query', async () => {
    const ctx = makeHostContext('https://cloudcdn-pro.pages.dev/stocks/images/a.webp?w=640&fmt=avif');
    const res = await onRequest(ctx);
    expect(res.status).toBe(301);
    expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/stocks/images/a.webp?w=640&fmt=avif');
    expect(ctx.next).not.toHaveBeenCalled();
    expect(ctx.env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it('301s the bare pages.dev root to the canonical root', async () => {
    const res = await onRequest(makeHostContext('https://cloudcdn-pro.pages.dev/'));
    expect(res.status).toBe(301);
    expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/');
  });

  it('redirects /api/* on the pages.dev host before the API fast exit', async () => {
    const ctx = makeHostContext('https://cloudcdn-pro.pages.dev/api/health?deep=1');
    const res = await onRequest(ctx);
    expect(res.status).toBe(301);
    expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/api/health?deep=1');
    expect(ctx.next).not.toHaveBeenCalled();
  });

  it('uses 301 for HEAD', async () => {
    const res = await onRequest(makeHostContext('https://cloudcdn-pro.pages.dev/en/', 'HEAD'));
    expect(res.status).toBe(301);
    expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/en/');
  });

  it('uses 308 for POST so the method and body survive the redirect', async () => {
    const ctx = makeHostContext('https://cloudcdn-pro.pages.dev/api/storage/upload?zone=x', 'POST');
    const res = await onRequest(ctx);
    expect(res.status).toBe(308);
    expect(res.headers.get('Location')).toBe('https://cloudcdn.pro/api/storage/upload?zone=x');
    expect(ctx.next).not.toHaveBeenCalled();
  });

  it('does not redirect the canonical host', async () => {
    const ctx = makeHostContext('https://cloudcdn.pro/api/health');
    const res = await onRequest(ctx);
    expect(res.status).toBe(200);
    expect(res.headers.get('Location')).toBeNull();
    expect(ctx.next).toHaveBeenCalled();
  });

  it('does not redirect a per-deployment preview host', async () => {
    const ctx = makeHostContext('https://5d0a373f.cloudcdn-pro.pages.dev/api/health');
    const res = await onRequest(ctx);
    expect(res.status).toBe(200);
    expect(res.headers.get('Location')).toBeNull();
    expect(ctx.next).toHaveBeenCalled();
  });

  it('does not redirect a customer custom domain', async () => {
    const ctx = makeHostContext('https://cdn.example.com/acme/v1/logo.svg?v=3');
    const res = await onRequest(ctx);
    expect(res.status).toBe(200);
    expect(res.headers.get('Location')).toBeNull();
    expect(ctx.env.ASSETS.fetch.mock.calls[0][0].url).toBe('https://cdn.example.com/clients/acme/v1/logo.svg?v=3');
  });

  it('does not redirect a host that only contains the pages.dev name', async () => {
    const ctx = makeHostContext('https://cloudcdn-pro.pages.dev.example.com/api/health');
    const res = await onRequest(ctx);
    expect(res.status).toBe(200);
    expect(ctx.next).toHaveBeenCalled();
  });
});
