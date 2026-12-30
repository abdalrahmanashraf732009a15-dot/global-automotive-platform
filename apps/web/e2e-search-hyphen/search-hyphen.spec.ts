import { expect, test } from '@playwright/test';
import fixture from '../e2e/fixtures/bmw-39-ids.json';

/**
 * The Arabic BMW name, on the pages a shopper opens and on the API behind them.
 *
 * The baseline was observed on the deployed app: "بي ام دبليو" (spaces) answers 39 vehicles
 * across four pages (12+12+12+3) on /ar/search and /en/search and in the API, and
 * "بي-ام-دبليو" (hyphens) answers nothing. This one file asks both questions of the app started
 * beside it - the pages through a browser, the API through a plain HTTP request - so one seed,
 * one build and one command produce the whole comparison.
 *
 * The same file runs twice, against a checkout of the base commit and against the candidate,
 * with SEARCH_HYPHEN_EXPECT naming which one it is looking at:
 *
 *   baseline  - the hyphenated query answers nothing anywhere, the spaced one answers the 39
 *   candidate - both answer the same 39, page by page, on both locales and in the API
 *
 * Mercedes-Benz is the control beside it: a Latin hyphen has to keep working in both runs, so a
 * page that answers nothing at all cannot pass for a fixed one.
 */

/* This file is not part of the admin console suite: it lives in its own directory with its own
   config, because it needs a database that holds the frozen 39 rows and the admin run does not
   have one. It therefore refuses to guess what it is looking at - no mode, no run. */
const EXPECT = process.env.SEARCH_HYPHEN_EXPECT ?? '';
if (EXPECT !== 'baseline' && EXPECT !== 'candidate') {
  throw new Error(
    `search hyphen: SEARCH_HYPHEN_EXPECT must be "baseline" or "candidate", got "${EXPECT}"`,
  );
}
/* Two commits, printed apart: the code under test and the harness it came from. In the baseline
   run they are different commits, and a log that mixed them would not say what was measured. */
const CODE_SHA = process.env.SEARCH_HYPHEN_CODE_SHA ?? '';
const HARNESS_SHA = process.env.SEARCH_HYPHEN_HARNESS_SHA ?? '';
if (!/^[0-9a-f]{40}$/.test(CODE_SHA) || !/^[0-9a-f]{40}$/.test(HARNESS_SHA)) {
  throw new Error(
    `search hyphen: both commits must be named, got code "${CODE_SHA}" and harness "${HARNESS_SHA}"`,
  );
}
const API = process.env.API_URL ?? 'http://localhost:4000';
const MERCEDES_ID = 'b0000000-0000-4000-8000-000000000017';
const PAGES = [1, 2, 3, 4];
const PER_PAGE = [12, 12, 12, 3];
const FROZEN = [...fixture.ids].sort();

test.beforeAll(() => {
  /* Which commit the numbers below belong to, so a log is evidence without a second lookup. */
  console.log(`search hyphen: ${EXPECT} run, code ${CODE_SHA}, harness ${HARNESS_SHA}, api ${API}`);
});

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

/** The API's answer for one query, as ids and as the total it reports. */
async function apiIds(
  request: import('@playwright/test').APIRequestContext,
  query: string,
): Promise<{ ids: string[]; total: number }> {
  const response = await request.get(
    `${API}/api/v1/vehicles?q=${encodeURIComponent(query)}&take=50`,
  );
  expect(response.status(), `api ${query} answered ${response.status()}`).toBe(200);
  const body = (await response.json()) as { items: { id: string }[]; total: number };
  return { ids: body.items.map((item) => item.id).sort(), total: body.total };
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
      console.log(`${EXPECT} ${CODE_SHA} ${locale} spaced page ${pageNumber}: ${ids.length} cards`);
    }

    expect(perPage.map((ids) => ids.length)).toEqual(PER_PAGE);
    expect([...new Set(perPage.flat())].sort()).toEqual(FROZEN);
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
      console.log(
        `${EXPECT} ${CODE_SHA} ${locale} hyphenated page ${pageNumber}: ${ids.length} cards`,
      );
    }

    if (EXPECT === 'baseline') {
      /* The failure this branch fixes: every page draws nothing for the hyphenated name. */
      expect(perPage.map((ids) => ids.length)).toEqual([0, 0, 0, 0]);
      return;
    }
    expect(perPage.map((ids) => ids.length)).toEqual(PER_PAGE);
    expect([...new Set(perPage.flat())].sort()).toEqual(FROZEN);
  });
}

test('search hyphen: the API answers the same way the pages do', async ({ request }) => {
  const spaced = await apiIds(request, fixture.querySpaced);
  console.log(`${EXPECT} ${CODE_SHA} api spaced: total ${spaced.total}`);
  expect(spaced.total).toBe(fixture.ids.length);
  expect(spaced.ids).toEqual(FROZEN);

  const hyphenated = await apiIds(request, fixture.queryHyphenated);
  console.log(`${EXPECT} ${CODE_SHA} api hyphenated: total ${hyphenated.total}`);
  if (EXPECT === 'baseline') {
    expect(hyphenated.total).toBe(0);
    expect(hyphenated.ids).toEqual([]);
    return;
  }
  expect(hyphenated.total).toBe(fixture.ids.length);
  expect(hyphenated.ids).toEqual(FROZEN);
});

test('search hyphen: the controls hold in both runs', async ({ request, page }) => {
  /* The Latin hyphen keeps working, and its spaced spelling still finds nothing. */
  const mercedes = await apiIds(request, 'Mercedes-Benz');
  console.log(`${EXPECT} ${CODE_SHA} api Mercedes-Benz: total ${mercedes.total}`);
  expect(mercedes.ids).toEqual([MERCEDES_ID]);
  const spacedMercedes = await apiIds(request, 'Mercedes Benz');
  expect(spacedMercedes.total).toBe(0);
  expect(spacedMercedes.ids).toEqual([]);

  /* Queries that must never answer: no widening, no match-everything. The total is checked as
     well as the ids, so a page that reports matches and draws none cannot pass either. */
  for (const query of ['x trail', 'زززززز', `${fixture.queryHyphenated}-دبليو`]) {
    const answer = await apiIds(request, query);
    console.log(
      `${EXPECT} ${CODE_SHA} api negative ${JSON.stringify(query)}: total ${answer.total}`,
    );
    expect(answer.total).toBe(0);
    expect(answer.ids).toEqual([]);
  }

  /* The English name, asked of the API and of the pages: the same 39, page by page, and no
     fifth page - so a page that quietly repeats rows or hides the rest cannot pass. */
  const apiBmw = await apiIds(request, 'BMW');
  console.log(`${EXPECT} ${CODE_SHA} api BMW: total ${apiBmw.total}`);
  expect(apiBmw.total).toBe(fixture.ids.length);
  expect(apiBmw.ids).toEqual(FROZEN);

  const perPage: string[][] = [];
  for (const pageNumber of PAGES) {
    const ids = await cardIds(page, `/en/search?q=${encodeURIComponent('BMW')}&page=${pageNumber}`);
    perPage.push(ids);
    console.log(`${EXPECT} ${CODE_SHA} en BMW page ${pageNumber}: ${ids.length} cards`);
  }
  expect(perPage.map((ids) => ids.length)).toEqual(PER_PAGE);
  expect([...new Set(perPage.flat())].sort()).toEqual(FROZEN);

  const fifth = await cardIds(page, `/en/search?q=${encodeURIComponent('BMW')}&page=5`);
  console.log(`${EXPECT} ${CODE_SHA} en BMW page 5: ${fifth.length} cards`);
  expect(fifth).toEqual([]);
});
