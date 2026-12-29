import { expect, test, type Page } from '@playwright/test';

/**
 * What every route tells a search engine about itself.
 *
 * Measured on the production deployment on 2026-12-29, before this spec existed:
 * `/ar`, `/en`, `/ar/cars`, `/ar/cars/compare` and the 404 page all published
 * `http://localhost:3000` as their canonical, their og:url and their hreflang;
 * `/ar/cars` and `/ar/cars/compare` published the home page as their og:url; the
 * compare page had no hreflang at all; and the 404 page carried a canonical
 * pointing at the home page. Each of those is one assertion below.
 *
 * The origin is not written here. Every URL is checked against the origin the
 * deployment itself publishes (SEO_EXPECT_ORIGIN when the caller knows it, which
 * is how this spec is pointed at a preview), and the canonical, the og:url and
 * every hreflang must agree with each other. On a build served from localhost the
 * answer is localhost, and that is correct: a local `next start` really is there.
 */

const EXPECTED_ORIGIN = (process.env.SEO_EXPECT_ORIGIN ?? '').trim().replace(/\/+$/, '');

const INDEXABLE = [
  { path: '/ar', suffix: '' },
  { path: '/en', suffix: '' },
  { path: '/ar/cars', suffix: '/cars' },
  { path: '/en/cars', suffix: '/cars' },
];

function pathOf(href: string): string {
  return new URL(href, 'http://placeholder.invalid').pathname.replace(/\/+$/, '') || '/';
}

async function canonicalOf(page: Page): Promise<string> {
  const href = await page.locator('link[rel="canonical"]').first().getAttribute('href');
  expect(href, 'the page publishes a canonical').not.toBeNull();
  return href as string;
}

async function ogUrlOf(page: Page): Promise<string> {
  const content = await page.locator('meta[property="og:url"]').first().getAttribute('content');
  expect(content, 'the page publishes an og:url').not.toBeNull();
  return content as string;
}

async function hreflangsOf(page: Page): Promise<Record<string, string>> {
  const pairs = await page
    .locator('link[rel="alternate"][hreflang]')
    .evaluateAll((links) =>
      links.map((link) => [
        (link.getAttribute('hreflang') ?? '').toLowerCase(),
        link.getAttribute('href') ?? '',
      ]),
    );
  return Object.fromEntries(pairs);
}

async function robotsOf(page: Page): Promise<string | null> {
  return page.locator('meta[name="robots"]').first().getAttribute('content');
}

test.describe('the identity every indexable route publishes', () => {
  for (const { path, suffix } of INDEXABLE) {
    test(`${path} names itself as canonical and as og:url, in both languages`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status(), `${path} answers 200`).toBe(200);

      const canonical = await canonicalOf(page);
      const ogUrl = await ogUrlOf(page);

      // 1. The canonical is this route, not the home page and not another host.
      expect(pathOf(canonical)).toBe(path);
      // 2. The card's url is the canonical itself.
      expect(ogUrl).toBe(canonical);
      // 3. Both are absolute, so a crawler never has to guess the origin.
      expect(canonical.startsWith('http')).toBe(true);
      // 4. The three hreflang entries exist, and they name this same route.
      const hreflangs = await hreflangsOf(page);
      expect(Object.keys(hreflangs).sort()).toEqual(['ar', 'en', 'x-default']);
      for (const locale of ['ar', 'en']) {
        expect(hreflangs[locale], `hreflang ${locale}`).toBe(
          `${new URL(canonical).origin}/${locale}${suffix}`,
        );
      }
      expect(hreflangs['x-default']).toBe(`${new URL(canonical).origin}/en${suffix}`);
      // 5. An indexable page carries no noindex.
      const robots = await robotsOf(page);
      expect(robots ?? '').not.toContain('noindex');

      if (EXPECTED_ORIGIN !== '') {
        // 6. Pointed at a preview: every one of them is on the deployment's own
        //    public origin, and the word localhost is nowhere in the document.
        for (const url of [canonical, ogUrl, ...Object.values(hreflangs)]) {
          expect(url.startsWith(EXPECTED_ORIGIN)).toBe(true);
        }
        const html = await page.content();
        expect(html.toLowerCase()).not.toContain('localhost');
      }
    });
  }
});

test.describe('the routes that are deliberately out of the index', () => {
  test('/ar/cars/compare names itself, publishes no hreflang, and stays noindex', async ({
    page,
  }) => {
    const response = await page.goto('/ar/cars/compare');
    expect(response?.status()).toBe(200);

    const canonical = await canonicalOf(page);
    expect(pathOf(canonical)).toBe('/ar/cars/compare');
    // og:url is this route, not the home page, even though the page is noindex.
    expect(await ogUrlOf(page)).toBe(canonical);
    // No hreflang: an alternate declares a variant a crawler may index.
    expect(await page.locator('link[rel="alternate"][hreflang]').count()).toBe(0);
    expect(await robotsOf(page)).toContain('noindex');

    if (EXPECTED_ORIGIN !== '') {
      expect(canonical.startsWith(EXPECTED_ORIGIN)).toBe(true);
      expect((await page.content()).toLowerCase()).not.toContain('localhost');
    }
  });
});

test.describe('the 404', () => {
  test('answers 404, keeps noindex, and declares no canonical and no hreflang', async ({
    page,
  }) => {
    const response = await page.goto('/ar/no-such-page-for-the-seo-identity-check');
    expect(response?.status(), 'an unknown URL answers a real 404').toBe(404);

    await expect(page.locator('h1')).toHaveText('404');
    // A canonical on a not-found URL points a crawler at a page that does not
    // exist, and hreflang would advertise it in two languages.
    expect(await page.locator('link[rel="canonical"]').count()).toBe(0);
    expect(await page.locator('link[rel="alternate"][hreflang]').count()).toBe(0);
    expect(await robotsOf(page)).toContain('noindex');

    if (EXPECTED_ORIGIN !== '') {
      expect((await page.content()).toLowerCase()).not.toContain('localhost');
    }
  });
});
