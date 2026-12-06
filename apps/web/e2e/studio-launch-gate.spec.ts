import { expect, test } from '@playwright/test';

/**
 * The studio viewer loads only after the launch control is pressed.
 *
 * The launch control exists so a visitor is never made to download a 3D model they did
 * not ask for. The measure page is exempt: it is a measurement surface behind its own
 * capability check, not the studio, and the owner confirmed that exemption.
 *
 * These tests guard the exemption from spreading. If the studio path ever mounts the
 * viewer without a click, the first test fails. If the exemption is quietly removed from
 * the measure page, the second one fails.
 */
test.describe('launch control', () => {
  test('the studio does not mount the viewer before the launch control is pressed', async ({
    page,
  }) => {
    await page.goto('/en/studio');
    // the resting state: a poster and one control
    const launch = page.locator('section').getByRole('button').first();
    await expect(launch).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('section img').first()).toBeVisible();
    // give a viewer that mounts itself time to arrive, then assert it did not
    await page.waitForTimeout(1_500);
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(await page.evaluate(() => typeof window.__studio)).toBe('undefined');
  });

  test('the measure page is exempt: it has no studio launch control', async ({ page }) => {
    await page.goto('/en/studio/measure');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });
    // the exemption is about the studio launch control, and only that: the measure page
    // keeps its own start button and is not the studio
    await expect(page.locator('[data-testid^="studio-launch"]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Studio' }).first()).toBeVisible();
  });

  test('the measure page does not mount its canvas before its own start control is used', async ({
    page,
  }) => {
    // Added on 2026-12-06 during the T3.1 port. The two assertions above pass on a build whose
    // measure page mounts the viewer straight away, because they only check that the studio's
    // launch control is absent. The measure page has its own start control, and this asserts it
    // still gates the canvas.
    await page.goto('/en/studio/measure');
    await expect(page.getByRole('button').first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(1_500);
    await expect(page.locator('canvas')).toHaveCount(0);
  });
});
