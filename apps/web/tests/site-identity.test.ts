/**
 * The site's own address, and each route's canonical / og:url / hreflang.
 *
 * Unit only: these tests call the functions and compare the values they return.
 * They do not render a page and they do not fetch one. What the served HTML
 * actually carries is asserted in e2e/seo-identity.spec.ts, against a real build.
 *
 * Every case here is one of the defects measured on production on 2026-12-29
 * (canonical = http://localhost:3000 on every page, og:url = the home page on
 * /ar/cars and /ar/cars/compare), so a regression fails here before it reaches a
 * deployment.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  SITE_DEFAULT_LOCALE,
  SITE_LOCALES,
  buildRouteMetadata,
  languageAlternates,
  normaliseOrigin,
  resolveSiteOrigin,
  routePath,
} from '../src/lib/site-identity.ts';

const PRODUCTION = { NODE_ENV: 'production' } as NodeJS.ProcessEnv;

test('the locale list is the routing table, not a second copy of it', () => {
  const file = fileURLToPath(new URL('../src/i18n/routing.ts', import.meta.url));
  const source = readFileSync(file, 'utf8');
  const locales = source.match(/locales:\s*\[([^\]]*)\]/);
  const fallback = source.match(/defaultLocale:\s*'([^']+)'/);
  assert.ok(locales, 'routing.ts declares a locales array');
  assert.ok(fallback, 'routing.ts declares a defaultLocale');
  const declared = locales[1]
    .split(',')
    .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
    .filter((s) => s !== '');
  assert.deepEqual(declared, [...SITE_LOCALES]);
  assert.equal(fallback[1], SITE_DEFAULT_LOCALE);
});

test('a production build with no address refuses instead of publishing localhost', () => {
  // 1. Nothing configured, on any host: a refusal. This is the case the report of
  //    2026-12-29 described wrongly - the code used to answer localhost for a
  //    production build outside Vercel, and that hole is what this test closes.
  assert.throws(() => resolveSiteOrigin({ ...PRODUCTION }), /no public site address/);
  assert.throws(() => resolveSiteOrigin({ ...PRODUCTION, VERCEL: '1' }), /no public site address/);
  assert.throws(
    () => resolveSiteOrigin({ ...PRODUCTION, VERCEL_ENV: 'production' }),
    /no public site address/,
  );

  // 2. A build that really is served on localhost says so, and then it is the answer.
  assert.equal(
    resolveSiteOrigin({ ...PRODUCTION, SITE_URL: 'http://localhost:3000' }),
    'http://localhost:3000',
  );

  // 3. A Vercel deployment given a localhost address is refused: that is a mistake,
  //    not a statement about where the site lives.
  assert.throws(
    () =>
      resolveSiteOrigin({
        ...PRODUCTION,
        VERCEL_ENV: 'production',
        SITE_URL: 'http://localhost:3000',
      }),
    /must not publish localhost/,
  );

  // 4. A Vercel production deployment that forgot SITE_URL still answers its own domain.
  assert.equal(
    resolveSiteOrigin({
      ...PRODUCTION,
      VERCEL_ENV: 'production',
      VERCEL_PROJECT_PRODUCTION_URL: 'vision.vercel.app',
    }),
    'https://vision.vercel.app',
  );

  // 5. SITE_URL wins over the platform's own name, once the site has a real domain.
  assert.equal(
    resolveSiteOrigin({
      ...PRODUCTION,
      VERCEL_ENV: 'production',
      SITE_URL: 'https://vision.example/',
      VERCEL_PROJECT_PRODUCTION_URL: 'vision.vercel.app',
    }),
    'https://vision.example',
  );
});

test('development answers localhost without being told', () => {
  assert.equal(resolveSiteOrigin({ NODE_ENV: 'development' }), 'http://localhost:3000');
});

test('a preview deployment answers with its own address, not the production one', () => {
  const env = {
    NODE_ENV: 'production',
    VERCEL_ENV: 'preview',
    VERCEL_URL: 'global-automotive-platform-git-fix-seo-abc123.vercel.app',
    VERCEL_BRANCH_URL: 'global-automotive-platform-git-fix-seo.vercel.app',
    VERCEL_PROJECT_PRODUCTION_URL: 'global-automotive-platform-3a95.vercel.app',
    SITE_URL: 'https://vision.example',
  } as NodeJS.ProcessEnv;
  assert.equal(
    resolveSiteOrigin(env),
    'https://global-automotive-platform-git-fix-seo.vercel.app',
    'the branch URL is the stable name of this preview',
  );
  assert.equal(
    resolveSiteOrigin({ ...env, VERCEL_BRANCH_URL: '' }),
    'https://global-automotive-platform-git-fix-seo-abc123.vercel.app',
    'without a branch alias the deployment URL is the honest answer',
  );
});

test('SITE_URL has to be an origin, not a URL with a path', () => {
  assert.equal(normaliseOrigin('https://vision.example'), 'https://vision.example');
  assert.equal(normaliseOrigin('https://vision.example/'), 'https://vision.example');
  assert.equal(normaliseOrigin('https://vision.example/ar'), null);
  assert.equal(normaliseOrigin('vision.example'), null);
  assert.equal(normaliseOrigin('ftp://vision.example'), null);
  assert.equal(normaliseOrigin(''), null);
  assert.throws(
    () => resolveSiteOrigin({ ...PRODUCTION, SITE_URL: 'https://vision.example/ar' }),
    /must be an absolute http\(s\) origin/,
  );
});

test('a route path is the locale plus its own path, and nothing else', () => {
  assert.equal(routePath('ar'), '/ar');
  assert.equal(routePath('ar', ''), '/ar');
  assert.equal(routePath('ar', '/'), '/ar');
  assert.equal(routePath('ar', '/cars'), '/ar/cars');
  assert.equal(routePath('ar', '/cars/'), '/ar/cars');
  assert.equal(routePath('en', 'cars'), '/en/cars');
  assert.equal(routePath('ar', '/cars/compare'), '/ar/cars/compare');
});

test('hreflang names both locales and an x-default on the default locale', () => {
  assert.deepEqual(languageAlternates('/cars'), {
    en: '/en/cars',
    ar: '/ar/cars',
    'x-default': '/en/cars',
  });
  assert.deepEqual(languageAlternates(''), { en: '/en', ar: '/ar', 'x-default': '/en' });
});

test('canonical and og:url are the route itself, never the home page', () => {
  const cars = buildRouteMetadata({
    locale: 'ar',
    path: '/cars',
    title: 'Cars',
    siteName: 'VISION',
  });
  assert.equal(cars.alternates?.canonical, '/ar/cars');
  assert.equal(cars.openGraph?.url, '/ar/cars');
  assert.deepEqual(cars.alternates?.languages, {
    en: '/en/cars',
    ar: '/ar/cars',
    'x-default': '/en/cars',
  });

  const home = buildRouteMetadata({ locale: 'en', siteName: 'VISION' });
  assert.equal(home.alternates?.canonical, '/en');
  assert.equal(home.openGraph?.url, '/en');

  // The page's own title travels to the card, and the site name is on both.
  assert.equal(cars.title, 'Cars');
  assert.equal(cars.openGraph?.title, 'Cars | VISION');
  assert.equal(cars.openGraph?.siteName, 'VISION');
});

test('a noindex route publishes no hreflang, and still names itself', () => {
  const compare = buildRouteMetadata({ locale: 'ar', path: '/cars/compare', indexable: false });
  assert.equal(compare.alternates?.canonical, '/ar/cars/compare');
  assert.equal(compare.openGraph?.url, '/ar/cars/compare');
  assert.equal(compare.alternates?.languages, undefined);
  // The page's own robots policy stays the page's: this builder never invents one.
  assert.equal(compare.robots, undefined);
});

test('a route with no title carries no title, so the layout default stands', () => {
  const bare = buildRouteMetadata({ locale: 'ar', path: '/privacy' });
  assert.equal(bare.title, undefined);
  assert.equal(bare.openGraph?.title, undefined);
  assert.equal(bare.alternates?.canonical, '/ar/privacy');
});
