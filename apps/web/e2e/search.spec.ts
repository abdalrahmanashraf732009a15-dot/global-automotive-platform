import { writeFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * The search page against the real API and the seeded catalogue.
 *
 * The seed holds five vehicles: two Hondas (Civic Type R, CR-V), one Toyota
 * (GR86), one Mazda and one Ford. The filters below are read from that seed, so
 * the counts are a fact about the fixture rather than about today's database.
 *
 * Nothing here writes to the site: the page is read as a visitor reads it. The one
 * write is a three-field file in /tmp, written only when the Toyota visit fails, so
 * the CI job can tie that failure to the page's own log line.
 */

const HONDA = 2;
const TOYOTA = 1;
/** How long the page may take to reach a terminal state before the test calls it late. */
const TERMINAL_TIMEOUT_MS = 5000;
/** How long the grid may take to show its rows once the page says it is ready. */
const COUNT_TIMEOUT_MS = 1000;
/** Where a failed Toyota visit leaves the id the CI summary is built from. Never uploaded. */
const LINK_FILE = process.env.SEARCH_TRACE_LINK ?? '/tmp/search-trace-link.json';

interface SearchState {
  rid: string | null;
  state: string | null;
}

/**
 * The result container the page drew, the state it reached, and the id that ties it to the
 * page's own log line. Rows are counted inside this container, never across the page: a card
 * that the container did not draw is not this visit's answer.
 */
async function readSearchState(page: Page): Promise<{ region: Locator; seen: SearchState }> {
  const region = page.locator('[data-search-request]');
  await expect(region, 'the page drew no search result container').toHaveCount(1, {
    timeout: TERMINAL_TIMEOUT_MS,
  });
  return {
    region,
    seen: {
      rid: await region.getAttribute('data-search-request'),
      state: await region.getAttribute('data-search-state'),
    },
  };
}

/** The reason is not in the DOM; the page writes it in its own line for this id. */
function writeLink(seen: SearchState): void {
  try {
    writeFileSync(
      LINK_FILE,
      `${JSON.stringify({ rid: seen.rid, state: seen.state, reason: null })}\n`,
    );
  } catch {
    /* The summary is optional: failing to write it must not change the test's verdict. */
  }
}

test.describe('search: the filter narrows the seeded catalogue', () => {
  test('one make returns exactly its own cars', async ({ page }) => {
    const response = await page.goto('/en/search?make=honda');
    expect(response?.status()).toBe(200);
    const cards = page.locator('ul.cat-grid > li');
    await expect(cards).toHaveCount(HONDA);
    for (const make of ['Honda']) {
      await expect(page.locator('ul.cat-grid > li').first()).toContainText(make);
    }
  });

  test('a second make returns its own count, not the first one', async ({ page }) => {
    const response = await page.goto('/en/search?make=toyota');
    expect(response?.status()).toBe(200);
    const { region, seen } = await readSearchState(page);
    try {
      expect(seen.state, `state=${seen.state} rid=${seen.rid}`).toBe('ready');
      await expect(region.locator('ul.cat-grid > li')).toHaveCount(TOYOTA, {
        timeout: COUNT_TIMEOUT_MS,
      });
    } catch (error) {
      writeLink(seen);
      throw error;
    }
  });

  test('a filter that matches nothing draws the empty state, not a stale list', async ({
    page,
  }) => {
    const response = await page.goto('/en/search?make=toyota&body=suv');
    expect(response?.status()).toBe(200);
    const { region, seen } = await readSearchState(page);
    expect(seen.state, `state=${seen.state} rid=${seen.rid}`).toBe('empty');
    await expect(region.locator('ul.cat-grid > li')).toHaveCount(0);
  });

  test('the Arabic page carries the same rows as the English one', async ({ page }) => {
    const response = await page.goto('/ar/search?make=honda');
    expect(response?.status()).toBe(200);
    await expect(page.locator('ul.cat-grid > li')).toHaveCount(HONDA);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  });
});
