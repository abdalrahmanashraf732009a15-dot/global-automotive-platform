import { expect, test } from '@playwright/test';

/**
 * Stage 03 (J6): WebGL unavailable -> localized static poster fallback.
 */
// Disabling WebGL by browser flag only works in Chromium (--disable-webgl, --disable-3d-apis).
// WebKit rejects those flags at launch, so the same condition is created in the page instead:
// every getContext call for a webgl context returns null, which is what a device without WebGL
// gives the app.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      if (typeof type === 'string' && type.toLowerCase().includes('webgl')) return null;
      return (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
});

test.describe('WebGL disabled', () => {
  test('shows the poster fallback instead of the 3D canvas (AR + EN)', async ({ page }) => {
    for (const locale of ['ar', 'en']) {
      await page.goto(`/${locale}/studio`);
      // The studio sits behind a poster and a launch control, and with no WebGL the launch
      // control is not offered at all: the still is the whole experience and the page says so
      // through a status line instead of a button that would fail. The assertion is the same
      // one it always was, that the poster fallback is what the visitor gets and that no
      // canvas is mounted; only the element that carries it moved from the viewer to the
      // launch screen.
      const fallback = page.getByTestId('studio-launch-webgl-fallback');
      await expect(fallback).toBeVisible({ timeout: 30_000 });
      await expect(fallback).toHaveAttribute('role', 'status');
      await expect(fallback).not.toBeEmpty();
      const section = page.locator('section').filter({ has: fallback });
      const img = section.locator('img').first();
      await expect(img).toBeVisible();
      const src = await img.getAttribute('src');
      expect(src).toMatch(/\/models\/poster-(coupe|suv)\.webp$/);
      // no WebGL -> the canvas mount must not exist
      await expect(page.locator('canvas')).toHaveCount(0);
    }
  });
});
