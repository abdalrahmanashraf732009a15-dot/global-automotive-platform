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

  // A preview that has neither of its own names refuses. It does not borrow the
  // project's production domain: that would make the page name a host that is not
  // the one serving it, which is the defect this module exists for.
  assert.throws(
    () => resolveSiteOrigin({ ...env, VERCEL_BRANCH_URL: '', VERCEL_URL: '' }),
    /no public site address/,
  );
});

test('SITE_URL is asked first, in preview as well as production', () => {
  const preview = {
    NODE_ENV: 'production',
    VERCEL_ENV: 'preview',
    VERCEL_URL: 'global-automotive-platform-git-fix-seo-abc123.vercel.app',
    VERCEL_BRANCH_URL: 'global-automotive-platform-git-fix-seo.vercel.app',
    VERCEL_PROJECT_PRODUCTION_URL: 'global-automotive-platform-3a95.vercel.app',
  } as NodeJS.ProcessEnv;
  assert.equal(
    resolveSiteOrigin({ ...preview, SITE_URL: 'https://preview.vision.example' }),
    'https://preview.vision.example',
    'a stated address beats the host the platform names',
  );
  assert.equal(
    resolveSiteOrigin({ ...preview, SITE_URL: 'https://preview.vision.example/' }),
    'https://preview.vision.example',
    'a trailing slash at the root is the same origin',
  );
  assert.equal(
    resolveSiteOrigin({
      NODE_ENV: 'production',
      VERCEL_ENV: 'production',
      SITE_URL: 'https://vision.example',
      VERCEL_PROJECT_PRODUCTION_URL: 'vision.vercel.app',
    }),
    'https://vision.example',
    'and in production it beats the platform name too',
  );
});

test('a stated address that is not an origin fails instead of being replaced', () => {
  const bad = [
    'https://vision.example/ar',
    'https://vision.example/?x=1',
    'https://vision.example/#top',
    'https://user:pass@vision.example',
    'vision.example',
    'ftp://vision.example',
  ];
  for (const value of bad) {
    assert.equal(normaliseOrigin(value), null, `${value} is not an origin`);
    assert.throws(
      () => resolveSiteOrigin({ ...PRODUCTION, SITE_URL: value }),
      /must be an absolute https origin/,
      `${value} is reported, not overruled`,
    );
  }

  // The refusal names the rule and not the value: a rejected address can carry
  // credentials, a query or a host, and a build log is not the place for any of them.
  assert.throws(
    () =>
      resolveSiteOrigin({
        ...PRODUCTION,
        SITE_URL: 'https://someone:hunter2@internal.example/ar?token=abc#x',
      }),
    (error: unknown) => {
      const message = (error as Error).message;
      for (const secret of ['someone', 'hunter2', 'internal.example', 'token', 'abc'])
        assert.ok(!message.includes(secret), `the refusal does not echo "${secret}"`);
      return true;
    },
  );
});

test('http is honest only for a loopback address on a build outside Vercel', () => {
  // A build served on localhost says so with http - a local `next start`, or CI -
  // and that is true whether or not it calls itself production.
  assert.equal(
    resolveSiteOrigin({ ...PRODUCTION, SITE_URL: 'http://localhost:3000' }),
    'http://localhost:3000',
  );
  assert.equal(
    resolveSiteOrigin({ ...PRODUCTION, SITE_URL: 'http://127.0.0.1:4000' }),
    'http://127.0.0.1:4000',
  );

  // A public address over http is refused wherever it is written.
  assert.throws(
    () => resolveSiteOrigin({ ...PRODUCTION, SITE_URL: 'http://vision.example' }),
    /Only a loopback address/,
  );
  assert.throws(
    () => resolveSiteOrigin({ NODE_ENV: 'development', SITE_URL: 'http://vision.example' }),
    /Only a loopback address/,
  );

  // And a loopback address on Vercel is refused whatever its scheme.
  assert.throws(
    () =>
      resolveSiteOrigin({
        ...PRODUCTION,
        VERCEL_ENV: 'production',
        SITE_URL: 'http://localhost:3000',
      }),
    /must not publish localhost/,
  );
});

