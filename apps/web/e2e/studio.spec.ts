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
    await page.waitForFunction(() => window.__studio?.ready === 1, null, { timeout: 60_000 });
    // let the HDRI environment finish loading so texture counts settle
    await page.waitForTimeout(5000);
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
    expect(after.geometries).toBe(baseline.geometries);
    expect(after.textures).toBe(baseline.textures);
  });
});
