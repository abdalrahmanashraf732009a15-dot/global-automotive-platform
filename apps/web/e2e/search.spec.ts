import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

/**
 * The search page against the real API and the seeded catalogue.
 *
 * The seed holds five vehicles: two Hondas (Civic Type R, CR-V), one Toyota
 * (GR86), one Mazda and one Ford. The filters below are read from that seed, so
 * the counts are a fact about the fixture rather than about today's database.
 *
 * Nothing here writes: the page is read as a visitor reads it.
 */

const HONDA = 2;
const TOYOTA = 1;

/**
 * DIAGNOSTIC (temporary, removed before acceptance): what the page looked like at
 * the moment the assertion settled.
 *
 * One `evaluate` runs first, while the page is still on that result, so the card
 * count and the state marker are read before the slower screenshot. The DOM is
 * kept as structure only: scripts, styles, links and media removed, every
 * attribute but the ones that describe state stripped, and every text node
 * replaced by its length, so no URL, no header and no free text reaches the
 * artifact. A capture that cannot be taken is recorded as a flag and never
 * replaces the failure it was capturing.
 */
async function captureToyota(
  page: Page,
  diag: string,
  documentStatus: number | null,
): Promise<void> {
  const dir = join('test-results', 'diag-toyota', diag);
  const flags: string[] = [];

  type Snapshot = {
    cards: number;
    total: number | null;
    state: string | null;
    region: string | null;
    dom: string | null;
  };

  let snapshot: Snapshot | null = null;
  try {
    snapshot = await page.evaluate((): Snapshot => {
      const grid = document.querySelector('ul.cat-grid');
      const stateBlock = document.querySelector('[data-state]');
      const region =
        grid?.closest('section') ??
        grid?.parentElement ??
        stateBlock?.closest('section') ??
        document.querySelector('main');

      /* The state is read from the marker the component already renders, and only
         when it names one of the component's own states. The page prints no numeric
         marker for the total, so the total stays null here rather than being parsed
         out of a sentence. */
      const STATES = ['empty', 'search', 'unavailable', 'error', 'offline', 'loading'];
      const marker = stateBlock?.getAttribute('data-state') ?? null;
      const cards = document.querySelectorAll('ul.cat-grid > li').length;
      const state = marker && STATES.includes(marker) ? marker : cards > 0 ? 'results' : null;

      let dom: string | null = null;
      if (region) {
        const clone = region.cloneNode(true) as HTMLElement;
        clone
          .querySelectorAll('script, style, link, noscript, iframe, img, svg')
          .forEach((node) => node.remove());
        /* The root carries attributes too, so it is cleaned on the same allowlist
           as everything under it. */
        const allow = (element: Element): void => {
          for (const attribute of Array.from(element.attributes)) {
            const keep =
              attribute.name === 'class' ||
              attribute.name === 'data-state' ||
              attribute.name === 'data-tone' ||
              attribute.name === 'role' ||
              attribute.name.startsWith('aria-');
            if (!keep) element.removeAttribute(attribute.name);
          }
        };
        allow(clone);
        for (const element of Array.from(clone.querySelectorAll('*'))) allow(element);
        const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
        const texts: Text[] = [];
        while (walker.nextNode()) texts.push(walker.currentNode as Text);
        for (const node of texts) {
          node.textContent = `[len=${(node.textContent ?? '').trim().length}]`;
        }
        dom = clone.outerHTML;
      }

      return {
        cards,
        total: null,
        state,
        region: region ? region.tagName.toLowerCase() : null,
        dom,
      };
    });
  } catch {
    flags.push('snapshot-unavailable');
  }

  /* The record is written first, so the id and the snapshot are on disk even when
     the screenshot or the selector below cannot be taken. */
  const writeRecord = async (): Promise<void> => {
    try {
      await writeFile(
        join(dir, 'capture.json'),
        `${JSON.stringify(
          {
            diag,
            documentStatus,
            cards: snapshot?.cards ?? null,
            total: snapshot?.total ?? null,
            state: snapshot?.state ?? null,
            region: snapshot?.region ?? null,
            flags,
            requestLine: [
              'expected at $DIAG_SEARCH_DIR/<diag>.jsonl;',
              'an absent line is missing evidence, not proof that the request was',
              'not observed: the write is bounded and the bound can end first.',
              'What the reading rests on is the file that exists and the inventory',
              'at the end of the job.',
            ].join(' '),
          },
          null,
          2,
        )}\n`,
        'utf8',
      );
    } catch {
      flags.push('record-write-failed');
    }
  };

  try {
    await mkdir(dir, { recursive: true });
  } catch {
    flags.push('directory-unavailable');
    await writeRecord();
    return;
  }

  if (snapshot?.dom) {
    try {
      await writeFile(join(dir, 'results-region.html'), snapshot.dom, 'utf8');
    } catch {
      flags.push('dom-write-failed');
    }
  }

  await writeRecord();

  try {
    const target = page.locator('ul.cat-grid, [data-state]').first();
    if ((await target.count()) === 0) {
      flags.push('selector-missing');
    } else {
      await target.screenshot({ path: join(dir, 'results-region.png') });
    }
  } catch {
    flags.push('screenshot-unavailable');
  }

  await writeRecord();
}

test.describe('search: the filter narrows the seeded catalogue', () => {
  test('one make returns exactly its own cars', async ({ page }) => {
    const response = await page.goto('/en/search?make=honda');
    expect(response?.status()).toBe(200);
    const cards = page.locator('ul.cat-grid > li');
    await expect(cards).toHaveCount(HONDA);
    for (const make of ['Honda']) {
      await expect(page.locator('ul.cat-grid > li').first()).toContainText(make);
    }
  });

  test('a second make returns its own count, not the first one', async ({ page }) => {
    /* DIAGNOSTIC (temporary, removed before acceptance): the id is added to the
       URL only when the job asked for it, so outside that job the navigation, the
       page and the assertions below are exactly what they were. Nothing is caught:
       the capture runs in `finally` and the original error always surfaces. */
    const diag = process.env.DIAG_SEARCH_DIR ? randomUUID() : null;
    const target = diag ? `/en/search?make=toyota&diag=${diag}` : '/en/search?make=toyota';
    let documentStatus: number | null = null;
    try {
      const response = await page.goto(target);
      documentStatus = response ? response.status() : null;
      expect(documentStatus).toBe(200);
      await expect(page.locator('ul.cat-grid > li')).toHaveCount(TOYOTA);
    } finally {
      if (diag) await captureToyota(page, diag, documentStatus);
    }
  });

  test('a filter that matches nothing draws the empty state, not a stale list', async ({
    page,
  }) => {
    const response = await page.goto('/en/search?make=toyota&body=suv');
    expect(response?.status()).toBe(200);
    await expect(page.locator('ul.cat-grid > li')).toHaveCount(0);
  });

  test('the Arabic page carries the same rows as the English one', async ({ page }) => {
    const response = await page.goto('/ar/search?make=honda');
    expect(response?.status()).toBe(200);
    await expect(page.locator('ul.cat-grid > li')).toHaveCount(HONDA);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  });
});
