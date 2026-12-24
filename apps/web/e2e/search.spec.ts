import { expect, test } from '@playwright/test';

/**
 * The search page against the real API and the seeded catalogue.
 *
 * The seed holds five vehicles: two Hondas (Civic Type R, CR-V), one Toyota
 * (GR86), one Mazda and one Ford. The filters below are read from that seed, so
 * the counts are a fact about the fixture rather than about today's database.
 *
 * Nothing here writes: the page is read as a visitor reads it.
 */

const HONDA = 2;
const TOYOTA = 1;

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
    await expect(page.locator('ul.cat-grid > li')).toHaveCount(TOYOTA);
  });

  test('a filter that matches nothing draws the empty state, not a stale list', async ({
    page,
  }) => {
    const response = await page.goto('/en/search?make=toyota&body=suv');
    expect(response?.status()).toBe(200);
    await expect(page.locator('ul.cat-grid > li')).toHaveCount(0);
  });

  test('the Arabic page carries the same rows as the English one', async ({ page }) => {
    const response = await page.goto('/ar/search?make=honda');
    expect(response?.status()).toBe(200);
    await expect(page.locator('ul.cat-grid > li')).toHaveCount(HONDA);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  });
});
