import { expect, test } from '@playwright/test';

/**
 * Stage 03 (J6): 3D viewer robustness.
 * 1. WebGL unavailable -> localized static poster fallback, no crash.
 * 2. Model switches leave GPU memory at baseline (renderer.info.memory).
 */

test.describe('memory leaks', () => {
  test('20 model switches return renderer.info.memory to baseline', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/en/studio');
    // The studio now opens on a poster with a launch control, and the viewer is mounted only
    // after the control is pressed. Without this the viewer never mounts, window.__studio
    // never appears and the wait below times out on a page that is working correctly. The
    // leak assertions themselves are unchanged.
    const launch = page.locator('section').getByRole('button').first();
    await expect(launch).toBeVisible({ timeout: 30_000 });
    await launch.click();
    await page.waitForFunction(() => window.__studio?.ready === 1, null, { timeout: 60_000 });
    // let the HDRI environment finish loading so texture counts settle
    await page.waitForTimeout(5000);
    // The viewer's auto quality ladder can drop the LOD in the first seconds, and the
    // geometry and texture counts depend on the LOD (measured: coupe 15 at LOD high and
    // 31 at LOD low, suv 19 at LOD low). Take the baseline only once the LOD has stopped
    // changing, and require the same LOD at the end, so a LOD drop is never reported as a
    // leak and a real leak can never hide behind one.
    await page.waitForFunction(
      () => {
        const w = window as unknown as { __lodWatch?: { lod: number; since: number } };
        const lod = Number(window.__studio?.lod ?? -1);
        const now = Date.now();
        if (!w.__lodWatch || w.__lodWatch.lod !== lod) {
          w.__lodWatch = { lod, since: now };
          return false;
        }
        return now - w.__lodWatch.since >= 3000;
      },
      null,
      { timeout: 60_000 },
    );
    const baselineLod = await page.evaluate(() => Number(window.__studio?.lod ?? -1));
    const read = () =>
      page.evaluate(() => ({
        geometries: Number(window.__studio?.geometries ?? -1),
        textures: Number(window.__studio?.textures ?? -1),
      }));
    const baseline = await read();
    expect(baseline.geometries).toBeGreaterThan(0);
    const modelSel = page.locator('select').first();
    for (let i = 0; i < 20; i++) {
      const next = i % 2 === 0 ? 'suv' : 'coupe';
      const prevLoads = await page.evaluate(() => Number(window.__studio?.loads ?? 0));
      await modelSel.selectOption(next);
      // Wait for the switch to be finished, not merely started: a new completed load AND
      // nothing still in flight, so the geometry count is never sampled mid-teardown. The
      // assertion at the end is unchanged.
      await page.waitForFunction(
        (n) =>
          Number(window.__studio?.loads ?? 0) > n && Number(window.__studio?.inFlight ?? 0) === 0,
        prevLoads,
        { timeout: 30_000 },
      );
    }
    // Settled state, not a sleep: no load in flight and the counters republished.
    await page.waitForFunction(() => Number(window.__studio?.inFlight ?? 0) === 0, null, {
      timeout: 30_000,
    });
    await page.waitForTimeout(1500);
    const after = await read();
    const afterLod = await page.evaluate(() => Number(window.__studio?.lod ?? -1));
    expect(afterLod).toBe(baselineLod);
    expect(after.geometries).toBe(baseline.geometries);
    expect(after.textures).toBe(baseline.textures);
  });
});

/**
 * Regression tests for three measured studio defects fixed on this branch. Each one fails
 * on the code before its fix:
 *
 * - the wheel mount derived one anchor from a box around all four wheels (so the box was the
 *   whole car and every clone landed in the middle of it), which is why Aero and Five-spoke
 *   looked identical and the arches were empty;
 * - the quality ladder was capped at the device pixel ratio, so at DPR 1 every level drew at
 *   1x and the control changed nothing but shadows;
 * - the paint control stayed enabled on a body whose colour is a baked texture, where a
 *   colour can only tint the photo.
 *
 * The wheel assertions are geometry, not pixels: they read the clone count, the distance
 * between the two furthest clones and the geometry the clones carry off the viewer's own
 * read-only surface, so they cannot pass by accident on a different model or a lucky frame.
 */
type StudioNumbers = {
  __studio?: Record<string, number | string>;
};

async function openViewer(page: import('@playwright/test').Page, locale = 'en') {
  await page.goto(`/${locale}/studio`);
  const launch = page.locator('section').getByRole('button').first();
  await expect(launch).toBeVisible({ timeout: 30_000 });
  await launch.click();
  await page.waitForFunction(() => window.__studio?.ready === 1, null, { timeout: 60_000 });
}

