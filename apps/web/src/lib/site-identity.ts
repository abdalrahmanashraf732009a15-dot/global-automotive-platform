import type { Metadata } from 'next';

/* The site's public address, and the identity every route publishes about itself.
 *
 * Two defects this module exists to end, both measured on the production
 * deployment on 2026-12-29:
 *
 *  - every page published `http://localhost:3000` as its canonical, its og:url
 *    and its hreflang. The layout built metadataBase from
 *    `process.env.SITE_URL ?? 'http://localhost:3000'`, and no deployment ever
 *    set SITE_URL, so the fallback was what the world was told. A canonical that
 *    names localhost tells a crawler the real page is somewhere else, and nothing
 *    on the site can be indexed against its own address.
 *  - the layout declared `alternates.canonical = /<locale>` for every route, so
 *    every page that did not override it (/about, /community, /contact, /markets,
 *    /privacy, /services, /terms, ...) declared itself a duplicate of the home
 *    page, and every page inherited `openGraph.url = /<locale>` as well.
 *
 * So there is one function that resolves the address (and never answers
 * localhost in production), and one builder that produces a route's canonical,
 * its og:url and its hreflang from the same path, so the three cannot disagree.
 *
 * Nothing here is a request value: the address comes from the environment, and
 * every path is the route's own. That is what makes these pages prerenderable.
 */

/* The locales the site serves, in the order `routing.locales` declares them.
 * `src/i18n/routing.ts` stays the authority; the unit test reads that file and
 * fails when this list drifts from it, because a hreflang set that names a locale
 * the site does not serve is worse than no hreflang at all. */
export const SITE_LOCALES = ['en', 'ar'] as const;
export const SITE_DEFAULT_LOCALE = 'en';

/** What a developer sees at `next dev`, and the only localhost this module ever answers. */
const LOCAL_ORIGIN = 'http://localhost:3000';

function isLocalHost(host: string): boolean {
  const h = host.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.localhost');
}

/** An absolute http(s) origin with no path, query or fragment. Null for anything else. */
export function normaliseOrigin(value: string | undefined): string | null {
  const raw = (value ?? '').trim();
  if (raw === '') return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.pathname !== '/' && url.pathname !== '') return null;
    if (url.search !== '' || url.hash !== '') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Vercel hands these as a bare host (`name.vercel.app`), so they are read as https. */
function vercelOrigin(value: string | undefined): string | null {
  const raw = (value ?? '').trim().replace(/\/+$/, '');
  if (raw === '') return null;
  return normaliseOrigin(raw.startsWith('http') ? raw : `https://${raw}`);
}

/**
 * The address the site calls itself.
 *
 * The order puts the deployment's own identity first, so what a page publishes is
 * what the visitor is actually reading:
 *
 *  1. a preview deployment answers with its own preview URL (a preview that
 *     published the production address would be claiming to be a page it is not);
 *  2. `SITE_URL`, the public address of the site, set once on the deployment;
 *  3. `VERCEL_PROJECT_PRODUCTION_URL`, Vercel's own name for the project's
 *     production domain, so a Vercel deployment that never set SITE_URL still
 *     publishes a real address instead of localhost;
 *  4. localhost, outside production only: `next dev` runs there, and nothing else
 *     is true of it;
 *  5. a refusal. A production build with no address stops here, whatever the host:
 *     a build served on localhost (a local `next start`, or CI) states
 *     `SITE_URL=http://localhost:3000` for itself, and a real deployment states its
 *     public address. There is no silent localhost in production, because that
 *     silent localhost is the defect this module exists for.
 *
 * `NODE_ENV=production` alone is not a deployment, which is why the address is
 * never inferred from the platform: it is read from the environment, and the CI
 * workflows and `.env.example` say so out loud.
 */
