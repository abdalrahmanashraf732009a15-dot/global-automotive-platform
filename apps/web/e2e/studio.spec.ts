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
