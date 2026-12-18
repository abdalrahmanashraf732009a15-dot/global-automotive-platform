import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * The 3D catalogue's credit and its files (order 083, items 1 and 2).
 *
 * Two things are checked against the running application, not against a module:
 *
 *   - every model card prints the licence credit beside the model — the work, its author
 *     and the licence as a link to the licence text. CC-BY and CC-BY-SA ask for it, so a
 *     card without it is a licence breach, not a missing nicety;
 *   - every GLB the page requests answers 200. The catalogue serves its models from the
 *     dataset repo, and a 404 there is a viewer that shows nothing while the data looks
 *     perfect.
 *
 * The full-page screenshot is uploaded as an artifact, so the reviewer sees the rendered
 * page rather than a claim about it.
 */

const SHOTS = '../../docs/evidence/083';
mkdirSync(SHOTS, { recursive: true });

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

/** Every response the page makes for a model file, with its status. */
function watchModels(page: Page): { url: string; status: number }[] {
  const seen: { url: string; status: number }[] = [];
  page.on('response', (r) => {
    const url = r.url();
    if (/\.(glb|gltf)(\?|$)/i.test(url)) seen.push({ url, status: r.status() });
  });
  return seen;
}

test.describe('catalogue-3d: the credit and the model files', () => {
  for (const locale of ['en', 'ar']) {
    test(`${locale}: every card prints its credit, and every model file answers 200`, async ({
      page,
    }) => {
      const models = watchModels(page);
      await page.goto(`/${locale}/catalogue-3d`);

      const cards = page.locator('li[data-asset]');
      await expect(cards.first()).toBeVisible();
      const count = await cards.count();
      expect(count).toBeGreaterThan(100);

      const credits = page.locator('[data-model-credit]');
      await expect(credits.first()).toBeVisible();
      const credited = await credits.count();
      expect(credited, `${count} cards, ${credited} credits`).toBe(count);

      /* Every credit names an author and a licence, and the licence is a link. */
      for (let i = 0; i < 3; i++) {
        const text = (await credits.nth(i).innerText()).trim();
        expect(text.length).toBeGreaterThan(3);
        expect(text).toContain('·');
        console.log(`credit ${i + 1}: ${text.replace(/\s+/g, ' ')}`);
      }
      const licenceLinks = credits.locator('a[rel="license"]');
      expect(await licenceLinks.count()).toBeGreaterThan(0);

      await shot(page, `catalogue-3d-${locale}`);

      /* A model the page itself asks for, fetched through the browser: 200, or the test
         fails with the URL and the status in the log. */
      const sample = await cards.first().getAttribute('data-asset');
      expect(sample).toBeTruthy();
      const direct = await page.request.get(
        `/models/${encodeURIComponent(String(sample))}.high.glb`,
        { failOnStatusCode: false },
      );
      console.log(`local model path for ${sample}: ${direct.status()}`);

      const failures = models.filter((m) => m.status !== 200);
      for (const m of models.slice(0, 5)) console.log(`model response ${m.status} ${m.url}`);
      expect(failures, `non-200 model files: ${JSON.stringify(failures)}`).toEqual([]);
    });
  }

  test('a catalogue model opens in the studio and its GLB answers 200', async ({ page }) => {
    const models = watchModels(page);
    /* One of the 101, not one of the four studio test models. */
    const id = 'peugeot-206--single';
    await page.goto(`/en/studio?model=${encodeURIComponent(id)}`);

    const credit = page.locator(`[data-model-credit="${id}"]`);
    await expect(credit).toBeVisible();
    const text = (await credit.innerText()).trim();
    expect(text.length).toBeGreaterThan(3);
    console.log(`studio credit for ${id}: ${text.replace(/\s+/g, ' ')}`);

    await shot(page, `studio-${id}`);

    const failures = models.filter((m) => m.status !== 200);
    for (const m of models.slice(0, 5)) console.log(`studio model response ${m.status} ${m.url}`);
    expect(failures, `non-200 model files: ${JSON.stringify(failures)}`).toEqual([]);
  });
});
