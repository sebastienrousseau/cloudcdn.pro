<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<!-- SPDX-FileCopyrightText: 2026 Sebastien Rousseau -->

# Changelog

All notable changes to CloudCDN are documented here. Format inspired by
[Keep a Changelog](https://keepachangelog.com/); commit-level history
lives in `git log`.

Versioning is calendar-based on the **`apiVersion`** field returned by
every API envelope (currently `2026-04-01`). This file groups commits
into the *sprints* used during development.

## [Unreleased]

### Added

- **README pictures for five Beonux projects**: `demo-0.0.1.webp` for `beonux-app-store`, `beonux-calculator`, `beonux-calendar`, `beonux-clock` and `beonux-plymouth`.
- **Profile drawings at `/live/<set>/<name>.svg`**: the banners and cards on the GitHub and Gitea profile pages of `sebastienrousseau` and `beonux`. The route reads them from their repositories, tries again when GitHub's file server fails, then uses a second source, then the last copy that worked. `live` is now a reserved name.
- **Smaller beonux-shell pictures**: `demo-1200-0.0.1.webp` and `desktop-1600-0.0.1.webp`. GitHub's image proxy refuses the full-size files.
- **README demo for rlg**: `rlg/v1/images/demo-0.0.24.gif`. The README served it from raw.githubusercontent.com.
- **README demo for qrc**: `qrc/v1/images/demo-0.0.9.gif`, a recording of the program at work.
- **PumkinRaidApp pictures**: the logo, `images/demo-0.0.9.gif` and the five game pictures its README and pages show.
- **Swift packages**: a logo and a README demo each for `swiftcore`, `swiftcoregames` and `swiftcorewave`.
- **README demos for the oxml family**: `demo-0.0.22` for `oxml-cli`, `oxml-json`, `oxml-lsp`, `oxml-mcp`, `oxml-wasm`, `xmlschema` and `oxmllib.github.io`.

### Security

- **minimatch 11.0.25 or later** (GHSA-p9q2-3w37-w9wr), a development dependency. An older version can no longer be installed.
- **ws 8.23.4 or later** (GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr, GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525), which the development tool wrangler brings. An older version can no longer be installed.

### Changed

- Wrangler, Playwright, SimpleWebAuthn, the MCP SDK and the pinned CI actions are up to date.

## [0.0.47] - 2026-12-26

### Added

- **Pictures for the ssg-themes gallery**: 572 WebP files under `static-site-generator/v1/themes/`, one set for each of the thirty themes. They show the home page on a wide screen, in dark mode and on a phone, and each theme's main elements. File names carry a hash of the content.
- **README demo for ssg-themes**: `static-site-generator/v1/images/demo-themes-0.0.8.webp`.
- **Draft logo and demo** (#315): `draft/v1/logos/draft.svg` and `draft/v1/images/demo-0.0.61.gif`.

### Changed

- `package.json` and `package-lock.json` carry 0.0.47.

## [0.0.46] - 2026-12-26

### Changed

- **Contact address in `KEYS.asc`**: the five release signing keys now list `contact@sebastienrousseau.com` next to the GitHub noreply address. The keys are the same, and signatures still verify with `sebastienrousseau@users.noreply.github.com`.
- `package.json` and `package-lock.json` carry 0.0.46.

## [0.0.45] - 2026-12-26

### Fixed

- **Bots number their pull requests correctly**: `scripts/release/next-version.mjs` takes the current version from the latest `v0.0.*` tag and the `package.json` version on `main`. It used to count merged branch names too, and bot branches up to `feat/v0.0.52` had merged without those versions shipping, so the image workflow opened "prepare v0.0.53" (#309) right after 0.0.43.

### Changed

- `package.json` and `package-lock.json` carry 0.0.45.

## [0.0.44] - 2026-12-25

### Added

- **Lighter Ecommerce and Portfolio rungs**: `ecommerce/chair-v2-320.webp` (4.5 KB to 2.7 KB), `ecommerce/vases-v2-320.webp` (3.0 KB to 1.8 KB) and `portfolio/hero-v3-640.webp` (7.8 KB to 7.0 KB) under `clients/static-site-generator/v1/themes/`, encoded again from the 1200 px masters. The old rungs put the two ssg-themes home pages over their 50 KB limit. No existing file is replaced.

### Changed

- `package.json` and `package-lock.json` carry 0.0.44; `manifest.json` and `cloudcdn-paths.d.ts` regenerated.

## [0.0.43] - 2026-12-25

### Added

- **SSG gallery previews, refreshed**: 11 content-hashed previews under `clients/static-site-generator/v1/themes/{opensource,payments,specification}/` for the three ssg-themes designs that changed in the gallery's v0.0.6 release. Exported by the gallery's `scripts/cdn_previews.py export`; no existing file is replaced.

- **Upright cycling still**: `clients/static-site-generator/v1/themes/club/cycling-road-p720.webp` (720x1080, 36 KB), a 2:3 crop of `stocks/images/cycling-road-1920.webp` for the Club theme's hero on portrait screens. It replaces a 55 KB wide frame there, of which a phone showed 30%.

### Security

- `mcp/` requires `hono` 4.13.26 or later, which checks the `Host` header in its AWS Lambda adapters (GHSA-fchq-xxfc-3c5m, low severity).

### Changed

- `package.json` and `package-lock.json` carry 0.0.43; `manifest.json` and `cloudcdn-paths.d.ts` regenerated.

## [0.0.42] - 2026-12-21

### Added

- **SSG gallery photograph ladders**: 97 WebP files under `clients/static-site-generator/v1/themes/{advisor,blog,ecommerce,investment,portfolio,product,saas}/`, so the ssg-themes gallery serves every photograph from CloudCDN instead of from its own origin. They add the rungs `stocks/images/` does not publish (`-480`, `-768`, `-960` and the Investment theme's `m`-prefixed mobile crop) at the gallery's bits-per-pixel budget, which keeps each theme home page inside its Lighthouse transfer budget: the stock `-640` rungs are encoded at quality 80 and weigh two to three times as much for the same photograph. The Advisor, Blog, SaaS, Investment (`architecture`) and Product files are byte-identical to the copies the gallery shipped; the Ecommerce, Portfolio and Investment (`usa-2661656`) rungs are new, encoded from the `stocks/images/<name>-1200.webp` master by the gallery's `scripts/hero_images.py` at 0.05 bpp. Blog and Ecommerce also carry their 320, 640 and 1200 px stock rungs under the theme folder, byte-identical to `stocks/images/`, because their page templates build each URL from one base. No existing file is replaced.
- **SSG gallery previews and favicon**: 120 theme previews (`themes/<theme>/{screenshot.png,screenshot.webp,tn.webp,card.webp}` for the 30 themes) and the gallery's social card and favicon (`gallery/screenshot.png`, `gallery/favicon.ico`), each named with the first eight hex digits of its SHA-256 (`screenshot.59ec1a4d.png`) because CloudCDN serves images as immutable; a new screenshot gets a new name. Exported by the gallery's `scripts/cdn_previews.py export`.
- **Lighter SSG home-page renditions**: 20 WebP files that keep five ssg-themes home pages inside their 50 KB Lighthouse transfer budget, each under a new name so cached copies of the earlier rungs stay valid. Advisor `office-v2-{768,960}`, Blog `{city,architecture}-v2-640` and Portfolio `{hero,uncommon,afterglow}-v2-640`, `uncommon-v2-768` and `afterglow-v2-480` re-encode the same frames at a lower WebP quality (method 6), stopping at the least reduction that passes. Ecommerce adds `desk-w{768,960,1200}`, a 2.4:1 crop of the desk photograph for its shorter desktop hero, and `desk-v2-{480,640,768}`, the full frame re-encoded from the 1920 px master at the same quality. Investment adds `usa-2661656-m{480,640,768,960,1200}`, a 2:1 crop of the Charging Bull for narrow screens, encoded from the 1920 px master at the quality of the existing rungs. All are encoded from `stocks/images/` masters; no existing file is replaced.
- **SSG gallery previews, refreshed**: new content-hashed previews for the Blog, Ecommerce, Investment, Portfolio and Research themes after the changes above, and the current previews of the IDE, Open Source, Payments and Science themes, which changed after the first export. Exported by the gallery's `scripts/cdn_previews.py export`.
- **SSG gallery previews, final**: content-hashed previews for the themes whose screenshots changed after the accessibility, layout-shift and readability fixes in the gallery's v0.0.6 release, and a new gallery social card. Exported by the gallery's `scripts/cdn_previews.py export`; no existing file is replaced.
- **Cycling hero video renditions**: `stocks/videos/cycling-road-{960,1280}.{webm,mp4}` (AV1 10-bit and H.264 High, 13.7 s, no audio), 569 KB and 586 KB at 960x540, 729 KB and 759 KB at 1280x720, re-encoded from `cycling-road-1920.mp4` with light denoising. The gallery's Club theme serves them up to 48em and 90em wide; the 1920x1080 files stay for wider screens. Provenance and SHA-256 are in `stocks/videos/CREDITS.md`.

### Changed

- `package.json` and `package-lock.json` carry 0.0.42; `manifest.json` and `cloudcdn-paths.d.ts` regenerated.

## [0.0.41] - 2026-12-20

### Added

- **SSG Platform theme drawings**: the Platform theme's two original illustrations, the orbit hero and the dependency graph, each at 1200, 640 and 320 px wide (`clients/static-site-generator/v1/themes/platform/{hero,graph}{,-640,-320}.webp`). They are byte-identical to the copies the ssg-themes gallery ships, so the gallery's CloudCDN provenance check traces every theme raster. No existing file is replaced.
- **beonux shell media** (already on main from the image workflow): the v0.0.1 desktop tour and its screenshots under `clients/beonux-shell/v1/images/`, and the AVIF and WebP variants of the beonux Icons review cover.

### Changed

- `package.json` and `package-lock.json` carry 0.0.41; `manifest.json` and `cloudcdn-paths.d.ts` regenerated.

## [0.0.40] - 2026-12-20

### Added

- **beonux Icons Review 0.0.2**: the 26-page review document (`clients/beonux-icons/v1/documents/beonux-icons-review-0.0.2.pdf`, 1.2 MB, SHA-256 `801294d53f597496219de93f0b8f79738528c98bca819b4265f3f2ab4cfeb9f5`) showing every beonux web mark, glyph, icon style and round flag on Porcelain and Dusk, and its 2246x1588 cover (`clients/beonux-icons/v1/images/review-cover-0.0.2.png`) for the beonux-icons README. Both are built by `make review` from beonux-icons main at `a4a23106` (PR #11), reproducibly from the committed LaTeX sources. PDFs are not in `manifest.json`, which lists images only. No existing file is replaced.
- **AVIF and WebP touch icons**: the 30 `clients/beonux-icons/v2/ssg-themes/<theme>-touch-180.png` icons in AVIF and WebP, converted by the image workflow (folded in from #301).

### Changed

- `package.json` and `package-lock.json` carry 0.0.40; `manifest.json` and `cloudcdn-paths.d.ts` regenerated.

## [0.0.39] - 2026-12-20

### Added

- **beonux theme marks, second edition**: the 30 redrawn SSG theme marks (six SVGs each: `<theme>.svg`, `-light`, `-dark`, `-symbolic`, `-icon` and `-favicon`) with `index.json`, and a 180x180 `<theme>-touch-180.png` home-screen icon per theme, under `clients/beonux-icons/v2/ssg-themes/` (210 files plus the index), exported by `make web` from beonux-icons main at `45066f54` (PR #8). They go to a new `v2` folder because SVG and PNG are served `immutable` for a year: the `v1` marks keep serving the sites that use them, unchanged. Every SVG passes beonux's inert-SVG check. No existing file is replaced.
- **beonux round flags**: 242 flags drawn as circles on the golden ratio plus 16 aliases (258 SVGs with `index.json`) under `clients/beonux-icons/v1/flags/`, for language and region selectors, exported by `make web` from beonux-icons main at `45066f54` (PR #9). Every SVG passes beonux's inert-SVG check. No existing file is replaced.

- **beonux web icon set**: the 37 SSG theme marks (six SVGs each: `<theme>.svg`, `-light`, `-dark`, `-symbolic`, `-icon` and `-favicon`, 222 files) under `clients/beonux-icons/v1/ssg-themes/` and the 55 web glyphs under `clients/beonux-icons/v1/glyphs/`, each folder with an `index.json`, exported by `make web` from beonux-icons main at `fd48db6f`. Every SVG passes beonux's inert-SVG check (`make web-check`). `manifest.json` and `cloudcdn-paths.d.ts` regenerated. No existing file is replaced.
- **beonux Fold wallpapers**: `stocks/images/beonux-fold-{light,dark}.webp` (3840x2160) with their 320/640/1200/1920 responsive variants, from the beonux Design System, for the SSG gallery's Investment theme background. Provenance and SHA-256 are in `stocks/images/CREDITS.md`.
- **Cycling club media**: four banner images (`stocks/images/cycling-{climb,countryside,peloton,road}.webp` with their responsive variants) and a 1920x1080 hero video (`stocks/videos/cycling-road-1920.{webm,mp4}`, AV1 and H.264) for the SSG gallery's Cycling theme; the maintainer's own media, rights confirmed on 2026-12-20. `stocks/images/CREDITS.md` and the new `stocks/videos/CREDITS.md` record each file's origin and SHA-256.
- **beonux-icons 0.0.2 README demo, second cut**: `demo-0.0.2-2.gif` (`clients/beonux-icons/v1/images/`), a 1280x720, 20-second GIF of someone using beonux: launcher, Files, Terminal and Settings on the niri strip, the control centre switching Dusk to Porcelain, and the overview, rendered from the built themes by `make demo`. It replaces `demo-0.0.2.gif` in the README; that file stays published. `manifest.json` and `cloudcdn-paths.d.ts` regenerated. No existing file is replaced.
- **beonux-icons 0.0.2 README demo**: `demo-0.0.2.gif` (`clients/beonux-icons/v1/images/`), a 1440x810 two-frame GIF of the beonux desktop's bar and dock in Porcelain and Dusk, rendered from the built themes by `make demo`. `manifest.json` and `cloudcdn-paths.d.ts` regenerated. No existing file is replaced.
- **beonux Design Guidelines 0.0.4 and Build Workbook 0.0.2**: the two PDFs (`clients/beonux-icons/v1/documents/`, 11 MB and 7 MB) that define the beonux icons and visuals; beonux-icons links them from its docs. PDFs are not in `manifest.json`, which lists images only. No existing file is replaced.
- **beonux-icons 0.0.1 guideline figures**: fifteen 3200x1800 `guide-*-0.0.1.png` figures (`clients/beonux-icons/v1/images/`), drawn from the generated themes by `make guide-images` for the beonux icon guidelines (`docs/guidelines/`). `manifest.json` and `cloudcdn-paths.d.ts` regenerated. No existing file is replaced.
- **Skeletonic site images**: the 58 `themes/*.avif` theme screenshots skeletonic.com shows on /templates/, `logos/skeletonic.min.svg` (the skull mark minified with svgo, 5.6 kB, for headers and favicons), `images/avatar.svg` (the component reference's placeholder portrait) and `images/docs-screenshot.png` (the 1500x1000 docs.skeletonic.com social card), all under `clients/skeletonic/v1/`. Both sites served these from their own origin; images are served only from cloudcdn.pro. `manifest.json` and `cloudcdn-paths.d.ts` regenerated. No existing file is replaced.
- **Makiniri brand and makiniri.com 0.0.1 cards**: the logo (`clients/makiniri/v1/logos/makiniri.svg`, the scrolling-strip mark the app draws in the menu bar, in Aqua Splash on navy), `favicon.ico`, `icons/{32,180,192,512}x*.png`, and eight 1200x630 `og-*-0.0.1.png` Open Graph cards (`clients/makiniri/v1/images/`), rendered by the site's `scripts/brand-assets.py`. The Makiniri README already links the logo. `manifest.json` and `cloudcdn-paths.d.ts` regenerated, and `makiniri` joins `functions/api/_legacy-tenants.json`, so no self-service account can claim it.
- **kyberlib 0.0.27 site cards**: nineteen 1200x630 `og-*-0.0.27.png` Open Graph cards and the `kyberlib-com-0.0.27.png` README screenshot (`clients/kyberlib/v1/images/`), rendered from the kyberlib.com 0.0.27 build by `make og-cards` and `make screenshot`. No existing file is replaced.
- **kyberlib 0.0.26 site cards**: nineteen 1200x630 `og-*-0.0.26.png` Open Graph cards and the `kyberlib-com-0.0.26.png` README screenshot (`clients/kyberlib/v1/images/`), rendered from the kyberlib.com 0.0.26 build by `make og-cards` and `make screenshot`. No existing file is replaced.
- **kyberlib comparison card**: `og-compare-0.0.25.png` (`clients/kyberlib/v1/images/`), the 1200x630 Open Graph card for kyberlib.com/compare/, rendered by the site's `make og-cards`.

### Changed

- `package.json` and `package-lock.json` now carry the release version, so `release:preflight` can verify the tag. The iterations prepared as v0.0.39 to v0.0.51 since v0.0.38 were never tagged; their changes ship in this release.
- `manifest.json` and `cloudcdn-paths.d.ts` regenerated (6998 assets).

## [0.0.38]

### Added

- **CloudCDN, `@sebastienrousseau/config`, and Stratos README assets**: Adds immutable `clients/cloudcdn/v1/images/demo-0.0.38.gif`, `clients/config/v1/logos/config.svg`, `clients/config/v1/images/demo-0.0.11.gif`, and `clients/stratos/v1/images/{health,purge,signed,doctor}-0.0.26.gif`, and refreshes `manifest.json` and `cloudcdn-paths.d.ts`.

### Fixed

- **README and policy documentation accuracy**: Aligns `README.md` with the `Node.js >= 22.0.0` floor enforced in `package.json` and `mcp/package.json`, serves the `README.md` terminal demo from `cloudcdn.pro` instead of `raw.githubusercontent.com` (enforced by `scripts/readme-check.sh`), updates `docs/POLICIES.md` and `docs/cli.md`, and updates the `@sebastienrousseau/config` marketplace entry to reflect all 21 presets.

## [0.0.37]

### Added

- **kyberlib 0.0.25 site images and demo**: the immutable `demo-0.0.25.gif` (`clients/kyberlib/v1/images/`), eighteen 1200x630 Open Graph cards (`og-*-0.0.25.png`), the `kyberlib-com-0.0.25.png` screenshot, and AVIF and WebP crops (2:1 `-wide-768/1280/1920`, 3:2 `-card-480/960`) of nine images for kyberlib.com: two Unsplash+ renders by Galina Nelyubova, and Unsplash License photographs by Laura Ockel, A Chosen Soul (two), Daniel Olah, Brecht Corbeel (two) and Benjamin Davies, cropped from `stocks/images/` or from the Unsplash originals; plus the maintainer's own photograph of the Commercialising Quantum Global 2026 stage. Each author is credited on the site.
- **kyberlib.com For banks and FAQ photographs**: AVIF and WebP crops (`-wide-768/1280/1920`, `-card-480/960`) of two Unsplash License photographs, a Montreal bank facade by Etienne Martin (`facade-martin`) and blue fibre-optic light by JJ Ying (`fiber-ying`), credited on the site.
- **pain001 v0.0.98 canonical logos and demos**: per-project SVG logos (`clients/<project>/v1/logos/<project>.svg`) and immutable `demo-0.0.98.gif` screens (`clients/<project>/v1/images/demo-0.0.98.gif`) across all fourteen repositories in the `pain001` ecosystem, including `clients/pain001-web/` for `pain001.github.io` and refreshed `0.0.98` recordings for `pain001-mcp` and the typed SDKs.
- **rss-gen README demo** at `clients/rssgen/v1/images/demo.webp`, so the rss-gen README loads every image from the CDN. It is an animated WebP converted losslessly from the repository's `.github/demo.gif` (same 25.76 s duration, looping), because GIF is not a served asset type.
- **metadata-gen README demo** at `clients/metadata-gen/v1/images/demo.webp`, so the metadata-gen README loads every image from the CDN. It is an animated WebP converted losslessly from the repository's `.github/demo.gif` (same 15.48 s duration, looping), because GIF is not a served asset type.
- **sitemap-gen README demo** at `clients/sitemap-gen/v1/images/demo.webp`, so the sitemap-gen README loads every image from the CDN. It is an animated WebP converted losslessly from the repository's `.github/demo.gif` (same 24.20 s duration, looping), because GIF is not a served asset type.
- **oxml logo and favicon in Luminous Blue** at `clients/oxml/v1/logos/oxml-0.0.22.svg` and `clients/oxml/v1/favicon-0.0.22.ico`, for oxmllib.com 0.0.22 and its Lapis theme. The `<o/>` tile is #13427c (was #08417f) and the ring #93b6ff (was #93bef7). New names rather than replacements, because a published image is cached for up to a year; `logos/oxml.svg` and `favicon.ico` are unchanged.

## [0.0.36]

### Security

- **Repository files no longer served**: `/wrangler.toml`, `/AGENTS.md`,
  `/SECRETS.md`, `/package.json` and `/migrations/0001_init.sql` still
  answered 200 with their v0.0.30 content, although v0.0.31 stopped
  deploying them. A path that missed under `/clients/` fell through to
  Pages, whose asset layer answered from a past deployment, and a zone
  purge does not reach that layer. The middleware now answers 404 itself
  for any path outside the deployed tree (`functions/_deployed.js`), and a
  test keeps that tree in step with `scripts/build-public.mjs`.

### Added

- **dotfiles demo**: `dotfiles/v2/images/demo-0.2.567.gif`, copied from
  `.github/demo.gif` on `feat/v0.2.567` of `sebastienrousseau/dotfiles`,
  whose README loads it from here in its 0.2.567 release. Like the other
  demos it is named for that release, served as a static file and not
  listed in `manifest.json`.
- **Edge probes**: the edge header check now expects `/wrangler.toml` to
  answer 404 (asked without a cache-busting query), the Pages default host
  to redirect with 301 to `https://cloudcdn.pro/`, and tenant SVGs to carry
  `sandbox` in their Content-Security-Policy.

- **pain001.com images**: the page-top band photos (148, each in AVIF and
  WebP at 640 to 1600 px), the six homepage photos, the Open Graph card
  and two README screenshots now live under `clients/pain001/v1/images/`
  (1,523 files), credited in its `CREDITS.md`, so pain001.com can serve
  every image from cloudcdn.pro.

### Fixed

- **Passkey sign-in to the dashboard**: a synced passkey (iCloud
  Keychain, Google Password Manager) failed with "Response counter value
  0 was lower than expected 23". Before v0.0.33 the dashboard stored a
  login count in `signCount`; such passkeys always report 0, which
  WebAuthn defines as "no counter". A reported 0 is no longer compared
  with the stored value and is stored back, which clears the old count;
  any other counter must still go up, so a cloned counting authenticator
  is still refused.
- **Implementation plan**: v0.0.35 work marked done; F1's cause recorded;
  S-15 (Pages default host not redirecting) corrected to a wrong premise,
  because the curl that measured it followed redirects.

## [0.0.35]

### Security

- **Self-serve account deletion**: The Privacy Policy promised deletion
  on request because no code deleted accounts. The new Account page
  (`/content/account`) signs out or deletes the account once its email
  address is typed, through the new `DELETE /api/account`. It removes
  the user and the accounts they own with every linked row (projects,
  API keys, sign-in methods, passkeys, sessions, consent records, audit
  events, sign-up attempts and email codes) in one D1 transaction, so a
  failure removes nothing. It refuses while an owned account has other
  members. The onboarding page's email pill links to it.
- **Retention purge**: Sign-up attempts, account audit events, expired
  sessions and expired email codes were kept forever. They are now
  deleted after 30 days, 1 year, expiry and expiry respectively, by a
  purge that runs from sign-in and sign-up at most every 10 minutes
  per isolate, since Pages Functions have no cron.
- **Privacy contact**: privacy requests go to `privacy@cloudcdn.pro`,
  forwarded by Cloudflare Email Routing, as well as GitHub security
  advisories. The Privacy Policy and Terms move to version 2026-12-09
  with the new address, deletion and retention periods.

### Added

- **API**: `DELETE /api/account` in the OpenAPI spec and the
  generated JavaScript, TypeScript, Python and curl clients.
- **Tests against the real schema**: the deletion and retention tests
  apply the D1 migrations to Node's built-in SQLite with foreign keys
  on, so a delete in the wrong order fails as it would in D1.
- **Implementation plan**: `docs/IMPLEMENTATION-PLAN.md` replaces the
  2026-12-08 research report as the plan, in the standard template:
  status, open decisions, 44 open findings re-checked against the code,
  a 14-category scorecard and work packages for v0.0.35 to v0.0.46.

## [0.0.34]

### Security

- **Privacy Policy and Terms of Service**: Sign-up asked people to
  accept a Privacy Policy and Terms of Service at `/content/privacy`
  and `/content/terms`, and recorded that consent at version
  2026-06-21, but neither page existed. Both are now published at
  those paths, and `POLICY_VERSION` moves to 2026-12-08, the version
  the pages carry. The Privacy Policy lists the data the code stores,
  why, the providers that receive it (Cloudflare, Resend, the OAuth
  providers, Have I Been Pwned), retention and your rights; account
  deletion is by request until the dashboard offers it. A test keeps
  the sign-up links, the pages and the consent version in step.

### Added

- **Demo GIFs for the jspassgen family**: each member's README demo,
  copied from its `.github/demo.gif` on `feat/v0.0.26`, so the READMEs
  load it from here instead of `raw.githubusercontent.com`:
  `jspassgen/v1/images/demo-0.0.26.gif` (existing tenant), and the new
  tenants `jspassgen-cli`, `jspassgen-mcp`, `jspassgen-lsp` and
  `jspassgen-sdk-cpp`, each at `<tenant>/v1/images/demo-0.0.26.gif`.
  A published file never changes: the zone's cache rule caches static
  files by extension for 30 days at the edge and 7 in browsers
  (`docs/cloudflare-zone.md`), and `_headers` marks PNG, SVG, WebP and
  AVIF immutable for a year, so a new render is
  published under the version of the release that ships it and the
  README moves to the new name. The GIFs are served as static files and
  are not listed in `manifest.json`, which holds no GIFs.
- **standards logo and demo**: the new `standards` tenant serves
  `standards/v1/logos/standards.svg` and
  `standards/v1/images/demo-0.0.19.gif`, copied from `.github/logo.svg`
  and `.github/demo.gif` in `sebastienrousseau/standards`, whose README
  moves to these URLs in its 0.0.19 release.
- **jspassgen.com screenshot**:
  `jspassgen/v1/images/site-screenshot-0.0.26.png`, the 1500x1000 home
  page screenshot the jspassgen.com README shows, copied from
  `static/images/screenshot.png` on its `feat/v0.0.26`, with WebP and
  AVIF variants made with the `compress-images` settings.
- **Reserved slugs**: `jspassgen-cli`, `jspassgen-lsp`, `jspassgen-mcp`,
  `jspassgen-sdk-cpp` and `standards` join
  `functions/api/_legacy-tenants.json`, so no self-service account can
  claim them.
- **Asset manifest**: `manifest.json` and `cloudcdn-paths.d.ts` list the
  standards logo and the jspassgen.com screenshot with its variants.

### Changed

- **Footer links**: the homepage footer, in every language, links the
  Privacy Policy and Terms of Service. The data handling page points
  to both.

## [0.0.33]

### Security

- **Sign in with Apple**: Apple takes no PKCE, and its `id_token` was
  decoded without any claim check. Each flow now sends a one-time
  `nonce`, stored with the OAuth state, and the callback refuses an
  `id_token` whose issuer, audience, expiry or nonce does not match,
  so a code from another flow cannot be redeemed here.
- **Session cookies**: The account session and the admin dashboard
  session shared the name `cdn_session`, so signing in to one replaced
  the other. They are now `__Host-cdn_session` and `__Host-cdn_admin`;
  the `__Host-` prefix makes the browser refuse either cookie unless it
  is Secure, on `Path=/` and without a `Domain`, so no subdomain or
  plain-HTTP page can set or shadow it. Admin login and logout expire
  the old cookie.
- **Content-Security-Policy baseline**: Pages now start from
  `default-src 'self'` (S-18), in the middleware and in `_headers` for
  static paths, so frames, workers, media and fonts are same-origin
  unless a route says otherwise. The page CSPs in `_headers` for
  `/dashboard/*`, `/dist/*`, `/api-reference/*`, `/sign-up` and
  `/onboarding` never applied (those pages come from Functions or
  rewrites) and are removed; `/sign-up` and `/onboarding` now get their
  Turnstile policy from code, so the bot check works once sign-up
  opens. Violations go to the new `POST /api/csp-report`, which counts
  them by directive and blocked origin in Analytics Engine and keeps
  no URL or address.
- **Dashboard Trusted Types**: The dashboard's own CSP replaced the
  baseline without `default-src` or reporting. It now starts from the
  baseline (plus `blob:` and `data:` images for upload previews) and
  enforces Trusted Types: the browser refuses any string written to an
  HTML or script sink except through the `dashboard-html` policy, which
  one escaped helper uses. Clearing an element no longer touches
  `innerHTML`, and the search results escape the format badge.
- **Turnstile site key**: The sign-up page carried Cloudflare's test
  site key, whose dummy tokens siteverify refuses with a real secret,
  so every sign-up would have failed once `TURNSTILE_SECRET_KEY` was
  bound. It now carries the production widget's key (`cloudcdn.pro`,
  Managed mode), and a test refuses the test keys.
- **Sign-in providers configured**: Google, GitHub and Sign in with
  Apple were switched off in production because their public client
  IDs were unset. `wrangler.toml` now carries each ID (Apple's Services
  ID, team ID and key ID too), the secrets are bound as Pages secrets,
  and a test pins each ID's format and keeps secrets out of the file.
- **Public launch**: `LAUNCH_PUBLIC` is now `"1"`, so self-serve
  sign-up, OAuth sign-in and passkey registration are open on
  cloudcdn.pro. The pricing and compliance pages say so, and a test
  pins the flag. Set it back to `"0"` to close them again.
- **Pinned API explorer**: `/api-reference` loaded the newest Scalar
  release from jsDelivr on every visit, so a bad publish would run at
  once on the page. It now pins 1.86.0 (a week old when chosen, and
  byte-identical to the npm tarball) with a sha384 integrity hash, and
  the CSP lets scripts load from that release's folder only.
- **Passkeys**: Registration stored whatever public key the browser
  sent, with only the challenge checked, so a script holding a valid
  challenge could register a key it never proved it held. Sign-in did
  not check the relying-party ID hash, the user-presence flag or the
  signature counter. Both the admin dashboard and account passkeys now
  verify the whole ceremony with `@simplewebauthn/server`: the
  attestation on registration; on sign-in the signature, the
  relying-party ID hash, the origin, user presence and a counter that
  never goes backwards, which exposes a cloned authenticator. Keys are
  now stored as COSE; keys stored as SPKI before this release are
  converted when read, so existing passkeys keep working. The library
  loads only on the passkey routes.

### Breaking

- Everyone signed in before this release must sign in again, on the
  dashboard and on account pages. Clients that send the cookie by
  hand use `__Host-cdn_session` (or `__Host-cdn_admin` for the admin
  routes under `/api/passkeys`).
- The four passkey completion endpoints
  (`/api/passkeys/{register,auth}/complete` and
  `/api/auth/passkey/{register,auth}/complete`) take
  `{ "response": <PublicKeyCredential JSON> }` instead of loose
  `credentialId`, `publicKey`, `challenge`, `authenticatorData`,
  `signature` and `clientDataJSON` fields; the challenge is read from
  `clientDataJSON`. The site's own pages send the new shape.
- API errors are sent as `application/problem+json` instead of
  `application/json`. The body is a superset of the old one, but a
  client that parses error bodies only when the type is exactly
  `application/json` must also accept `+json` types (the MCP server
  and the generated clients are updated).

### Added

- **Problem Details for every API error** (D-05): whatever shape an
  endpoint built (six existed), the middleware sends each `/api/*`
  error as RFC 9457 Problem Details with `type`, `title`, `status`,
  `detail` and `instance`, keeping the endpoint's own members (`error`,
  `HttpCode`, `Message`) as extensions. `type` is
  `https://cloudcdn.pro/problems/<code>` when the endpoint names a
  code, else `about:blank`, and `/problems/<code>` redirects to the new
  Errors section of the API reference. Unknown `/api/*` routes return a
  problem 404 instead of an empty body.
- **Request ids that correlate** (D-04): `X-Request-ID` and `instance`
  carry the request's trace id, the same id as the `traceparent`
  response header and the Analytics Engine row, instead of a fresh
  random id per helper. A valid inbound W3C `traceparent` is continued,
  so a caller's own trace id comes back. Every `/api/*` response now
  carries `X-API-Version`, successes and 401s included.
- **Full OpenAPI coverage** (D-09): the 23 operations the reference
  left out are documented: sign-up, password, email-code, OAuth and
  passkey sign-in, the session, onboarding zones, account API keys and
  spend cap (`/api/auth/*`, `/api/account/*`), `/api/assets/process`
  and `/api/insights/cache-explain`. Each lists its real errors with a
  problem example per error code. A response a route cannot send (a
  429 where no limiter applies) is named with the reason in
  `x-omitted-responses` instead of being documented falsely. The
  generated clients gain the new operations except the three OAuth
  redirect steps, which are marked `x-client-libs: false`.
- **Insights from Analytics Engine** (D-13): `/api/insights/*`,
  `/api/core/statistics` and `GET /api/analytics` read KV counters that
  nothing had written since per-request counting moved to Analytics
  Engine, so they could only report zeros. They now query Analytics
  Engine through its SQL API, weighted by the sampling interval.
  - **Account dimension**: each request's data point is indexed by its
    tenant (the project slug of a served asset, read from its
    `Cache-Tag`, else `api` or `site`) instead of the raw path, which
    anyone could vary without bound. An account API key with
    `insights:read` now reads `/api/insights/*` for its own zones only;
    naming another account's zone is a 404.
  - **Errors**: `zone` must be a slug (400); an unconfigured SQL API
    answers 503 and a failed query 502, as problems. Request rows carry
    `blob6 = 'request'`, so CSP reports and spend rows no longer count
    as requests.
  - **Needs** `CLOUDFLARE_ACCOUNT_ID` and an `ANALYTICS_API_TOKEN` with
    only Account Analytics: Read (`SECRETS.md`). Counting starts at this
    release: older rows have no tenant. The edge does not see
    Cloudflare's cache result, so cache rates read `N/A`.
- **Spec coverage gate**: the spec-sync test now reads routes the way
  Pages serves them (`[param]` and `[[catch-all]]` files, re-exported
  handlers) and requires a 100% match in both directions: every
  exported handler documented, every documented operation implemented.
  It replaces a 50% threshold and a check that only logged warnings.

- **Site images**: 154 images for thirteen of the maintainer's sites,
  at the paths the sites reference or will reference, so they no longer
  load from their own origins or 404:
  - New tenants: `askiso/v1/` (logo, favicon, social card), `iceunit/v1/`
    (logo, favicon, social card, hero, banner), `open-sans/` (logo,
    banners, social card, favicon), `rousseau/v1/` (rousseau-agent.com
    logo, favicon, icons, chat poster, social card), `uon/v1/logos/` and
    `whitecollarboxingtraining/v1/` (icons, logo, banners, coach
    portraits and six boxing photographs).
  - Existing tenants: the per-page 1200x630 Open Graph cards and the
    fallback `images/screenshot.png` for `hsh`, `kyberlib`, `rlg`,
    `static-site-generator` and `vrd`; the favicon set, icons, banner
    and app image for `password-generator-pro`; the banner, favicon,
    logo and feature icons for `skeletonic`.
  - WebP and AVIF variants of the 110 new PNGs, made with the
    `compress-images` settings.
- **Reserved slugs**: `askiso`, `iceunit`, `open-sans`, `rousseau`,
  `uon` and `whitecollarboxingtraining` join
  `functions/api/_legacy-tenants.json`, so no self-service account can
  claim them.

### Deprecated

- The `HttpCode` and `Message` members of API error bodies: read
  `status` and `detail`. They stay until at least 2027-12-08, and
  error responses will carry `Deprecation` and `Sunset` headers for
  them from 2027-09-09 (`docs/POLICIES.md`).

### Changed

- **Clients**: the generated JavaScript, TypeScript and Python clients
  take an error's message from `detail` first, and no longer show
  `[object Object]` when `error` is an object. The MCP server parses
  any `+json` response, and stops treating a type such as
  `application/jsonl-...` as JSON. The JavaScript client's
  module-level wrappers are one line each, which keeps the file under
  the 500-line ceiling as operations are added.
- **Spend cap**: the month-to-date usage read uses the same SQL client
  and weights by the sampling interval, so sampling no longer
  under-counts spend; it was untested and is now covered.
- **Dependencies**: `@simplewebauthn/server` 14.1.0, approved by name,
  pinned exactly; its 25 packages all carry verified registry
  signatures.
- **MCP server 0.2.0**: The package version is bumped to 0.2.0 for the
  breaking changes shipped in v0.0.32 (read-only by default, eight
  tools that could not work removed). Publish it with an `mcp/v0.2.0`
  tag.

## [0.0.32]

### Security

- **Tenant slugs**: A new account could claim a slug already used by a
  `clients/*` tenant, a locale, a region or a route prefix such as
  `api`, and then write to or read that tree. Reserved names now live
  in one module, legacy tenants are generated from git, onboarding
  checks slugs across all accounts (deleted ones included), and storage
  ownership refuses reserved slugs. Migration `0003` makes
  `lower(slug)` unique across accounts.
- **Scopes and purge**: A `write` scope satisfied every scope check.
  Scopes now match exactly: `read` grants `assets:read`,
  `insights:read` and `storage:read`; `write` grants `storage:write`.
  Account keys purge only their own zones' URLs and `project-<slug>`
  tags, with a per-account daily limit, and asset listings and metadata
  show only owned zones.
- **Active content**: Tenant storage accepted HTML, JavaScript, XML,
  PDF and scripted SVG on the site's own origin. Uploads (single, batch
  and the SVG pipeline) are now limited to an allowlist and refused
  with 415, and `/clients/*` and `/stocks/*` are served with a
  sandboxing CSP.
- **OAuth account linking**: An OAuth sign-in linked to an existing
  account by email even when either side was unverified, so an
  attacker could pre-register a victim's email. Linking now needs a
  provider-verified email and a locally verified one; OAuth adds a
  `__Host-oauth_state` cookie and PKCE (Google, GitHub).
- **Lockout and OTP**: The per-email lockout was checked after the
  password, so a correct guess passed a locked account, and OTP
  attempts could race past the limit. The lockout is checked first
  through a read-only `/peek`, and OTP attempts are claimed atomically.
- **Fail closed**: Login, OTP, sign-up, passkey and AI limiters return
  503 when their store is down instead of letting traffic through; the
  AI budget is counted atomically in the UsageMeter DO.
- **Deep health checks**: `GET /api/health?deep=1` needs the AccountKey
  and also probes D1, the UsageMeter and the auth hasher.
- **Webhook deliveries**: Deliveries no longer follow redirects, which
  could carry the request past the URL check to a blocked host, and
  carry `X-CloudCDN-Delivery-Id`, `X-CloudCDN-Timestamp` and
  `X-CloudCDN-Signature` (an HMAC of `<timestamp>.<body>`) so receivers
  can refuse replays.
- **Log tail**: `/api/logs/tail` no longer takes a session token in the
  URL; clients without cookies use a single-use 60-second ticket from
  `POST /api/logs/ticket`. The cookie is refused from other origins
  (cross-site WebSocket hijacking), and Worker log lines reach a tenant
  only when tagged with its exact `accountId`, not when its id appears
  anywhere in a URL, a log line or a client-supplied header.
- **Transform caching**: Authenticated `/api/transform` responses are
  `private`, so no shared cache can hand them to the next client.
- **Cookie-route CORS**: Session-cookie routes grant no cross-origin
  access (they sent `*` with `Allow-Credentials`).
- **Reveal cookie key**: Under `STRICT_AUTH`, the sign-up reveal cookie
  is never signed with the built-in development key.
- **MCP server**: Read-only by default (`CLOUDCDN_MCP_ALLOW_WRITES=1`
  enables writes); 15 s timeouts, bounded retries, no redirects and
  https-only base URLs; token and webhook secrets are written to a
  local 0600 file instead of returned to the model; tool annotations
  on every tool; CI rejects invisible Unicode in `mcp/`.

### Breaking

- API keys holding `write` lose implicit `purge:write`,
  `pipeline:write`, `ai:read`, `zones:*`, `webhooks:*`, `assets:read`
  and `insights:read`. Create keys with the scopes they need.
- Tenant uploads outside the allowlist (including `json`, `txt` and
  `pdf`) are refused with 415.
- OAuth sign-in no longer links to an account whose email is
  unverified (409 `account_link_required`).
- MCP: 8 tools that could not work are removed (`signed_url_generate`,
  `deploy_function`, `remove_background`, `explain_cache_miss`, the
  four `account_*`); storage tools need `CLOUDCDN_STORAGE_KEY`;
  `cache_purge` takes exactly one mode; `purge_cache` and
  `get_analytics` are deprecated aliases.
- `/api/logs/tail?session=` is refused (400); use `?ticket=`.
- Webhook receivers should verify `X-CloudCDN-Signature`; the
  body-only `X-Webhook-Signature` is sent until 2027-03-08.
- Node.js 22 or later is required (repository and MCP server).

### Added

- **Read-only `ACCESS_KEY`**: `ACCESS_KEY` authenticates the read
  endpoints it was documented for (`/api/assets`, `/api/insights/*`,
  `/api/transform`, `/api/ai/*`) and is refused by storage writes.
- **Public `/dist/` catalogue**: The software catalogue no longer asks
  for a dashboard login. Its data and installers were already public.
- **Env var check**: `npm run lint:env` fails when code reads an
  environment variable `SECRETS.md` does not document; 21 were missing.

### Changed

- **Tested deploys**: `deploy.yml` waits for the Tests run on the same
  commit to pass. All workflows use Node 24; `mise.toml` pins it.
- **Deprecations**: `GET /api/logs` (no writer) carries `Deprecation`
  and `Sunset` (2027-03-08) headers pointing to `/api/logs/tail`.
- **`/global/*`** geo routing is removed: no region directories ever
  existed, so every request was a 404.

### Fixed

- **Truthful offer**: The pricing, FAQ, limits, comparison and
  compliance pages and the Concierge's answers no longer advertise Pro
  or Enterprise tiers, trials, SLAs, SSO/SAML, a DPA or dead inboxes.
  The 99 stale translations of the rewritten pages are removed, so
  those pages show English until they are re-translated.
- **Concierge index**: `sync-knowledge.yml` indexes `cdn/en/content`
  and deletes chunks left over from a longer earlier index.
- **Contacts**: Security reports go to GitHub private vulnerability
  reporting and `security.txt`; dead addresses and a missing PGP key
  are removed from the docs and the OpenAPI spec.
- **Trace ids on cached responses**: Cacheable responses no longer
  carry `X-Trace-Id`/`traceparent`, which the edge cache handed to
  every later client.
- **Manifest**: `/api/assets` no longer reorders the shared cached
  manifest; zone and storage listings reuse the cache; an error page is
  never cached as the manifest.
- **MCP tools**: Storage, transform, AI, chat, stream, purge and
  webhook tools now send the right path, auth and body;
  `docs/mcp.md` lists the 42 tools that remain.
- **Spec accuracy**: The OpenAPI spec documents the log tail and its
  ticket, and no longer claims queue-backed webhook retries (one direct
  attempt unless the optional queue is bound) or year-long shared
  caching of transforms.
- **Shared assets after deploy**: CI purges `/cdn/shared/` and
  `/shared/` by prefix once a `CLOUDFLARE_PURGE_TOKEN` secret exists.

### Performance

- `/api/transform` checks its minute, hour and day limits in one
  Durable Object call, and the limiter arms its cleanup alarm once per
  window instead of on every request.
- API key `last_used_at` and session `last_seen_at` are written at most
  every 5 minutes instead of on every request.
- The deployed `manifest.json` is minified (880 KB to 714 KB).

### Operator actions

1. Before applying `migrations/0003_slug_uniqueness.sql`, run the
   duplicate-slug query in its header against the remote D1.
2. Redeploy `workers/rate-limiter` for `/peek` and `/increment-many`.
   Until then Pages falls back to per-tier and KV checks, and the
   login lockout reads the KV counter.
3. With `STRICT_AUTH=1`, bind `RATE_KV` or `RATE_LIMITER`, and set one
   of `SIGNUP_REVEAL_SECRET`, `DASHBOARD_SECRET`, `DASHBOARD_PASSWORD`.

## [0.0.31]

### Security

- **Storage path traversal**: `/api/storage` refused `..` only after one
  decode, so `%252e%252e` reached the GitHub Contents API as a real `..`
  and could write outside the tenant tree. Paths are now canonicalised
  per segment and the built URL is checked. Uploads over about 120 KB no
  longer crash the base64 encoder.
- **Constant-time secret checks**: API keys (`STORAGE_KEY`,
  `ACCOUNT_KEY`, `ANALYTICS_KEY`, `PURGE_KEY`, passkey admin) are
  compared in constant time, and the four `core/` endpoints share one
  account check.
- **Session forgery**: A passkey registration challenge was accepted as
  a dashboard session cookie. Sessions now require the full
  `exp.nonce.mac` format and challenges are MACed under their own
  domain.
- **Revocation**: A revoked API token or passkey could be written back
  by a concurrent request that had read it earlier. Neither path writes
  the registry back any more.
- **KV analytics writes**: Every uncached asset request made five KV
  writes, so about 200 requests exhausted the Free-plan daily KV quota
  shared with logins and tokens. Counting moved to Analytics Engine (now
  with country and bytes). `GET /api/analytics` requires `ANALYTICS_KEY`
  or the AccountKey. `POST /api/analytics` is deprecated: it stores
  nothing and returns `Deprecation` and `Sunset: 2027-03-08` headers.
- **Server-side request forgery**: `/api/lqip`, `/api/blurhash`,
  `/api/transform`, `/api/ai/*` and signed URLs resolved paths like
  `/\evil.example` to another host. Every asset fetch now goes through
  `sameOriginAssetUrl()`, which checks the parsed origin.
- **Concierge abuse**: `/api/chat` charged the global monthly quota
  before validating anything. It now rate-limits each address (10 a
  minute), bounds message and history size, drops caller-supplied
  `system` turns, and serves cached answers without charging.
- **Helper Workers**: `auth-hasher`, `rate-limiter`, `usage-meter` and
  `webhook-consumer` set `workers_dev = false` and `preview_urls =
  false`, closing the public `/hash` and `/verify` endpoints. Takes
  effect on each Worker's next deploy.
- **Release workflow injection**: `release.yml` passes the dispatch tag
  through `env` and requires a whole-string `mcp/vX.Y.Z` match; a test
  scans every workflow for untrusted expressions in `run:` blocks.
- **Repository no longer served**: Pages deploys an allowlisted
  `public/` tree staged by `npm run build:public`, so `/wrangler.toml`,
  `/package.json`, `/AGENTS.md` and the build scripts return 404.

### Fixed

- **MCP base URL**: The MCP server accepts `CLOUDCDN_URL` as an alias
  for `CLOUDCDN_BASE_URL`; the README and MIGRATION.md showed the wrong
  name, so their configs silently used production.

## [0.0.30]

### Added

- **Stock image provenance**: `stocks/images/CREDITS.md` records that
  `digital-nodes` (the master and its four responsive variants) is an
  AI-generated image owned by the maintainer, not a stock photograph,
  with the SHA-256 of each file. The images themselves are unchanged.

## [0.0.29]

### Security

- **New release signing key**: `KEYS.asc` adds the Ed25519 key
  `SHA256:6ikFVl77+EMgfPWWJIlHX5RFh3JMONgPABu/dT6nir8`
  (rousseau-geekom-cachyos), which is registered as a signing key on the
  maintainer's GitHub account. The four existing keys stay trusted. It
  signs the catch-up tags v0.0.21 to v0.0.28 and later releases.

## [0.0.28]

### Added

- **oxml social card and hero**:
  - `clients/oxml/v1/og/home.png` (1500x1000, with `.webp` and `.avif`
    variants): a new card built from the `<o/>` mark with the oxmllib.com
    title and tagline, for `og:image` and `twitter:image`.
  - `clients/oxml/v1/images/conny-schneider-xuTJZ7uD7PI-{320,480,640,768,960,1200}.webp`:
    the new oxmllib.com hero, Conny Schneider's "A blue background with
    lines and dots" from Unsplash (Unsplash License), centre-cropped to
    1200x672. Source, photographer and licence are recorded in
    `clients/oxml/v1/images/CREDITS.md`.

## [0.0.27]

### Changed

- **Release versions catch up.** `package.json` and `package-lock.json` move from 0.0.21 to 0.0.27, and this file now has one section per release. v0.0.22 to v0.0.26 shipped from `main` without a version bump, so they are tagged on their merge commits but have no GitHub release; this release carries their changes.

## [0.0.26]

### Fixed

- **oxml logo and favicon**: `clients/oxml/v1/logos/oxml.svg`, `clients/oxml/v1/favicon.ico` and `clients/oxml/favicon.ico` are re-synced from the oxmllib.github.io masters (34404e8). The placeholder "L" mark, labelled with the theme name `Lucid`, is replaced by oxml's `<o/>` mark with `aria-label="oxml"`, at the same URLs.

## [0.0.25]

### Fixed

- **Bots no longer reopen shipped releases**: `scripts/release/next-version.mjs` takes the current version from the highest of the latest `v0.0.*` tag and the newest merged `feat/v0.0.*` release PR, so merged-but-untagged releases (v0.0.21 to v0.0.24) are never targeted again. The compress-images, generate-manifest and marketplace-refresh workflows open no PR while a release PR is open; they leave a warning to fold the change in instead of resetting the open branch.

### Added

- **ADR 0005 (Proposed)**: plan to move cloudcdn.pro from Cloudflare Pages to Workers static assets, with the route-based cutover, the `workers.dev` preview, the zone changes, decommissioning and rollback.

## [0.0.24]

### Fixed

- **Short-lived 404s**: a missing path outside `/api/` now answers with `Cache-Control: public, max-age=60` instead of inheriting a long lifetime. Before, an asset requested before it was uploaded stayed 404 at the edge for days after deploy, including for crates.io, docs.rs and GitHub's image proxy. The zone cache rule "Cache Static Assets" also needs a 60 s status TTL for 404s and must respect the origin browser TTL; that change is applied in the Cloudflare zone, not in this repository.

## [0.0.23]

### Added

- **oxml, jspassgen and corral images** so each project loads its images from the CDN only:
  - `clients/oxml/v1/`: the logo (`logos/oxml.svg`, same bytes as the oxmllib.com copy), a 16, 32 and 48 px favicon drawn from it, and the README demo as an animated WebP (`images/demo.webp`, converted losslessly from the repo's `demo.gif` because GIF is not a served asset type).
  - `clients/jspassgen/v1/`: the logo (`logos/jspassgen.svg`) and a new 1200x630 social card (`og/home.png`) for docs.jspassgen.com.
  - `clients/corral/v1/`: the logo (`logos/corral.svg`), the docs favicon and a new 1500x1000 social card (`og/home.png`) for corralctl.

## [0.0.22]

### Added

- **Tunnelward brand assets** at `clients/tunnelward/v1/`: the logo (`logos/tunnelward.svg`), the title and banner, the 180, 192 and 512 px icons and the favicon, so tunnelward.com and the Tunnelward READMEs load every image from the CDN. The logo is an original vector drawing made for this release, with no third-party artwork.

## [0.0.21]

### Changed

- **nanoid comes from npm again.** The `nanoid@^3.3.0` override resolves to upstream 3.3.20 instead of the vendored `vendor/nanoid-3.3.18.tgz`, which is removed. Dependabot's npm updater copies only the manifests, so it could not find the tarball behind the `file:` override and failed on every run. 3.3.20 passes `npm audit --audit-level=high`.
- **cross-spawn comes from npm as well.** The root and `mcp/` dev dependency is upstream `cross-spawn` 7.1.2 instead of the in-house `vendor/cross-spawn` rewrite, which is removed with its tarballs and test; the dev tree gains `isexe`, `path-key`, `shebang-command`, `shebang-regex` and `which`. The MCP image no longer copies `mcp/vendor`.
- **minimatch is held at 11.0.10 or later**, clearing the low-severity cache-key advisory on 11.0.6 to 11.0.9. `npm audit` now reports nothing in the root or `mcp/`.

### Added

- **crypto-service package logos** at `clients/crypto-service/v1/logos/<package>.svg` for the 14 packages that have one (crypto-api to crypto-wasm), so the package READMEs and docs.crypto-service.co can load them from the CDN instead of raw.githubusercontent.com.

### Fixed

- **The OpenAPI description of `GET /api/logs` matches the handler.** It documented `stream`, `since` and a `{records, count, cursor}` body, but `functions/api/logs.js` reads `tail`, `days`, `level` and `limit` and answers `{Period, Entries, Count, DateFetched}`, so clients built from the spec (the generated TypeScript `GetLogsQuery`, for one) sent parameters the API ignores and looked for fields it never sends. The spec, the one-shot `scripts/add-missing-openapi.mjs` that first wrote it, and the generated clients in `cdn/en/api-reference/clients/` now describe what the handler does, and `scripts/tests/logs.test.js` fails if they drift again. Regenerating the clients also picks up the `POST /api/pipeline` description the Python client had missed.

### Security

- **A signed URL can no longer be valid for decades.** `GET /api/signed` refuses a correctly signed URL whose `expires` lies further ahead than `SIGNED_URL_MAX_TTL_SECONDS` (default 365 days; an unset or unusable value means the default, so a typo cannot lift the cap). A leaked URL now stops working within a year at most. **Breaking for long-lived URLs:** any URL already issued with an expiry more than 365 days ahead is refused from this release; set `SIGNED_URL_MAX_TTL_SECONDS` higher before deploying if such URLs must keep working. The README example now signs for one day instead of until 2030, and `SECURITY.md` describes the endpoint as it behaves (403 on every refusal, the `expires` parameter).

- **A signed URL can no longer be stretched to another path or a longer life.** `GET /api/signed` verifies the HMAC of `${path}:${expires}` but read `expires` with `parseInt`, which ignores trailing text. A URL signed for a path holding `:<digits>`, such as `/files/a:4102444800-notes.txt`, also verified as path `/files/a` with expires `4102444800-notes.txt:<exp>`, valid until 2100. `expires` must now be plain decimal digits. A percent-encoded dot (`%2e`) in the path is refused as well, since `new URL()` decoded `%2e%2e` into a `..` segment after the traversal check. Correctly formed signed URLs are unaffected. `scripts/tests/signed-forgery.test.js` reproduces both and fails on the old handler.

## [0.0.20]

### Fixed

- Cache non-degraded fuzzy fallback responses in `functions/api/search.js` when
  `AI.run` and `VECTOR_INDEX.query` complete with zero vector matches above
  `0.5`, preventing repeated queries (such as `q=quantum`) from re-running
  Workers AI embeddings and charging neurons on every request.

### Changed

- Refactor `functions/api/search.js` within all McCabe, SonarJS cognitive,
  Halstead difficulty, and function-length ceilings and prune its legacy entry
  from `eslint-suppressions.json`.

## [0.0.19]

### Fixed

- Prime all five `limit=10` `/api/search` cache keys (`banner blue`, `logo dark`,
  `icon svg`, `banking`, and `quantum`) in `.github/workflows/edge-load-smoke.yml`
  before running `scripts/tests/load.k6.js` so post-deploy `http_req_duration`
  `p(95)` measures steady-state edge cache delivery rather than cold Workers AI
  embedding inference.

## [0.0.18]

### Added

- Add machine-readable `SPDX-FileCopyrightText: 2026 Sebastien Rousseau` and
  `SPDX-License-Identifier: Apache-2.0 OR MIT` headers across all 357 source
  files (`functions/`, `scripts/`, `mcp/`, `workers/`, `cdn/`, `docs/`, `pkg/`,
  and workflows), enforced by `scripts/spdx-check.mjs` (`npm run lint:spdx` /
  `make spdx-check`) for OpenSSF Best Practices Gold `copyright_per_file` and
  `license_per_file` compliance.
- Document starter contributor tasks and `good first issue` / `help wanted`
  entry points in `CONTRIBUTING.md`.

## [0.0.17]

### Fixed

- Surface explicit HTTP/WAF and JSON error diagnostics in `cdn/en/dashboard/_login.js`
  instead of reporting `No passkeys registered.` when `POST /api/passkeys/auth/begin`
  is blocked at the edge, and only report `No passkeys registered.` when
  `allowCredentials` returns empty.
- Add `POST /api/passkeys/auth/begin` verification to `scripts/check-edge-headers.mjs`
  and document the `/api/*` and `/dashboard/*` Cloudflare Custom WAF exclusion in
  `docs/cloudflare-zone.md`.

### Added

- Add `GOVERNANCE.md`, `MAINTAINERS.md`, `SUPPORT.md`, `ROADMAP.md`,
  `docs/ASSURANCE-CASE.md`, and Developer Certificate of Origin (`Signed-off-by:`)
  documentation in `CONTRIBUTING.md` for OpenSSF Best Practices Silver alignment.

## [0.0.16]

### Security

- Add digest-pinned ClusterFuzzLite integration (`.clusterfuzzlite/Dockerfile`,
  `.clusterfuzzlite/build.sh`, `.clusterfuzzlite/project.yaml`) executing the
  deterministic `sanitizeSvg`, `parseCookies`, and `hmacVerify` parser fuzz
  harness for OpenSSF Scorecard `Fuzzing` compliance.
- Enforce offline OpenSSH detached `.sig` signature verification against
  `KEYS.asc` in `scripts/release/preflight.mjs` (`verifyArtifactSignature`) and
  document verification in `pkg/VERIFY.md` for OpenSSF Scorecard
  `Signed-Releases` compliance.

## [0.0.15]

### Added

- Add 6 original coastal and countryside landscape photographs by Sebastien
  Rousseau (`sebastien-rousseau-*.webp`) and 17 curated Unsplash License
  editorial photographs (`*-unsplash.webp`) across `stocks/images/`, together
  with all 92 pre-generated `-320`, `-640`, `-1200`, and `-1920` responsive WebP
  variants (115 WebP assets total) supporting `sebastienrousseau.com`,
  `Banking On AI`, `Banking On Quantum`, and `Banking On Cloud Native`.
- Regenerate `manifest.json` and `cloudcdn-paths.d.ts` with the expanded
  `stocks/images/` catalogue.

## [0.0.14]

### Added

- Advance portfolio compliance to `L3` (`23/23` applicable signals, `100%`) in
  `.compliance.yml`.
- Add `--manpage` (`cloudcdn-mcp(1)` derived from CLI definitions) to
  `@sebastienrousseau/cloudcdn-mcp` (`0.1.3`), `GNUmakefile` (`PREFIX`/`DESTDIR`
  FHS install contract and `make install-smoke`), generated Homebrew/AUR/Nix
  recipes under `pkg/` (`scripts/generate-pkg.mjs`), and `pkg/VERIFY.md`.
- Add Architecture Decision Records (`docs/adr/0001` through `0004`),
  `MIGRATION.md`, Markdown file-and-anchor verification
  (`scripts/link-check.mjs`), and OpenAPI + MCP SemVer/JSDoc verification
  (`scripts/semver-check.mjs`).
- Add `KEYS.asc` (OpenSSH allowed-signers verified offline in CI),
  `CITATION.cff`, and a digest-pinned `.devcontainer/` configuration.

## [0.0.13]

### Added

- Add `--help`, `--version`, and `--completions <bash|zsh|fish>` CLI options to
  `@sebastienrousseau/cloudcdn-mcp` (`0.1.2`), plus a digest-pinned non-root
  `Dockerfile`, `.dockerignore`, and `docs/packaging.md`.
- Add `mkdocs.yml`, `docs/index.md`, hash-pinned `docs/requirements.txt`, and a
  blocking `mkdocs build --strict` job in `.github/workflows/docs-lint.yml`
  (advancing portfolio compliance to `L2`).
- Add deterministic security parser corpus and mutation replay under `fuzz/`
  (`npm run test:fuzz`) covering `sanitizeSvg`, `parseCookies`, and
  `hmacVerify`.

### Changed

- Update `stocks/documents/2026-banking-architecture-whitepaper.pdf` to the
  expanded 16-page edition from `feat/whitepaper-pdf`.

## [0.0.12]

### Security

- Hold `minimatch` at `11.0.7` or later (`11.0.9` now resolves) for
  GHSA-cf2h-pxjq-68xw (CVE-2026-140008, quadratic wildcard compilation in
  `mergeRows`) and hold `ws` at `8.23.0` or later (`8.23.0` now resolves
  and deduplicates `miniflare`'s copy) for GHSA-37g9-w4hg-h9qr (memory
  exhaustion via unbounded automatic pong responses).

### Changed

- Dependencies: `@axe-core/playwright` `4.14.1`.

## [0.0.11]

### Security

- Add top-level `permissions: contents: read` defaults to `deploy.yml` and
  `release.yml` and grant `actions: read` on the OpenSSF Scorecard job so
  every workflow enforces least-privilege `GITHUB_TOKEN` defaults
  (`Token-Permissions` 10/10, clearing Scorecard alerts #79-#84).

### Changed

- Upgrade `vitest` and `@vitest/coverage-v8` in `mcp/` from `4.1.12` to
  `5.1.1` (matching the root suite and removing 16 transitive packages from
  `mcp/package-lock.json`) and update `wrangler` to `4.168.0`.
- Align `.github/dependabot.yml` with the local 7-day `min-release-age`
  policy (`cooldown: default-days: 7`) and group `vitest` + `@vitest/*`
  across major, minor, and patch updates while excluding them from
  `minor-and-patch`.
- Unify tag-based iteration resolution in `scripts/release/next-version.mjs`
  across `cron-refresh-dist.yml`, `compress-images.yml`, and
  `generate-manifest.yml`, and warm `/api/search?q=logo` before post-deploy
  `k6` smoke runs.

## [0.0.10]

### Security

- Replace `cross-spawn@^7.0.0` with a zero-dependency in-house module
  (`vendor/cross-spawn`) in both the root and `mcp/` lockfiles, clearing
  GHSA-ghv9-86vm-4v8m (CWE-78 Windows batch-file command injection) and
  removing five transitive dependencies.
- The MCP server (`mcp/`) now requires hono 4.13.16 or later and
  @hono/node-server 2.1.8 or later, so no version affected by
  GHSA-46wx-v44x-9hh2, GHSA-4m76-xfj5-7975, GHSA-3gg2-335m-rxc6,
  GHSA-h7mg-cq63-vhpq, GHSA-4h7h-rv7c-7m2v, GHSA-qv5m-9pm6-hqp3 or
  GHSA-jpvv-r467-5p4w can resolve.

### Added

- Portfolio repository standards alignment: `AGENTS.md`, `DEVELOPMENT.md`,
  `Makefile`, `.compliance.yml`, `.editorconfig`, `.markdownlint-cli2.jsonc`,
  `.github/pull_request_template.md`, `.github/ISSUE_TEMPLATE/`,
  `docs/POLICIES.md`, `docs/COMPARISON.md`, `docs/BENCHMARKS.md`,
  `scripts/readme-check.sh`, `.github/demo.tape` + `.github/demo.gif`,
  `docs-lint.yml`, OpenSSF Scorecard workflow (`scorecard.yml`), and the
  `mcp` test and advisory audit job in `test.yml`.
- Author copyright link (`rel="author"`) on all 28 localized homepages and
  the `/dist/` software marketplace footer.

### Changed

- Rewrite `README.md` to the canonical portfolio template and move
  `ARCHITECTURE.md` to `docs/ARCHITECTURE.md`.
- The k6 edge smoke test runs after each production deploy and daily
  (`edge-load-smoke.yml`) instead of on pull requests, warms the probed
  asset URLs once before measurement so cold POP fill does not trip the
  cached `edge_ttfb` budget, and marks expected unauthenticated `401` API
  probes in `load.k6.js`.
- `cron-refresh-dist.yml` resolves the next release branch from the latest
  `v0.*` git tag rather than an unreleased `package.json` version and
  follows the canonical PR description template.
- The marketplace catalogue lists newly published repositories and
  their latest npm, crates.io, PyPI and GitHub release versions.
- Dependencies: @playwright/test 1.65.1, @tailwindcss/cli and
  tailwindcss 4.3.5, eslint 10.15.0, vitest and @vitest/coverage-v8 5.1.1,
  wrangler 4.167.0, and CI actions (`codeql-action` 4.39.5,
  `create-pull-request`, shared pipelines), all pinned by commit SHA.

## [0.0.9]

### Security

- Public pages allow only same-origin scripts (`script-src 'self'`). The
  CSP hash for Cloudflare's injected bot-detection script is removed now
  that JavaScript Detections is off for the zone.

## [0.0.8]

### Security

- Clear `javascript:`, `vbscript:` and unsafe `data:` URIs in unquoted
  SVG attribute values, not only quoted ones, so an uploaded SVG cannot
  carry a script link (GHSA-83v7-xc9g-5frf).

## [0.0.7]

### Fixed

- Assets load on other domains again. A Cloudflare zone Transform Rule
  overrode the middleware's `Cross-Origin-Resource-Policy: cross-origin`
  with `same-site`, and Hotlink Protection returned 403 for `.png`, `.jpg`,
  `.gif` and `.ico` requested from other sites. Both are corrected in the
  zone; `docs/cloudflare-zone.md` records the zone state the site depends
  on.

### Security

- Hold @hono/node-server at 2.1.3 or later (GHSA-rmxm-3fg6-px4f) and qs
  at 6.16.1 or later (GHSA-6pq8-jhm2-2vcw) in the MCP server, and
  upgrade @modelcontextprotocol/sdk to 1.32.2.
- Hold minimatch at 11.0.1 or later in the site (GHSA-g3hv-75wg-m249,
  arrives through ESLint).

### Added

- `scripts/check-edge-headers.mjs` and the "Edge header check" workflow
  request live assets as a cross-site browser would, daily and after
  every deploy, and fail on a CORP, CORS, hotlink or security-header
  regression.
- ESLint with per-function complexity ceilings (cyclomatic 10, cognitive
  15, Halstead difficulty 30, 60 lines; 500 lines per file), a local
  Halstead rule, and a committed baseline of existing offenders
  (`eslint-suppressions.json`) that may only shrink. Linting now runs in
  CI.

### Changed

- Localised SEO descriptions meet the 120-character threshold in every
  locale; the marketplace catalogue is refreshed.
- wrangler and the GitHub Actions group are updated.

## [0.0.6]

### Security

- Redirect the Pages default host `cloudcdn-pro.pages.dev` to
  `https://cloudcdn.pro`, keeping the path and query string, so it no
  longer serves a public duplicate of the site and live API. GET and HEAD
  get a 301; other methods get a 308 so API writes keep their method and
  body. Per-deployment hosts (`<hash>.cloudcdn-pro.pages.dev`) and
  customer custom domains are not redirected.
- Upgrade proxy-addr to 2.0.8 in MCP server to remediate GHSA-jqcg-44mw-7w3h (CVE-2026-90711).
- Upgrade @modelcontextprotocol/sdk to 1.32.1 and source-map-js to 1.2.2 in MCP server to clear security advisories.
- Hold vite at 8.1.6 or later in the site and the MCP server (8.3.5 now
  resolves), hono at 4.13.11 or later in the MCP server (4.13.13), and
  ip-address at 10.7.4 or later in the MCP server, so no version affected
  by their advisories can install. The MCP server's vitest moves to 4.1.12
  for GHSA-qxg6-89mg-rqv8 and GHSA-xp26-3454-mjgp.
- Upgrade zod to 4.6.7 in the MCP server for GHSA-mrhx-c7xc-m3w5, where
  a large array could exhaust memory during validation. Tool behaviour
  is unchanged; the advertised input schemas no longer state
  `additionalProperties: false`, and unknown arguments are still dropped.
- Hold undici at 7.30.1 or later in the site (it arrives through
  wrangler and miniflare) for GHSA-4qv8-2p9j-2685, GHSA-f72v-6w45-q472
  and GHSA-xjj6-f33q-929c, and upgrade happy-dom to 21.0.4 for
  GHSA-834v-8h66-3h79. Hold fast-uri at 3.1.9 or later (it was pinned
  to 3.1.8) and body-parser at 2.4.0 or later in the MCP server for
  GHSA-w74x-v6f9-j3xg, GHSA-xhq7-xmqj-769h, GHSA-wjr9-j795-jxcr,
  GHSA-333x-w4r6-6crp and GHSA-27r3-jxmh-p828.

### Added

- Four photographs from the Oracle Financial Services Summit, London,
  2026-10-20, under `stocks/images/`: Dr Leda Glyptis on stage
  (`leda-glyptis-oracle-financial-services-summit-2026`), her keynote
  title slide (`leda-glyptis-modernisation-paradox-keynote-slide-2026`),
  the KPMG-sponsored panel (`oracle-financial-services-summit-panel-2026`)
  and the summit signage (`oracle-financial-services-summit-london-2026`).
  Each ships as WebP with -320, -640, -1200 and -1920 variants and no
  EXIF or GPS data. The stage and panel shots come from 1200 px phone
  exports, so their -1920 variants are Lanczos resamples with no added
  detail.

### Changed

- Reframe and re-crop Economist Enterprise Physical AI Summit 2026 photography
  and technical diagrams for editorial clarity, preserving complete diagrams,
  labels, and conference staging across responsive viewport variants.
- The MCP server is published as `@sebastienrousseau/cloudcdn-mcp` from
  0.1.1, so every package by the author sits under one npm scope.
  `@cloudcdn/mcp-server` stops at 0.1.0 and is deprecated. The
  `cloudcdn-mcp` command, the exports and the tools are unchanged; MCP
  host configs change `@cloudcdn/mcp-server` to
  `@sebastienrousseau/cloudcdn-mcp`.
- The MCP server reports its `package.json` version to clients instead
  of a hard-coded `0.1.0`.
- The MCP package declares `Apache-2.0 OR MIT`, the repository's licence,
  instead of `MIT AND Apache-2.0`, and ships both licence texts; 0.1.0
  listed a LICENSE file that was never packed.
- The MCP release workflow runs on Node 24 (npm 11, needed for trusted
  publishing) and skips the npm publish for a version npm already has.
- Upgrade development dependencies: @axe-core/playwright to 4.14.0,
  @playwright/test to 1.64.1, @vitest/coverage-v8 and vitest to 5.0.5,
  happy-dom to 21.0.3, and wrangler to 4.151.0.
- Update GitHub Actions workflow dependencies across CI pipelines.
- Align repository documentation, OpenAPI specification, and localized homepages across 28 languages with digital asset management (DAM) and autonomous agent positioning.

### Fixed

- Clear the three shellcheck findings actionlint reported in the deploy
  and UA-blocklist workflows. The blocklist report now reads the
  missing count from an environment variable, so an empty count skips
  the "How to act" section instead of failing the comparison.

## [0.0.5]

### Added

- Synchronise newly published GitHub releases and refresh marketplace versions.

### Changed

- Upgrade dependencies: wrangler to 4.146.0, @sebastienrousseau/skeletonic-stylus
  to 3.0.0 with refreshed vendored CSS assets, and vitest & @vitest/coverage-v8
  to 5.0.3.
- Update Playwright visual regression baselines for dashboard views to align
  with Skeletonic Stylus 3.0.0 styling.

### Security

- Resolve high-severity audit vulnerabilities via dependency overrides for
  @parcel/watcher, sharp, and source-map-js.

## [0.0.4]

### Added

- Publish the Bing Webmaster Tools ownership-verification file so the site can
  submit and monitor its sitemap without sharing Google Search Console data.

## [0.0.3]

### Added

- Publish deterministic social-preview artwork in PNG, WebP, and AVIF.
- Describe CloudCDN as `SoftwareSourceCode` with structured JSON-LD metadata.
- Generate reciprocal sitemap entries for every localized homepage.
- Document sitemap registration and repeatable branded and category search
  measurement in Google Search Console and Bing Webmaster Tools.

### Changed

- Position the homepage around self-hosted CDN and digital asset management
  capabilities without volatile infrastructure or test counts.
- Clarify the dual Apache-2.0 or MIT licensing terms and make Apache-2.0 the
  repository's GitHub-detectable primary licence.

## [0.0.2]

### Added

- Discover every owned, public, non-fork GitHub repository with a published
  latest release and include it in the `/dist/` marketplace catalogue.
- Show GitHub release versions and provide release download or release-page
  commands alongside npm, crates.io, and PyPI installation options.

### Changed

- Authenticate scheduled GitHub catalogue lookups and synchronise newly
  published repositories before refreshing registry versions.
- Route automatic catalogue, image, and manifest updates through the single
  next-version release branch.

### Fixed

- Keep visual regression snapshots out of automatic image conversion and
  avoid dependency-manifest and unmatched-path failures in that workflow.

## [0.0.1] - 2026-10-01

### Fixed

- Cleared the root and MCP dependency advisories, including the `sharp`,
  `undici`, Hono, `ip-address`, `fast-uri`, and Vitest findings.
- Restored `account_cap_set` by adding a public PATCH helper to the MCP API
  client and covering all account tools at the package's 100% threshold.
- Repaired the visual regression runner so it serves every repository asset
  root and exercises the current Assets, Upload, and Insights dashboard.
- Pinned reusable CI workflows and GitHub Actions to immutable commits.
- Confined batch uploads to the `clients/` and `stocks/` asset roots so
  storage credentials cannot modify application or workflow files.
- Made WebAuthn assertion verification mandatory and removed the legacy
  credential-ID-only authentication fallback.
- Corrected atomic usage limits so an operation cannot take an account past
  its configured cap.
- Encrypted new webhook signing secrets, redacted them from API responses,
  and removed them from queue messages.
- Made visual regression failures block CI and added an explicit Cloudflare
  compatibility date.
- Locked the accessibility test dependency and made load-test budget failures
  block CI instead of reporting a successful job.

### Changed

- Reserved `v*` tags for CloudCDN releases and moved future MCP package tags
  to the `mcp/v*` namespace.

### Sprint 17 — quota crisis, bot defenses, pre-rendered variants, hardening (2026-06-21 → 2026-06-24)

The biggest sprint to date: 21 PRs (#97-#117) over four days, triggered by hitting Cloudflare's Free-tier 100k/day Worker request cap and ending with a sub-1% bot-traffic baseline + Workers Paid migration. Validated by Cloudflare analytics: midnight UTC spike dropped from 51,722 requests / 6.98 GB on Jun 23 to 204 requests / 7 MB on Jun 24 — **−99.6% / −99.9%**.

#### Added

- **Five-layer defense stack on `/api/transform`, `/api/auto`, `/api/signed`.** Auth gate (cdn_session cookie OR AccountKey/AccessKey header), 37-pattern AI-crawler UA blocklist, Referer hotlink check, multi-tier per-IP rate limit (60/min, 1k/hr, 5k/day), monthly global cap. `/api/signed` deliberately session-FREE — the HMAC signature IS the auth; only the bot UA filter applies (PRs #103, #104, #107, #108).
- **UA blocklist + Referer guard on `/api/lqip`, `/api/blurhash`, `/api/search`, `/api/chat`.** Same defenses extended to the four other public AI/image endpoints. Single source of truth: all endpoints import `matchedBotUa` and `isAllowedReferer` from `transform.js` (PR #109).
- **Pre-rendered responsive variants** under `stocks/images/*-{320,640,1200,1920}.webp` and `clients/**/banners,titles/*-{320,640,1200,1920}.webp` — 1,680 variants generated by `scripts/dist/generate-responsive-stocks.mjs`. Public pages now use `<picture>` srcsets that bypass `/api/transform` entirely. CI gate (`responsive-variants` job) fails any PR that adds a source without its variants (PRs #105, #106, #112).
- **`UsageMeterDO` Durable Object** for per-account billable-spend tracking with atomic check-and-increment (`addIfBelow`). New `recordUsage()` helper fans out to DO + RATE_KV cache + Analytics Engine. Wired into `/api/assets/process` with cost estimates per call. Standalone Worker at `workers/usage-meter/` (PRs #97, #100).
- **Workers Logs WebSocket bridge** (`_workers_logs_bridge.js`) with `?source=workers|audit|auto` dispatch on `/api/logs/tail`. Default stays `audit` (D1-backed poll); `workers` opts into the Workers Logs WebSocket when `CF_API_TOKEN` + `CF_ACCOUNT_ID` secrets are set (PR #91 → carried forward into Sprint 17 via downstream changes).
- **5 new account-mutation MCP tools** (`explain_cache_miss`, `account_cap_get/set`, `account_zone_list/provision`). Total MCP surface grows from 42 to 50 tools, including 3 new admin mutations (`purge_cache`, `deploy_function`, `get_analytics`) (PR #91 v2 + #100).
- **`POST /api/assets/process`** "drop image, get the pipeline" endpoint chaining moderate + transform variant URLs + signed URL + optional eager alt-text/smart-crop (PR #91 v2).
- **`onRequestHead` aliases** on 9 public GET endpoints (`/api/transform`, `/api/auto`, `/api/signed`, `/api/lqip`, `/api/blurhash`, `/api/search`, `/api/stream`, `/api/assets`, `/api/assets/metadata`) via new `headFromGet()` helper in `_shared.js`. Closes the Pages-Functions-doesn't-auto-alias-HEAD-to-GET gap that PR #102 only partially fixed for `/api/health` (PR #109).
- **Weekly AI-crawler drift check** (`.github/workflows/sync-ua-blocklist.yml`) — Mondays 06:00 UTC, fetches `ai-robots-txt/ai.robots.txt`, posts step summary with patterns not in our local blocklist. Surfaces drift; doesn't auto-PR (manual review per pattern — false-positive risk). 158 upstream entries today vs our focused 37 (PR #115).
- **Personal portrait** `stocks/images/sebastienrousseau.webp` (1597×1597 webp q92) + responsive variants matching the convention from Sprint 14 (PR #112).
- **`SECURITY.md`-linked private vulnerability reporting** enabled at the repo level. Secret scanning + push protection on. Required status checks on `main` (7 contexts). Squash-merge enforced (rebase + merge-commit disabled); auto-delete branch on merge.

#### Changed

- **`/api/transform` is no longer public** — requires `cdn_session` cookie OR `AccountKey`/`AccessKey` header. Public pages never need it anymore (they use the pre-rendered variants). Documented external embeds break: there are none in this repo (verified). Dashboard's Transform Playground keeps working (session-gated already) (PR #107).
- **BLOCKED_UA_PATTERNS migrated from string[] to RegExp[]** (37 patterns) covering every published AI-training crawler as of 2026-06. Audit-fixed: 1 bug (leading space in `/ BingPreview/i`), 5 redundancies removed, 6 risky patterns dropped (`/oBot/i` matched Roboto font, `/Gemini/i` matched apps named Gemini, etc.), 12 new crawlers added (PR #114).
- **Login throttle** now also caps per-email (5 failed attempts per 15 min) independent of source IP — defeats distributed credential stuffing where a botnet spreads attempts across IPs (PR #110).
- **Signup throttle** adds per-email limit (3 attempts per 24 h) — makes mass email enumeration take 8+ years instead of 20 hours, while preserving the 409 + clear "email_exists" message for legitimate users (PR #111).
- **K6 load test refuses to hit production** without two explicit env vars: `BASE_URL=https://cloudcdn.pro` AND `I_KNOW_THIS_HITS_PROD=1`. Default `BASE_URL` is now `http://localhost:8788`. Root-cause of two ~50k-request spikes on 2026-06-22 that burned the Free-tier quota (PR #99).
- **`/api/logs/tail` poll interval** 5 s → 30 s + 10-min idle disconnect. A single forgotten tab dropped from 17,280 req/day to 2,880 — and 0 after the disconnect kicks in (PR #98).
- **Cache-Control headers** on 4 dashboard-polled insights endpoints (`summary`, `errors`, `geography`, `top-assets`) — `private, max-age=60` or `300`. Browser cache; not edge cache (responses are auth-gated, can't risk cross-account leak) (PR #98).
- **GitHub Actions** bumped: `actions/checkout` 6→7, `github/codeql-action` 3→4, `peter-evans/create-pull-request` 7→8, plus minor-and-patch group (PRs #93-96).

#### Fixed

- **Cloudflare Worker quota exhaustion** (Error 1027 surfacing as 404s on `/api/*`). Root cause: no `_routes.json`, so every request — including 735 webp images — invoked the 525-line `_middleware.js`. Added `_routes.json` to bypass the Worker for `/cdn/*/dist/*`, `/cdn/shared/*`, `/favicon.*`, `/.well-known/*`, sitemap, robots (PR #98). Combined with the k6 seatbelt (PR #99) and Workers Paid upgrade, restored normal operation.
- **`/api/health` returned 404 on HEAD requests.** Pages Functions doesn't auto-alias HEAD to GET. Uptime monitors that defaulted to HEAD were false-alarming + still consuming Worker invocations. Added `onRequestHead` (PR #102; extended to 9 endpoints in PR #109).
- **`SIGNED_URL_SECRET` not propagated to the live deployment** even after `wrangler pages secret put`. Cloudflare Pages binds secrets at deploy time — a fresh deploy (via `gh workflow run deploy.yml`) fixed it.
- **Catalogue refresh PR #92** (auto-generated marketplace versions, sitting since 2026-06-22) finally merged.

#### Security

- **All 5 ADR-11 banned per-request KV counters retired** (`/api/analytics`, `/api/signed`, `/api/chat` ×2, `/api/transform`). Migrated to `RateLimiterDO` (via `checkRateLimit` helper) or `UsageMeterDO` (via new `addUsageIfBelow` primitive). Each was burning the 1000-writes/day Free-tier KV quota in under 30 minutes on a hot zone (PR #100).
- **Synthetic placeholder host in OpenAPI examples** — all 24 `https://cloudcdn.pro/api/...` URLs in `cdn/en/api-reference/openapi.json` rewritten to `https://<your-zone>.cloudcdn.pro/api/...`. AI-training crawlers extracting and executing the example URLs hit DNS failure (zero Worker invocations). Plus `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` stamped on `/api-reference/*` responses (PR #101).
- **2 CodeQL alerts closed** (`actions/missing-workflow-permissions` on `test.yml` and `sync-knowledge.yml`). Both workflows now declare `permissions: contents: read` at the top level; jobs needing more declare inline (PR #113).
- **0 open CodeQL alerts** + **0 open Dependabot vulnerability alerts** at end of sprint.

#### Performance

- **Signup post-success writes** moved off the response path via `context.waitUntil(Promise.all([...]))` — three D1 writes that previously added ~150-300ms p99 to every signup now happen in the background (PR #116).
- **Bandwidth on `/api/transform`** dropped −99.9% at the 2026-06-24 00:00 UTC spike window vs the prior day — validated by Cloudflare analytics.
- **Workers Paid** upgrade ($5/month base, 10M req included). At current traffic (~200k/day worst case = ~6M/month) you'd use 60% of included quota. Spending hard cap can't be set via dashboard; Cloudflare's $0-overage feature for Workers Paid is API-only (separate ticket to enable).

### 2026-06-19 — Sprint 16

Carry-over polish from Sprint 15: CSP allowlisting for Cloudflare Bot
Fight Mode, weekly auto-refresh of the marketplace catalogue, and
contributor-facing docs for the new dist surface. To be expanded as
commits land.

#### Added

- **`.github/workflows/cron-refresh-dist.yml`** — Monday 06:00 UTC
  cron + manual `workflow_dispatch` that re-runs the dist catalogue
  generator and opens a PR if any version drifted. Keeps the
  marketplace fresh without a developer touching it.
- **CONTRIBUTING.md → "Adding a package to the /dist/ marketplace"** —
  step-by-step for adding a new entry to
  `scripts/dist/packages-catalogue.json`, with required fields,
  registry types, and the regen workflow.

#### Fixed

- **CSP allowlist for the Cloudflare Bot Fight Mode inline script.**
  The edge injects a `window.__CF$cv$params` tracker into every HTML
  response *after* our middleware runs, which was tripping our strict
  `script-src 'self'` and blocking JS execution on every page. Pinned
  the SHA-256 of that script
  (`sha256-bLMLQj3mmbsmSm8i3lRrYupyQ5KpfcMro/AiKyc/Y5I=`) in
  `functions/_middleware.js`. Two new middleware tests guard against
  regressions; the cleaner long-term fix is to disable
  "JavaScript Detections" under Cloudflare → Security → Bots.

## 2026-06-17 — Sprint 15 — cleanup, open-source, release pipeline

### Added (dist marketplace)

- **Setapp-style `/dist/` marketplace.** Replaces the two-package
  hardcoded list with a discovery surface that catalogues every
  published software product. Featured hero card + nine
  category-grouped grids (ISO 20022, Cryptography, Static Sites,
  YAML Ecosystem, CLI Tools, AI & Agents, Rust Libraries, Web &
  Styling, Workstation). Per-card: logo, name, version, registry
  badges (npm / crates.io / PyPI / GitHub Releases) with deep links,
  OS-aware install command + Copy button.
- **`scripts/dist/packages-catalogue.json`** — hand-curated source of
  truth covering 44 packages across the four registries.
- **`scripts/dist/generate-dist-catalogue.mjs`** — fetches the latest
  version from every declared registry in parallel (bounded
  concurrency), picks a primary version following npm > crates.io >
  PyPI > GitHub Releases priority, and emits
  `cdn/en/dist/_dist.json` for the page to consume.
- **`scripts/tests/dist-catalogue.test.js`** — 12 tests covering the
  catalogue's structural invariants (unique slugs, valid category
  refs, registry types, install-command presence, tagline length)
  plus generator behaviour (per-registry parsing, primary-version
  selection, 404/network failure handling).

### Added (release pipeline)

- **`.github/workflows/release.yml`** — tag-triggered workflow that
  publishes `@cloudcdn/mcp-server` to npm with **sigstore provenance**
  attestation (`npm publish --provenance`). Requires `NPM_TOKEN` repo
  secret. Verifies `mcp/package.json` version matches the pushed tag
  and runs the mcp coverage gate before publishing.
- **`docs/STATUS.md`** — operator transparency doc grounded in the
  live `/api/health?deep=1` endpoint rather than a third-party status
  page. Documents internal SLO targets, the AI-quota fallback design,
  and how to read an incident.
- **CodeQL Actions coverage** — new `codeql-actions` job in `test.yml`
  scans `.github/workflows/*.yml` for script-injection and unsafe-ref
  patterns via the `security-extended` query pack. Complements the
  existing JavaScript CodeQL analysis run by the reusable security
  pipeline.

Polish toward top-decile open-source signal: zero stale numbers in
headline docs, the MCP package overhauled to library-grade publication
standard, every empty placeholder filled with a single source of truth,
release pipeline in place with sigstore provenance.

### Added

- **`@cloudcdn/mcp-server`** — first publishable revision of the MCP
  package. Adds `exports` map (`/server`, `/api-client`), `bin`,
  `files` allowlist, runnable `examples/` (quickstart-stdio,
  programmatic-embed, semantic-search, cache-purge, transform-image),
  JSDoc on every public surface, and a `test:coverage` script.
- **MCP test suite expanded** from 91 to 133 tests across 13 files:
  direct units for `assets`, `webhooks`, `tokens`, `logs`,
  `resources`, plus the `index.js` entry point, plus branch-coverage
  gap fillers in `api-client`, `ai`, `core`, `delivery`, `storage`.
  100% statements / branches / functions / lines gated in
  `mcp/vitest.config.js`.
- **New client zones**: `acmt001`, `euxis`, `inclusio`, `stratos`,
  plus `sebastienrousseau/v2`. Manifest now indexes 1,824 assets.
- **Filled CDN README stubs** for `clients/cmn`, `clients/common`,
  `clients/dotfiles/v1`, `clients/dotfiles/v2` — each describes
  whether the directory is a tenant zone or a shared library.

### Changed

- **Hardened `webhook_delete` and `token_revoke`** to pass `id` as a
  URL-encoded query param via the api-client rather than interpolating
  it into the URL string. Defensive against ids with reserved chars.
- **Refreshed root README** to live source-of-truth counts: 3,190
  tests across 72 suites (was 2,994), 1,824 manifest assets (was
  1,647), 65 tenant zones + 2 shared libraries (was 59), 42 MCP tools
  and 6 resources (was 22 + 3), 36 edge API endpoints (was 38).
- **Hot-path dependency bumps** (Dependabot): `actions/checkout` 6.0.2
  → 6.0.3, `sharp` 0.34.5 → 0.35.1, `@vitest/coverage-v8` 4.1.7 →
  4.1.9, `vitest` 4.1.7 → 4.1.9, `happy-dom` 20.9.0 → 20.10.3,
  `tailwindcss` + `@tailwindcss/cli` 4.3.0 → 4.3.1.

## 2026-05-14 — Sprint 14

End-to-end strict CSP, dashboard hardening, and the first **Stratos** CLI
release. `apiVersion` unchanged at `2026-04-01`.

### Added

- **Stratos v0.1.0** — official CloudCDN CLI shipped at
  `https://cloudcdn.pro/dist/stratos/`. Single-file Node ≥ 18 script
  (`stratos.mjs`) plus `install.sh` / `install.ps1` with pinned
  SHA-256 verification. Commands: `version`, `health [--deep]`,
  `purge <url|--tag|--everything>`, `signed <path> --expires`,
  `assets [--project= --format= --page=]`. One-liner installer:

  ```bash
  curl -sL https://cloudcdn.pro/dist/stratos/install.sh | bash
  ```

- `functions/dist/_middleware.js` PUBLIC_ARTIFACT_RE bypass so the
  install one-liner reaches `/dist/<pkg>/install.{sh,ps1}` and
  artifact files without the dashboard session check.
- `cdn/en/dist/_dist.js` rewritten to advertise real Stratos +
  static-site-generator (`sebastienrousseau/static-site-generator`)
  packages, with byte-accurate sizes and SHA-256s.
- `npm run` ops scripts: `build:all`, `health`, `secrets:list`,
  `secrets:set`, `ci:status`, `ci:alerts`, `lint:csp`.
- 14 new tests across `_middleware.js` and `_shared.js` to close 100%
  coverage gate after adding them to the gated file list.

### Changed

- **Strict Content-Security-Policy** site-wide. `script-src 'self'`
  enforced; public pages and dashboard now share an identical CSP
  header. Inline scripts externalised into 5 new files: chat widget
  (`/shared/widgets/chat.js`), homepage lang switcher
  (`/shared/homepage-lang-switcher.js`), dashboard login (`/dashboard/
  _login.js`), passkey setup (`/dashboard/_setup-passkey.js`), upload
  tab (`/cdn/en/dashboard/_upload-tab.js`), upload page (`/cdn/en/
  dashboard/_upload-page.js`), dist page (`/cdn/en/dist/_dist.js`).
  Plus the new Stratos package script (`/cdn/en/dist/stratos/
  _dist.js` content moved into `/cdn/en/dist/_dist.js`).
- 6 inline `onclick`/`onchange`/`oninput` attributes in the dashboard
  upload UI converted to event delegation listeners attached on
  `DOMContentLoaded`.
- `JsonErrorResponse` OpenAPI schema rewritten to reflect the
  `legacyErrorJson()` envelope (`error` + `HttpCode` + `Message` +
  `requestId` + `timestamp` + `apiVersion`).
- Top nav alignment switched to Apple-style `flex: 1` centring (was
  `margin: 0 auto`, off-centre with asymmetric brand/CTA widths).
- README points at SECRETS.md and documents `/api/health?deep=1`.

### Fixed

- `/dist/` was rendering `Detected: detecting...` because its inline
  script and the dynamically-injected `onclick="copyCmd(this)"` were
  blocked by strict CSP. Externalised to `_dist.js`; copy button
  uses `data-action="copy"` + delegated listener.
- Curl-stdout vs `-o file` SHA mismatch on Stratos artefacts —
  documented and pinned SHAs to the `-o`-pattern (matches git source).

### Security

- `functions/_middleware.js` global CSP now: `script-src 'self';
  style-src 'self' 'unsafe-inline'; base-uri 'self'; form-action
  'self'; frame-ancestors 'none'; object-src 'none';
  upgrade-insecure-requests`.
- Coverage gate expanded to include `functions/_middleware.js` and
  `functions/api/_shared.js`; both at 100%.

## 2026-05-13 — Sprint 13

Background-removal stub, OpenAPI cleanup, dashboard XSS hardening, and
the entire CodeQL backlog cleared.

### Added

- `POST /api/ai/background-remove` — 501 Not Implemented stub plus
  MCP tool. Documents the endpoint shape while Workers AI lacks a
  segmentation model. ([914a291])
- `SECRETS.md` — single-page operator reference for every env var,
  binding, and secret the runtime consumes, with the wrangler command
  to set each. ([16c2e66])
- A `defer`-attached `<script src="/shared/widgets/chat.js">` for the
  chat widget; previously inline.

### Changed

- `functions/api/pipeline.js sanitizeSvg` rewritten as a string-walker
  state machine; no regex over tag names. Fixes
  `js/incomplete-multi-character-sanitization` and `js/bad-tag-filter`
  CodeQL flags. ([eb1a37e])
- URI denylist extended to cover `vbscript:` and broad `data:`
  subtypes (only inert binary image types are allowed). ([9b845d7])

### Fixed

- 32 open CodeQL alerts closed (28 `js/xss-through-dom` across locale
  files + 4 `js/incomplete-multi-character-sanitization` /
  `js/bad-tag-filter` on `pipeline.js`). ([2cd8eb5], [eb1a37e],
  [9b845d7])
- Dashboard copy-to-clipboard snippet for `<img src>` now
  HTML-escapes the URL — previously broke for the one `&`-named
  asset (`henry-&-co-2059736.webp`). ([81c0a0d])
- Upload page SVG preview switched from `innerHTML = svgText` to
  `<img src="blob:...">` to prevent self-XSS from a malicious
  dropped SVG. ([2583b46])
- Spotlight search dropped inline `onclick` for event delegation;
  upload-result commit line built via DOM ops. ([c3453e0], [f6fc3c9])

### Security

- Minimal CSP shipped: `base-uri 'self'; form-action 'self';
  frame-ancestors 'none'; object-src 'none';
  upgrade-insecure-requests`. ([7cf015e])

## 2026-05-13 — Sprint 12

Cryptographic WebAuthn verification with a safe rollout flag.

### Added

- `verifyAssertion()` in `functions/api/passkeys/index.js` — full
  Level 2 WebAuthn assertion verify (clientDataJSON type/origin/
  challenge + signature over `authData || sha256(clientDataJSON)`).
  Supports ES256 (P-256) and RS256, with DER → raw signature
  conversion for ECDSA. ([4c595be])
- `PASSKEY_STRICT_VERIFY` env-gated knob — when `"1"`, real
  verification failures return 401; default loose mode logs and
  accepts to make rollout safe. ([3bd0488])

### Changed

- Stale `Path=/dashboard` session cookie cleared on every successful
  passkey login (matches the password-login flow).

## 2026-05-13 — Sprint 11

KV-quota fire (passkey lockout), error envelope migration, expanded
image format chain, and the health-probe deep mode.

### Added

- **Animated AVIF (`.avifs`), animated WebP, APNG, GIF, HEIC, HEIF**
  added to `/api/auto` format negotiation. Accept-gated so non-Apple
  clients don't waste probes on HEIF. ([80989ad])
- **`GET /api/health?deep=1`** — exercises every binding (ASSETS
  manifest fetch, RATE_KV probe, AI/Vectorize/DO/WAE/Queue shape
  checks) and returns 503 when a required binding is missing or
  broken. ([33d600b])
- `legacyErrorJson()` envelope helper in `_shared.js` — preserves
  the legacy `{ error: "<string>" }` body for back-compat and
  layers the standard envelope (HttpCode, Message, requestId,
  timestamp, apiVersion) on top.

### Changed

- 5 endpoints migrated to the envelope: `/api/purge`, `/api/stream`,
  `/api/auto`, `/api/analytics`, `/api/transform`. ([b8670a2])

### Fixed

- **Passkey login fixed** after a KV-quota outage:
  1. `/api/passkeys/*` handlers now return structured JSON 500
     instead of letting exceptions crash the Worker. ([80959ce])
  2. WebAuthn challenges moved off KV onto a stateless HMAC
     scheme — no `kv.put()` per `authBegin`, so the daily KV
     write quota can no longer DoS sign-in. ([cba735f])
  3. signCount/lastUsedAt KV write made fail-soft so login
     succeeds even when KV is over quota. ([bab2699])

[80959ce]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/80959ce
[cba735f]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/cba735f
[80989ad]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/80989ad
[33d600b]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/33d600b
[bab2699]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/bab2699
[4c595be]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/4c595be
[3bd0488]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/3bd0488
[914a291]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/914a291
[16c2e66]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/16c2e66
[2cd8eb5]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/2cd8eb5
[eb1a37e]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/eb1a37e
[9b845d7]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/9b845d7
[81c0a0d]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/81c0a0d
[2583b46]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/2583b46
[c3453e0]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/c3453e0
[f6fc3c9]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/f6fc3c9
[7cf015e]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/7cf015e
[b8670a2]: https://github.com/sebastienrousseau/cloudcdn.pro/commit/b8670a2