test('an IPv6 loopback is refused on a Vercel deployment, on http and on https', () => {
  for (const siteUrl of ['http://[::1]:3000', 'https://[::1]']) {
    for (const vercelEnv of ['preview', 'production']) {
      assert.throws(
        () => resolveSiteOrigin({ ...PRODUCTION, VERCEL_ENV: vercelEnv, SITE_URL: siteUrl }),
        /must not publish localhost/,
        `${siteUrl} on ${vercelEnv} is a deployment naming itself`,
      );
    }
  }
  // Off Vercel the same address is what a local build states for itself.
  assert.equal(
    resolveSiteOrigin({ ...PRODUCTION, SITE_URL: 'http://[::1]:3000' }),
    'http://[::1]:3000',
  );
});

test('the project domain is a safety net for production only', () => {
  const base = {
    NODE_ENV: 'production',
    VERCEL_PROJECT_PRODUCTION_URL: 'vision.vercel.app',
  } as NodeJS.ProcessEnv;
  assert.equal(
    resolveSiteOrigin({ ...base, VERCEL_ENV: 'production' }),
    'https://vision.vercel.app',
  );
  assert.throws(
    () => resolveSiteOrigin({ ...base, VERCEL_ENV: 'preview' }),
    /no public site address/,
    'a preview never borrows the production domain',
  );
  assert.throws(
    () => resolveSiteOrigin({ ...base, VERCEL: '1' }),
    /no public site address/,
    'the guard is the environment being production, not being on Vercel',
  );
});

test('a platform name that is not a usable address is skipped, not published', () => {
  const preview = {
    NODE_ENV: 'production',
    VERCEL_ENV: 'preview',
    VERCEL_URL: 'global-automotive-platform-git-fix-abc123.vercel.app',
  } as NodeJS.ProcessEnv;

  // A branch name Vercel handed over as http is not publishable, so the deployment
  // URL answers instead of the preview naming a plain-http host.
  assert.equal(
    resolveSiteOrigin({ ...preview, VERCEL_BRANCH_URL: 'http://branch.vercel.app' }),
    'https://global-automotive-platform-git-fix-abc123.vercel.app',
  );
  // A loopback name is not a deployment address either.
  assert.equal(
    resolveSiteOrigin({ ...preview, VERCEL_BRANCH_URL: 'localhost:3000' }),
    'https://global-automotive-platform-git-fix-abc123.vercel.app',
  );
  // Both unusable: a preview has nothing honest to publish, so it refuses.
  assert.throws(
    () =>
      resolveSiteOrigin({
        ...preview,
        VERCEL_BRANCH_URL: 'http://branch.vercel.app',
        VERCEL_URL: 'http://deploy.vercel.app',
      }),
    /no public site address/,
  );

  const production = { NODE_ENV: 'production', VERCEL_ENV: 'production' } as NodeJS.ProcessEnv;
  // The production safety net is held to the same rule.
  for (const unusable of [
    'http://vision.vercel.app',
    'localhost:3000',
    'https://user:pass@vision.vercel.app',
    'vision.vercel.app/ar',
    'vision.vercel.app?x=1',
    'vision.vercel.app#top',
  ]) {
    assert.throws(
      () => resolveSiteOrigin({ ...production, VERCEL_PROJECT_PRODUCTION_URL: unusable }),
      /no public site address/,
      `${unusable} is not published`,
    );
  }

  // And the two usable shapes are kept as they are: a bare host read as https, and
  // an https origin unchanged.
  assert.equal(
    resolveSiteOrigin({ ...production, VERCEL_PROJECT_PRODUCTION_URL: 'vision.vercel.app' }),
    'https://vision.vercel.app',
  );
  assert.equal(
    resolveSiteOrigin({ ...production, VERCEL_PROJECT_PRODUCTION_URL: 'https://vision.example' }),
    'https://vision.example',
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
