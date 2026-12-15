import { execSync } from 'node:child_process';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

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

export default withNextIntl({
  poweredByHeader: false,
  transpilePackages: ['@gap/ui'],
  /* The display state is read from Postgres in a server component (order 027).
     `pg` is a Node package with a native-free but dynamic require path, so Next
     keeps it out of the bundle and loads it from node_modules at run time. */
  serverExternalPackages: ['pg'],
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
  async headers() {
    return [{ source: '/:path*', headers: [{ key: 'x-gap-build-sha', value: sha }] }];
  },
});
