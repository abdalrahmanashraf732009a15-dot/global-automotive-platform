import { expect, test, type Page } from '@playwright/test';

/**
 * The search page against the real API and the seeded catalogue.
 *
 * The seed holds five vehicles: two Hondas (Civic Type R, CR-V), one Toyota
 * (GR86), one Mazda and one Ford. The filters below are read from that seed, so
 * the counts are a fact about the fixture rather than about today's database.
 *
 * Nothing here writes: the page is read as a visitor reads it.
 *
 * A count of zero is not one fact. The page draws the grid only when it has rows
 * to draw; when it could not get an answer it draws a state block instead
 * (`data-state="unavailable"`, or `error`/`offline`), and its live region
 * (`p.cat-showing`) says so in words. Counting `li` without reading that first
 * reports every one of those states as "the catalogue matched nothing", which is
 * a different claim about a different system. So each count below reads the page
 * first and, when the page says it could not answer, fails naming the state it
 * found and the sentence the live region carried.
 *
 * The counts also wait longer than the page waits for its own API call, so that
 * a server that is merely slow is not reported as an empty result. That is a
 * separate change from reading the state, and neither of them assumes why a run
 * failed: they make the failure say which of the two facts it observed.
 */

const HONDA = 2;
const TOYOTA = 1;

/**
 * The states in which the page is saying it could not get an answer, rather than
 * that it got one and it was empty. Read from `data-state`, so the same check
 * works on the English and the Arabic page.
 */
const NOT_AN_ANSWER = ['unavailable', 'error', 'offline'];

/** Longer than the page's own wait for the API, so a slow answer is not an empty one. */
const COUNT_TIMEOUT = 15_000;

type PageAnswer = {
  /** The `data-state` of the state block the page drew, or null when it drew the grid. */
  state: string | null;
  /** What the live region says, verbatim, so a failure can quote it. */
  live: string;
};

/** What the page is showing right now, before any count is attempted. */
async function answerOnPage(page: Page): Promise<PageAnswer> {
  const live = page.locator('p.cat-showing');
  await expect(live).toBeVisible();
  const blocks = page.locator('.state[data-state]');
  const state = (await blocks.count()) ? await blocks.first().getAttribute('data-state') : null;
  return { state, live: ((await live.textContent()) ?? '').trim() };
}

/**
 * Reads the page and fails, quoting what it found, when the page is saying it
 * could not get an answer. The count that follows can then only fail because the
 * rows differ, not because the server was silent.
 */
async function expectAnAnswer(page: Page, where: string): Promise<PageAnswer> {
  const answer = await answerOnPage(page);
  expect(
    NOT_AN_ANSWER,
    `${where}: the page drew data-state="${answer.state}" and its live region says "${answer.live}" — that is the page saying it could not get an answer, so the count below would report a silent server as an empty catalogue`,
  ).not.toContain(answer.state);
  return answer;
}

test.describe('search: the filter narrows the seeded catalogue', () => {
  test('one make returns exactly its own cars', async ({ page }) => {
    const response = await page.goto('/en/search?make=honda');
    expect(response?.status()).toBe(200);
    const answer = await expectAnAnswer(page, '/en/search?make=honda');
    const cards = page.locator('ul.cat-grid > li');
    await expect(cards, `/en/search?make=honda: live region says "${answer.live}"`).toHaveCount(
      HONDA,
      { timeout: COUNT_TIMEOUT },
    );
    for (const make of ['Honda']) {
      await expect(page.locator('ul.cat-grid > li').first()).toContainText(make);
    }
  });

  test('a second make returns its own count, not the first one', async ({ page }) => {
    const response = await page.goto('/en/search?make=toyota');
    expect(response?.status()).toBe(200);
    const answer = await expectAnAnswer(page, '/en/search?make=toyota');
    await expect(
      page.locator('ul.cat-grid > li'),
      `/en/search?make=toyota: live region says "${answer.live}"`,
    ).toHaveCount(TOYOTA, { timeout: COUNT_TIMEOUT });
  });

  test('a filter that matches nothing draws the empty state, not a stale list', async ({
    page,
  }) => {
    const response = await page.goto('/en/search?make=toyota&body=suv');
    expect(response?.status()).toBe(200);
    const answer = await expectAnAnswer(page, '/en/search?make=toyota&body=suv');
    await expect(
      page.locator('ul.cat-grid > li'),
      `/en/search?make=toyota&body=suv: live region says "${answer.live}"`,
    ).toHaveCount(0, { timeout: COUNT_TIMEOUT });
  });

  test('the Arabic page carries the same rows as the English one', async ({ page }) => {
    const response = await page.goto('/ar/search?make=honda');
    expect(response?.status()).toBe(200);
    const answer = await expectAnAnswer(page, '/ar/search?make=honda');
    await expect(
      page.locator('ul.cat-grid > li'),
      `/ar/search?make=honda: live region says "${answer.live}"`,
    ).toHaveCount(HONDA, { timeout: COUNT_TIMEOUT });
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  });
});
