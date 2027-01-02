import { execSync } from 'node:child_process';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { assertPhaseGate } from './scripts/phase-gate.mjs';
import { PREVIEW_ROBOTS_HEADER, isPreviewDeployment } from './scripts/preview-mode.mjs';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/* A platform build command may call `next build` directly instead of the
   package script. On a Vercel production/preview deployment (or an explicit
   public/preview phase anywhere) the phase gate therefore runs while the
   config loads, before any page is built. Local/private builds keep using
   the package-script gate and are not forced to declare a phase. */
if (
  ['production', 'preview'].includes((process.env.VERCEL_ENV ?? '').trim().toLowerCase()) ||
  ['public', 'preview'].includes((process.env.GAP_PHASE ?? '').trim().toLowerCase())
) {
  assertPhaseGate();
}

/**
 * The commit this build was made from. It is exposed twice: as the x-gap-build-sha
 * response header on every route, and inlined as NEXT_PUBLIC_GAP_BUILD_SHA so the measure
 * page can print it. A screenshot and a Lighthouse report then carry their own head
 * instead of relying on a filename or a note written afterwards.
 */
function buildSha(): string {
  if (process.env.GAP_BUILD_SHA) return process.env.GAP_BUILD_SHA;
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

const sha = buildSha();

/**
 * WP38: the installable-app wiring, kept in one place instead of scattered across
 * route handlers.
 *
 *  - `/sw.js` must not be cached by the HTTP cache. A service worker that a CDN
 *    or the browser keeps for hours is a worker the next deploy cannot replace,
 *    so the file that carries the caching rules is itself never cached.
 *  - `Service-Worker-Allowed: /` lets the worker at the origin root claim the
 *    whole origin even if its scope is ever narrowed by its path.
 *  - The manifest is a stable, versioned file: an hour of caching keeps it off
 *    the critical path without leaving an installed app pointing at an old icon
 *    set for a day.
 *
 * Nothing here adds bytes to a route bundle: both files are static, and the
 * registration script loads after `load` (components/ServiceWorkerRegister.tsx).
 */
function withPWA(config: NextConfig): NextConfig {
  const base = config.headers;
  return {
    ...config,
    async headers() {
      const inherited = typeof base === 'function' ? await base() : (base ?? []);
      return [
        ...inherited,
        {
          source: '/sw.js',
          headers: [
            { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
            { key: 'Service-Worker-Allowed', value: '/' },
          ],
        },
        {
          source: '/manifest.json',
          headers: [{ key: 'Cache-Control', value: 'public, max-age=3600' }],
        },
        {
          source: '/offline.html',
          headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
        },
      ];
    },
  };
}

export default withNextIntl(
  withPWA({
    poweredByHeader: false,
    transpilePackages: ['@gap/ui'],
    /* The display state is read from Postgres in a server component (order 027).
     `pg` is a Node package with a native-free but dynamic require path, so Next
     keeps it out of the bundle and loads it from node_modules at run time. */
    serverExternalPackages: ['pg'],
    /**
     * The image optimizer may only fetch loopback sources that are not behind
     * the display gate. Catalogue pictures (`/cars/*`), section cards, AI
     * renders and the world map are answered by the gate route handlers,
     * which 404 a withheld picture; an optimizer request for one (the CI
     * failure was `/_next/image?url=/cars/840/car-audi-a6-....jpg` with a
     * WebP Accept header) made Next fetch its own origin over loopback,
     * receive the gate's refusal, and log an upstream-image failure for a
     * picture that was correctly withheld — and a served copy would sit in
     * the optimizer cache after the record withheld it. `localPatterns` is
     * an allowlist, so gated prefixes are refused before any fetch, while
     * optimization stays enabled for the ungated public artwork. No remote
     * source is allowed at all: every picture this site shows is its own
     * file or an uploaded photo served through the same-origin proxies.
     */
    images: {
      remotePatterns: [],
      localPatterns: [
        { pathname: '/icons/**' },
        { pathname: '/images/hero/**' },
        { pathname: '/models/**' },
        { pathname: '/studio/**' },
        { pathname: '/hdri/**' },
      ],
    },
    env: { NEXT_PUBLIC_GAP_BUILD_SHA: sha },
    /**
     * Every user agent gets its metadata in <head>, not streamed after the shell.
     *
     * Next 15 streams metadata: for a user agent it does not recognise as
     * HTML-limited, the resolved title/description tags are appended after the
     * body, which keeps the first byte early. The default list is search crawlers
     * and link unfurlers, so a browser gets the description late in the document.
     * Measured on the built app: </head> ends at byte 1296 and <meta
     * name="description"> sat at 8267, in the body, on every route.
     *
     * That is what Lighthouse's SEO category reads, so every URL scored 0.91-0.92
     * with "Document does not have a meta description" while the description was
     * in the document all along. The trade is a few milliseconds of first byte for
     * a tag every crawler, unfurler and audit reads from the head; the metadata
     * here is one statically imported JSON object per locale, not a request.
     */
    htmlLimitedBots: /.*/,
    /**
     * Every catalogue picture goes through the access gate (order 2026-12-29).
     *
     * `/cars/*` is a folder in `public`, and a public file is served by the filesystem
     * before any route can refuse it, so a picture withheld in the database stayed
     * downloadable at its own URL. `beforeFiles` is the one rewrite position the
     * framework applies before public files (routing order: headers, redirects, proxy,
     * beforeFiles, then public files), so the request is answered by
     * `app/api/media/cars/[...path]/route.ts`, which reads the record and returns 404
     * when it does not allow the file. The picture is not moved and not deleted: the
     * same URL serves it again the moment its record allows it.
     */
    async rewrites() {
      return {
        beforeFiles: [
          { source: '/cars/:path*', destination: '/api/media/cars/:path*' },
          /* The same direct-URL hole for the withheld public groups:
             section cards, AI renders (and their manifest), world map. */
          {
            source: '/images/sections/:path*',
            destination: '/api/media/public/images/sections/:path*',
          },
          {
            source: '/images/vehicles/ai/:path*',
            destination: '/api/media/public/images/vehicles/ai/:path*',
          },
          {
            source: '/images/maps/world-ne-110m.svg',
            destination: '/api/media/public/images/maps/world-ne-110m.svg',
          },
        ],
        afterFiles: [],
        fallback: [],
      };
    },
    async headers() {
      return [
        {
          source: '/:path*',
          headers: [
            { key: 'x-gap-build-sha', value: sha },
            { key: 'X-Frame-Options', value: 'DENY' },
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
            {
              key: 'Permissions-Policy',
              value: 'camera=(), microphone=(), geolocation=(), payment=()',
            },
            /* META-011 item 8: the browser headers every route carries. The preview policy
               below comes from scripts/preview-mode.mjs, which carries its own tests, so the
               header a browser gets and the header a test asserts cannot drift apart. */
            /* META-011: a preview deployment is never indexable. The header is what a crawler
               honours even when it has already fetched robots.txt somewhere else. */
            ...(isPreviewDeployment() ? [PREVIEW_ROBOTS_HEADER] : []),
          ],
        },
      ];
    },
  }),
);
