import { expect, test } from '@playwright/test';

/**
 * No 3D work happens on the studio until a visitor asks for it - and on the studio
 * that now means never, because the studio has no viewer.
 *
 * History. Until 2026-12-09 the studio sat behind a launch control (`StudioLaunch`),
 * and this file guarded the promise that a visitor was never made to download a
 * model they did not ask for: the control had to be pressed before the viewer
 * mounted. Commit 4a719ec7 removed the launch control on purpose, to match design
 * page 07 - the stage is a still of the car, with a camera bar and a 360 note. The
 * approved design then made the entry car selection first (the chooser), so the
 * promise is now kept by there being no viewer at all on that entry route, which is
 * what the first test asserts; it is a stronger claim than the one it replaces.
 *
 * The measure page is exempt from the studio's rule: it is a measurement surface
 * behind its own capability check, not the studio, and the owner confirmed that
 * exemption. Its two tests are unchanged, and they still guard the exemption from
 * spreading and the start control that gates its canvas.
 */
test.describe('launch control', () => {
  test('the studio mounts no viewer at all', async ({ page }) => {
    await page.goto('/en/studio');
    // The approved entry is car selection first: the chooser, with both
    // studio-ready bodies, is what a visitor who asked for no 3D work gets.
    await expect(
      page.getByRole('heading', { name: 'Choose your car for the 3D Studio', level: 1 }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.studio-chooser-card')).toHaveCount(3);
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
