import { expect, test } from '@playwright/test';

/**
 * Stage 03 (J6): WebGL unavailable -> localized static poster fallback.
 *
 * The studio sits behind a launch control (StudioLaunch): at rest the page is a poster
 * still. A device can be without WebGL in two ways, and both end at the same honest line
 * rather than a dead control:
 *
 *  1. no WebGL API at all. The page says so at rest and offers no control that could not
 *     work. This check must not create a context: asking for one during first hydration
 *     initialised SwiftShader synchronously on a GPU-less machine and cost 895 ms of
 *     blocking time (measured on /en/studio) for every visitor.
 *  2. the API exists but refuses a context: a GPU blocklist, a policy, or a canvas whose
 *     getContext returns null. The control stays visible, and pressing it produces the same
 *     line. StudioViewer's own fallback cannot be reached here, because a refused context
 *     never mounts the viewer.
 */

/** A browser with no WebGL constructors at all. */
test.describe('WebGL API absent', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      for (const key of ['WebGL2RenderingContext', 'WebGLRenderingContext']) {
        Object.defineProperty(window, key, { configurable: true, get: () => undefined });
      }
    });
  });

  test('shows the poster fallback at rest, with no launch control (AR + EN)', async ({ page }) => {
    for (const locale of ['ar', 'en']) {
      await page.goto(`/${locale}/studio`);
      const fallback = page.getByTestId('studio-launch-webgl-fallback');
      await expect(fallback).toBeVisible({ timeout: 30_000 });
      const poster = page.locator('img[src*="/models/poster-"]');
      await expect(poster).toBeVisible();
      const src = await poster.getAttribute('src');
      expect(src).toMatch(/\/models\/poster-(coupe|suv)\.webp$/);
      // Nothing to press: a control that cannot lead anywhere is not offered.
      await expect(page.locator('section[aria-label] button.btn')).toHaveCount(0);
      await expect(page.locator('canvas')).toHaveCount(0);
    }
  });
});

/** The API is there and every webgl getContext returns null, as a blocklist or a policy gives. */
test.describe('WebGL context refused', () => {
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

  test('keeps the control, and pressing it shows the same line with no canvas (AR + EN)', async ({
    page,
  }) => {
    for (const locale of ['ar', 'en']) {
      await page.goto(`/${locale}/studio`);
      const control = page.locator('section[aria-label] button.btn');
      await expect(control).toBeVisible({ timeout: 30_000 });
      await control.click();
      const fallback = page.getByTestId('studio-launch-webgl-fallback');
      await expect(fallback).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('canvas')).toHaveCount(0);
    }
  });
});