export function resolveSiteOrigin(env: NodeJS.ProcessEnv = process.env): string {
  const production = (env.NODE_ENV ?? '') === 'production';
  const vercelEnv = (env.VERCEL_ENV ?? '').trim();
  const onVercel = (env.VERCEL ?? '').trim() === '1' || vercelEnv !== '';

  if (vercelEnv === 'preview') {
    const own = vercelOrigin(env.VERCEL_BRANCH_URL) ?? vercelOrigin(env.VERCEL_URL);
    if (own !== null) return own;
  }

  const explicitRaw = (env.SITE_URL ?? '').trim();
  if (explicitRaw !== '') {
    const explicit = normaliseOrigin(explicitRaw);
    if (explicit === null) {
      throw new Error(
        `site-identity: SITE_URL must be an absolute http(s) origin with no path, query or fragment (got "${explicitRaw}")`,
      );
    }
    if (onVercel && isLocalHost(new URL(explicit).hostname)) {
      throw new Error(
        `site-identity: SITE_URL is "${explicit}" on a Vercel deployment. A deployment must not publish localhost as its own address.`,
      );
    }
    return explicit;
  }

  const project = vercelOrigin(env.VERCEL_PROJECT_PRODUCTION_URL);
  if (project !== null) return project;

  if (!production) return LOCAL_ORIGIN;

  throw new Error(
    'site-identity: this production build has no public site address. Set SITE_URL: a deployment sets its own ' +
      'public address (for example https://vision.example), and a build served on localhost - a local ' +
      '`next start`, or CI - states SITE_URL=http://localhost:3000 for itself. Without it metadataBase, ' +
      'the canonical and the hreflang of every page would name localhost.',
  );
}

/** `/<locale><path>` with no trailing slash, and `/` collapsed to the locale root. */
export function routePath(locale: string, path = ''): string {
  const clean = path.trim().replace(/\/+$/, '');
  if (clean === '' || clean === '/') return `/${locale}`;
  return `/${locale}${clean.startsWith('/') ? clean : `/${clean}`}`;
}

/**
 * The hreflang set for a route: one entry per locale the site serves, plus
 * x-default pointing at the default locale, all as site-relative paths that
 * metadataBase resolves against the public address.
 */
export function languageAlternates(path = ''): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const locale of SITE_LOCALES) languages[locale] = routePath(locale, path);
  languages['x-default'] = routePath(SITE_DEFAULT_LOCALE, path);
  return languages;
}

export type RouteIdentity = {
  locale: string;
  /** The path under the locale, without it: '' for the home page, '/cars' for the catalogue. */
  path?: string;
  /** The site name for og:siteName; the brand from the locale's messages when omitted. */
  siteName?: string;
  title?: string;
  description?: string;
  /** False for a route deliberately kept out of the index: no hreflang is published for it. */
  indexable?: boolean;
};

/**
 * A route's own identity: canonical, og:url and hreflang, all built from one path.
 *
 * og:url is the canonical itself, never the home page. Before this, a page's
 * openGraph replaced the layout's whole object, so a page that published its own
 * canonical (/cars, /cars/compare) still carried the layout's `og:url = /<locale>`
 * and told every unfurler it was the home page.
 *
 * A noindex route carries no hreflang: an alternate declares a language variant a
 * crawler may index, which is the opposite of what noindex says.
 */
export function buildRouteMetadata({
  locale,
  path = '',
  siteName,
  title,
  description,
  indexable = true,
}: RouteIdentity): Metadata {
  const canonical = routePath(locale, path);
  const localeTag = locale === 'ar' ? 'ar_EG' : 'en_US';
  const alternateTag = locale === 'ar' ? 'en_US' : 'ar_EG';
  const openGraphTitle =
    title === undefined ? undefined : siteName === undefined ? title : `${title} | ${siteName}`;
  return {
    ...(title === undefined ? {} : { title }),
    ...(description === undefined ? {} : { description }),
    alternates: {
      canonical,
      ...(indexable ? { languages: languageAlternates(path) } : {}),
    },
    openGraph: {
      type: 'website',
      ...(siteName === undefined ? {} : { siteName }),
      ...(openGraphTitle === undefined ? {} : { title: openGraphTitle }),
      ...(description === undefined ? {} : { description }),
      url: canonical,
      locale: localeTag,
      alternateLocale: [alternateTag],
    },
  };
}

/**
 * `buildRouteMetadata` with the site name read from the locale's own messages, so
 * a page names its route and its copy and nothing else. Async because the message
 * file is imported, exactly as every page already imports it.
 */
export async function pageMetadata(identity: RouteIdentity): Promise<Metadata> {
  const messages = (await import(`../../messages/${identity.locale}.json`)).default as {
    brand: string;
  };
  return buildRouteMetadata({ ...identity, siteName: identity.siteName ?? messages.brand });
}
