import { expect, test } from '@playwright/test';
import fixture from './fixtures/bmw-39-ids.json';

/**
 * The Arabic BMW name, on the pages a shopper actually opens.
 *
 * The baseline was observed on the deployed app: "بي ام دبليو" (spaces) answers 39 vehicles
 * across four pages (12+12+12+3) on /ar/search and /en/search, and "بي-ام-دبليو" (hyphens)
 * answers nothing. This spec asks the same two questions of the app started beside it, and the
 * ids it reads are the card links the pages draw, not a database query.
 *
 * The same file runs twice, against a checkout of the base commit and against the candidate,
 * with SEARCH_HYPHEN_EXPECT naming which one it is looking at:
 *
 *   baseline  - the hyphenated query draws no card on any page, the spaced one draws the 39
 *   candidate - both draw the same 39, page by page, on both locales
 *
 * Mercedes-Benz is the control beside it: a Latin hyphen has to keep working in both runs, so
 * a page that answers nothing at all cannot pass for a fixed one.
 */

const EXPECT = process.env.SEARCH_HYPHEN_EXPECT === 'baseline' ? 'baseline' : 'candidate';
const MERCEDES_ID = 'b0000000-0000-4000-8000-000000000017';
const PAGES = [1, 2, 3, 4];
const PER_PAGE = [12, 12, 12, 3];

/** The card ids a search page draws, in the order it draws them. */
async function cardIds(page: import('@playwright/test').Page, path: string): Promise<string[]> {
  const response = await page.goto(path);
  expect(response?.status(), `${path} answered ${response?.status()}`).toBe(200);
  const hrefs = await page
    .locator('ul.cat-grid > li a[href*="/cars/"]')
    .evaluateAll((links) =>
      links.map((link) => (link as HTMLAnchorElement).getAttribute('href') ?? ''),
    );
  const ids = hrefs.map((href) => href.split('/cars/')[1]?.split(/[?#]/)[0] ?? '').filter(Boolean);
  return [...new Set(ids)];
}

for (const locale of ['ar', 'en']) {
  test(`search hyphen: ${locale} pages draw the frozen 39 for the spaced name`, async ({
    page,
  }) => {
    await page.goto(`/${locale}/search`);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);

    const perPage: string[][] = [];
    for (const pageNumber of PAGES) {
      const ids = await cardIds(
        page,
        `/${locale}/search?q=${encodeURIComponent(fixture.querySpaced)}&page=${pageNumber}`,
      );
      perPage.push(ids);
      console.log(`${locale} spaced page ${pageNumber}: ${ids.length} cards`);
    }

    expect(perPage.map((ids) => ids.length)).toEqual(PER_PAGE);
    const union = [...new Set(perPage.flat())].sort();
    expect(union).toEqual([...fixture.ids].sort());
  });

  test(`search hyphen: ${locale} pages draw the same 39 for the hyphenated name`, async ({
    page,
  }) => {
    await page.goto(`/${locale}/search`);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);

    const perPage: string[][] = [];
    for (const pageNumber of PAGES) {
      const ids = await cardIds(
        page,
        `/${locale}/search?q=${encodeURIComponent(fixture.queryHyphenated)}&page=${pageNumber}`,
      );
      perPage.push(ids);
      console.log(`${locale} hyphenated page ${pageNumber}: ${ids.length} cards`);
    }

    if (EXPECT === 'baseline') {
      /* The failure this branch fixes: every page draws nothing for the hyphenated name. */
      expect(perPage.map((ids) => ids.length)).toEqual([0, 0, 0, 0]);
      return;
    }
    expect(perPage.map((ids) => ids.length)).toEqual(PER_PAGE);
    const union = [...new Set(perPage.flat())].sort();
    expect(union).toEqual([...fixture.ids].sort());
  });
}

test('search hyphen: the Latin control keeps its hyphen in both runs', async ({ page }) => {
  const ids = await cardIds(page, `/en/search?q=${encodeURIComponent('Mercedes-Benz')}`);
  console.log(`Mercedes-Benz: ${ids.length} cards`);
  expect(ids).toEqual([MERCEDES_ID]);

  /* And the spaced spelling of a Latin name still finds nothing, as before. */
  const spaced = await cardIds(page, `/en/search?q=${encodeURIComponent('Mercedes Benz')}`);
  expect(spaced).toEqual([]);
});
