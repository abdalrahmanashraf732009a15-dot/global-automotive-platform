import { expect, test } from '@playwright/test';

/**
 * WebGL: what the studio does without it, and what the measure page says.
 *
 * History, because this file used to assert something else. Until 2026-12-09 the
 * studio sat behind a launch control (`StudioLaunch`), and on a device without
 * WebGL that control was deliberately not offered: the still plus a status line
 * was the whole experience, and the reachable fallback was the launch one. Commit
 * 4a719ec7 removed the launch control on purpose, to match design page 07: the
 * stage is the car, the camera bar and the 360 note, with no renderer at all. So
 * the studio can no longer fail for want of WebGL - there is nothing to create a
 * context for - and this file asserts that instead of the control that is gone.
 *
 * The WebGL fallback itself still exists, but on the measure page: `MeasureRunner`
 * probes WebGL before it starts and renders `[data-testid="measure-diagnostic"]`
 * with "No WebGL context could be created on this device or browser." when there
 * is none. That is the surface this file covers now, so the fallback keeps a test
 * instead of losing one with the component it used to live in.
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
  test('the studio still shows its stage, and has no canvas to lose (AR + EN)', async ({
    page,
  }) => {
    const headings = {
      ar: /اختر سيارتك للاستوديو/,
      en: 'Choose your car for the 3D Studio',
    } as const;
    for (const locale of ['ar', 'en'] as const) {
      await page.goto(`/${locale}/studio`);
      // The approved entry is car selection first, drawn without a renderer:
      // the page a device without WebGL gets is the page every device gets.
      await expect(page.getByRole('heading', { name: headings[locale], level: 1 })).toBeVisible({
        timeout: 30_000,
      });
      await expect(page.locator('.studio-chooser-card')).toHaveCount(2);
      // and there is no canvas anywhere on the page to fall back from
      await expect(page.locator('canvas')).toHaveCount(0);
      expect(await page.evaluate(() => typeof window.__studio)).toBe('undefined');
    }
  });

  test('the measure page says why it cannot start without WebGL', async ({ page }) => {
    await page.goto('/en/studio/measure');
    const start = page.getByRole('button', { name: 'Start the measurement' });
    await expect(start).toBeVisible({ timeout: 30_000 });
    await start.click();
    const diagnostic = page.getByTestId('measure-diagnostic');
    await expect(diagnostic).toBeVisible({ timeout: 30_000 });
    await expect(diagnostic).toContainText(
      'No WebGL context could be created on this device or browser.',
    );
    // the diagnostic replaces the canvas rather than sitting next to a dead one
    await expect(page.locator('canvas')).toHaveCount(0);
  });
});