async function selectModel(page: import('@playwright/test').Page, model: string) {
  await page.locator('select').nth(0).selectOption(model);
  await page.waitForFunction(
    (m) => window.__studio?.model === m && window.__studio?.ready === 1,
    model,
    { timeout: 60_000 },
  );
}

test.describe('wheel mount', () => {
  test('the replacement wheels are mounted at four corners, and Aero and Five-spoke differ', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openViewer(page);
    // A high LOD keeps the original wheel geometry large enough to locate, and stops the
    // auto ladder from changing the model underneath the assertions.
    await page.locator('select').nth(5).selectOption('0');
    const wheelSelect = page.locator('select').nth(2);

    for (const model of ['coupe', 'suv']) {
      if (model !== 'coupe') await selectModel(page, model);
      await wheelSelect.selectOption('aero');
      await page.waitForFunction(() => (window.__studio?.wheelClones ?? 0) === 4, null, {
        timeout: 60_000,
      });
      const mounted = await page.evaluate(() => {
        const s = (window as unknown as StudioNumbers).__studio ?? {};
        return {
          clones: Number(s.wheelClones),
          spread: Number(s.wheelSpreadM),
          triangles: Number(s.wheelTriangles),
        };
      });
      // four wheels, not four copies in one place: the furthest pair of centres spans a car,
      // where the stacked clones measured 0.08 m apart
      expect(mounted.clones).toBe(4);
      expect(mounted.spread).toBeGreaterThan(1);
      expect(mounted.triangles).toBeGreaterThan(0);

      await wheelSelect.selectOption('spoke');
      await page.waitForFunction(
        (before) => {
          const s = (window as unknown as StudioNumbers).__studio ?? {};
          return Number(s.wheelClones) === 4 && Number(s.wheelTriangles) !== before;
        },
        mounted.triangles,
        { timeout: 60_000 },
      );
      const spoke = await page.evaluate(() =>
        Number((window as unknown as StudioNumbers).__studio?.wheelTriangles),
      );
      // the two wheel files carry different geometry (1472 and 1820 triangles); before the
      // fix both mounted nothing, so both numbers were the same
      expect(spoke).not.toBe(mounted.triangles);

      await wheelSelect.selectOption('original');
      await page.waitForFunction(() => (window.__studio?.wheelClones ?? -1) === 0, null, {
        timeout: 60_000,
      });
    }
  });
});

test.describe('quality ladder', () => {
  test('low, medium and high change the drawing buffer of a fixed canvas box', async ({ page }) => {
    test.setTimeout(120_000);
    await openViewer(page);
    const box = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      return c ? { w: c.clientWidth, h: c.clientHeight } : null;
    });
    expect(box).not.toBeNull();
    const ladder: [string, number][] = [
      ['low', 1],
      ['medium', 1.5],
      ['high', 2],
    ];
    for (const [level, multiple] of ladder) {
      await page.locator('select').nth(4).selectOption(level);
      const expected = {
        w: Math.round((box as { w: number }).w * multiple),
        h: Math.round((box as { h: number }).h * multiple),
      };
      await page.waitForFunction(
        (want) => {
          const c = document.querySelector('canvas');
          return !!c && Math.abs(c.width - want.w) <= 2 && Math.abs(c.height - want.h) <= 2;
        },
        expected,
        { timeout: 30_000 },
      );
      const got = await page.evaluate(() => {
        const c = document.querySelector('canvas');
        return c ? { w: c.width, h: c.height } : null;
      });
      // the backing store itself, not a state variable: before the fix all three were 1x
      expect(got?.w).toBeGreaterThanOrEqual(expected.w - 2);
      expect(got?.w).toBeLessThanOrEqual(expected.w + 2);
      expect(got?.h).toBeGreaterThanOrEqual(expected.h - 2);
      expect(got?.h).toBeLessThanOrEqual(expected.h + 2);
    }
  });
});

test.describe('paint control', () => {
  test('disabled with a reason on a baked-texture body, enabled on the coupe, in both locales', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const reason = { en: /baked texture/i, ar: /مخبوزة/ };
    for (const locale of ['en', 'ar'] as const) {
      await openViewer(page, locale);
      const paint = page.locator('select').nth(1);
      const note = page.locator('[data-no-paint]');

      // the negative case: the coupe is paintable, so nothing is disabled and nothing is said
      await expect(paint).toBeEnabled();
      await expect(note).toHaveCount(0);

      await selectModel(page, 'suv');
      await expect(paint).toBeDisabled({ timeout: 30_000 });
      await expect(note).toBeVisible();
      await expect(note).toContainText(reason[locale]);
    }
  });
});
