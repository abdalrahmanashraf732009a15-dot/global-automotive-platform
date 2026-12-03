import { expect, test } from '@playwright/test';

/**
 * Stage 03 (J6): WebGL unavailable -> localized static poster fallback.
 */
test.use({ launchOptions: { args: ['--disable-webgl', '--disable-3d-apis'] } });

test.describe('WebGL disabled', () => {
  test('shows the poster fallback instead of the 3D canvas (AR + EN)', async ({ page }) => {
    for (const locale of ['ar', 'en']) {
      await page.goto(`/${locale}/studio`);
      const fallback = page.getByTestId('studio-webgl-fallback');
      await expect(fallback).toBeVisible({ timeout: 30_000 });
      const img = fallback.locator('img');
      await expect(img).toBeVisible();
      const src = await img.getAttribute('src');
      expect(src).toMatch(/\/models\/poster-(coupe|suv)\.webp$/);
      // no WebGL -> the canvas mount must not exist
      await expect(page.locator('canvas')).toHaveCount(0);
    }
  });
});
