import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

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
 *
 * The count is read from the catalogue, not written here: order 083 may drop the flat rows
 * and the owner may restore the exterior ones, and a test that fails when the data changes
 * would report a licence bug that is not there. What must hold is the one-to-one between
 * cards and credits, and that the page shows every model the catalogue publishes - the grid
 * used to assert a floor of 60, which held while the gate published 81 rows and said nothing
 * when it published 15, so a page showing the wrong set passed either way.
 */

const SHOTS = '../../docs/evidence/083';
mkdirSync(SHOTS, { recursive: true });

/** The published catalogue, so a test never asks for a model that has been withdrawn. */
const CATALOGUE: string[] = JSON.parse(
  readFileSync(join(__dirname, '../src/data/catalogue-3d.json'), 'utf8'),
)
  .assets.filter((a: { kind?: string }) => a.kind === 'vehicle')
  .map((a: { id: string }) => a.id);

/** One of the fifteen rows with a full studio tier, and three LODs to open. */
const STUDIO_MODEL = 'lamborghini-gallardo--new';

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
      console.log(`${locale}: ${count} cards on the page, ${CATALOGUE.length} published`);
      /* The number is not hand-written here on purpose: it is whatever the published
         catalogue holds, so a model the gate withdraws or the owner restores changes the
         expectation with the data. One card per published model, exactly, and never an
         empty grid: a page that shows nothing would otherwise pass as "zero cards, zero
         credits, all consistent". */
      expect(count).toBe(CATALOGUE.length);
      expect(count).toBeGreaterThanOrEqual(1);
      /* Every card the page offers is a model the viewer can open, and the page says what
         the gate is not showing. */
      expect(await page.locator('li[data-asset][data-state="ready"]').count()).toBe(count);
      await expect(page.locator('[data-gate-note]')).toBeVisible();

      const credits = page.locator('[data-model-credit]');
      await expect(credits.first()).toBeVisible();
      const credited = await credits.count();
      console.log(`${locale}: ${credited} credits for ${count} cards`);
      /* The one thing that must hold: no card without its licence credit. */
      expect(credited, `${count} cards, ${credited} credits`).toBe(count);

      for (let i = 0; i < 3; i++) {
        const text = (await credits.nth(i).innerText()).trim();
        expect(text.length).toBeGreaterThan(3);
        expect(text).toContain('·');
        console.log(`credit ${i + 1}: ${text.replace(/\s+/g, ' ')}`);
      }
      // `rel` is a token list: the card writes `rel="license noopener noreferrer"`,
      // so an exact-match selector finds nothing. `~=` matches the token.
      const licenceLinks = credits.locator('a[rel~="license"]');
      expect(await licenceLinks.count()).toBeGreaterThan(0);

      await shot(page, `catalogue-3d-${locale}`);

      /* A model the page itself offers, fetched from the app's own path: this is where a
         manifest that does not describe the catalogue shows up as a 404. */
      const sample = await cards.first().getAttribute('data-asset');
      expect(sample).toBeTruthy();
      const direct = await page.request.get(
        `/models/${encodeURIComponent(String(sample))}.high.glb`,
        { failOnStatusCode: false },
      );
      console.log(`local model path for ${sample}: ${direct.status()}`);

      /* A 3xx is not a missing file: the dataset host answers 302 to its CDN and the
       browser follows it, which is how the model loads at all. What this guards is a
       request that ends in 4xx or 5xx - the 404 the /models/https://… path produced. */
      const failures = models.filter((m) => m.status >= 400);
      for (const m of models.slice(0, 5)) console.log(`model response ${m.status} ${m.url}`);
      expect(failures, `non-200 model files: ${JSON.stringify(failures)}`).toEqual([]);
    });
  }

  test('a catalogue model opens in the studio and its GLB answers 200', async ({ page }) => {
    /* A model the catalogue no longer publishes is a failure here, not a skip: the
       studio half of this spec used to be skipped for exactly that reason. */
    expect(CATALOGUE, `${STUDIO_MODEL} must be in the published catalogue`).toContain(STUDIO_MODEL);
    const models = watchModels(page);
    /* The stage is a still unless the URL asks for the live viewer, and the credit and
       the model requests both live inside that viewer: without ?viewer=1 the page has
       neither. */
    await page.goto(`/en/studio?model=${encodeURIComponent(STUDIO_MODEL)}&viewer=1`);

    const credit = page.locator(`[data-model-credit="${STUDIO_MODEL}"]`);
    await expect(credit).toBeVisible();
    const text = (await credit.innerText()).trim();
    expect(text.length).toBeGreaterThan(3);
    console.log(`studio credit for ${STUDIO_MODEL}: ${text.replace(/\s+/g, ' ')}`);

    await shot(page, `studio-${STUDIO_MODEL}`);

    /* Same rule as the catalogue half: a redirect is how the dataset host serves the
       file, and a 4xx/5xx is the failure this guards. */
    const failures = models.filter((m) => m.status >= 400);
    for (const m of models.slice(0, 5)) console.log(`studio model response ${m.status} ${m.url}`);
    expect(failures, `non-200 model files: ${JSON.stringify(failures)}`).toEqual([]);
  });
});
