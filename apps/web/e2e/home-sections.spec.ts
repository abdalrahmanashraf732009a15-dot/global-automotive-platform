import { expect, test, type Page } from '@playwright/test';

/**
 * The approved home-page composition, asserted so it cannot drift again.
 *
 * The owner approved this order on 2026-12-07 and restated it on 2026-12-08:
 * hero, the four-service strip, the main sections, catalogue 02, studio 03,
 * modifications 04, garage 05, then the footer. The numbers are visible on the
 * page and they are part of the approval, not decoration.
 *
 * Why this file exists. Until it, nothing in the suite asserted the order, the
 * presence of the two bands or their numbers:
 *   - 3db96af dropped the catalogue and studio bands from the home page and every
 *     gate stayed green (the owner caught it in a screenshot);
 *   - 4de2521 put both bands back, but the numbers stayed one too low
 *     (01/02/03/04 instead of 02/03/04/05) and the suite stayed green again
 *     (febdc10 is the fix).
 * A screenshot review caught both defects. This spec is the check that a
 * screenshot review should not have to be.
 *
 * The approved values are written here on purpose and are NOT read from
 * messages/*.json: a change to a message file must not be able to move the
 * expectation along with it.
 *
 * Open, and deliberately not asserted: the modifications band carries no control
 * in the DOM at all. That is a gap the owner has to rule on, so a test that
 * requires one, or one that forbids one, would both be deciding it here.
 */

type Band = {
  key: string;
  selector: string;
  /** the visible number the approved design carries, or null when the section is not numbered */
  num: string | null;
  label: { ar: string; en: string } | null;
  /** the band's own way in, as a path suffix, or null when the approved design has none */
  control: string | null;
};

const APPROVED: Band[] = [
  { key: 'hero', selector: 'main > section.hero', num: null, label: null, control: null },
  {
    key: 'services',
    selector: 'main > div.wrap > ul.features',
    num: null,
    label: null,
    control: null,
  },
  { key: 'sections', selector: 'main > section#sections', num: null, label: null, control: null },
  {
    key: 'catalog',
    selector: 'main > section#catalog',
    num: '02',
    label: { ar: 'الكتالوج', en: 'Catalog' },
    control: '/cars',
  },
  {
    key: 'studio',
    selector: 'main > section#studio',
    num: '03',
    label: { ar: 'الاستوديو', en: 'Studio' },
    control: '/studio',
  },
  {
    key: 'modifications',
    selector: 'main > section#modifications',
    num: '04',
    label: { ar: 'التعديلات', en: 'Modifications' },
    control: null,
  },
  {
    key: 'garage',
    selector: 'main > section#garage',
    num: '05',
    label: { ar: 'المرآب', en: 'Garage' },
    control: '/studio',
  },
];

const LOCALES = ['ar', 'en'] as const;

/** Every direct child of <main>, in document order, with the facts the assertions need. */
const readMain = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector('main');
    if (!main) return null;
    const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
    const kids = [...main.children].map((el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const numEl = el.querySelector('.num, .band-num');
      const numRect = numEl?.getBoundingClientRect();
      return {
        tag: el.tagName.toLowerCase(),
        id: el.id || null,
        classes: (el.className || '').split(/\s+/).filter(Boolean),
        hasFeaturesList: !!el.querySelector('ul.features'),
        featureCount: el.querySelectorAll('ul.features > li').length,
        height: Math.round(rect.height),
        display: style.display,
        visibility: style.visibility,
        num: clean(numEl?.textContent),
        numVisible:
          !!numEl &&
          !!numRect &&
          numRect.width > 0 &&
          numRect.height > 0 &&
          style.display !== 'none',
        label: clean(el.querySelector('.label, .band-label')?.textContent),
        h2: clean(el.querySelector('h2')?.textContent),
        h2Id: el.querySelector('h2')?.id || null,
        ariaLabelledBy: el.getAttribute('aria-labelledby'),
        controls: [...el.querySelectorAll('a')].map((a) => {
          const r = a.getBoundingClientRect();
          return {
            href: a.getAttribute('href'),
            text: clean(a.textContent),
            width: Math.round(r.width),
            height: Math.round(r.height),
          };
        }),
      };
    });
    return {
      kids,
      footerAfterMain: !!document.querySelector('main + footer, body > footer'),
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    };
  });

for (const locale of LOCALES) {
  test.describe(`home composition (${locale})`, () => {
    test('the approved sections are all there, in the approved order', async ({ page }) => {
      await page.goto(`/${locale}`);
      const main = await readMain(page);
      expect(main, '<main> is missing from the home page').not.toBeNull();

      // One child per approved section, and no extra child smuggled in between them.
      expect(
        main!.kids.length,
        `expected ${APPROVED.length} sections in <main>, found ${main!.kids.length}: ${JSON.stringify(
          main!.kids.map((k) => k.id || k.classes.join('.')),
        )}`,
      ).toBe(APPROVED.length);

      for (const [i, band] of APPROVED.entries()) {
        const kid = main!.kids[i];
        expect(
          {
            tag: kid.tag,
            id: kid.id,
            classes: kid.classes,
            hasFeaturesList: kid.hasFeaturesList,
          },
          `section ${i + 1} of <main> is not the approved "${band.key}"`,
        ).toMatchObject(
          band.key === 'hero'
            ? { tag: 'section', classes: expect.arrayContaining(['hero']) }
            : band.key === 'services'
              ? { hasFeaturesList: true }
              : { tag: 'section', id: band.selector.split('#')[1] },
        );
      }

      // The four-service strip really carries four services.
      expect(main!.kids[1].featureCount, 'the service strip does not hold four items').toBe(4);

      // The footer closes the page after the last band.
      expect(main!.footerAfterMain, 'the footer is not after <main>').toBe(true);
    });

    test('every numbered band shows the approved number, visibly', async ({ page }) => {
      await page.goto(`/${locale}`);
      const main = await readMain(page);
      expect(main).not.toBeNull();

      for (const [i, band] of APPROVED.entries()) {
        const kid = main!.kids[i];
        if (band.num === null) continue;
        expect(
          kid.num,
          `"${band.key}" shows number "${kid.num}", the approved number is "${band.num}"`,
        ).toBe(band.num);
        expect(
          kid.numVisible,
          `"${band.key}" carries the number "${band.num}" but does not render it`,
        ).toBe(true);
        expect(
          kid.label,
          `"${band.key}" is labelled "${kid.label}", the approved label is "${band.label![locale]}"`,
        ).toBe(band.label![locale]);
      }

      // No band repeats another band's number, and the numbers only ever increase down the page.
      const numbers = main!.kids.map((k) => k.num).filter((n) => n !== '');
      expect(new Set(numbers).size, `two bands share a number: ${numbers.join(', ')}`).toBe(
        numbers.length,
      );
      expect(numbers, 'the band numbers are not in ascending page order').toEqual(
        APPROVED.filter((b) => b.num).map((b) => b.num!),
      );
    });

    test('every band keeps its own heading, addressable and unique', async ({ page }) => {
      await page.goto(`/${locale}`);
      const main = await readMain(page);
      expect(main).not.toBeNull();

      const headingIds: string[] = [];
      for (const [i, band] of APPROVED.entries()) {
        if (band.key === 'hero' || band.key === 'services') continue;
        const kid = main!.kids[i];
        expect(kid.h2.length, `"${band.key}" has no <h2>`).toBeGreaterThan(0);
        expect(kid.h2Id, `"${band.key}" has an <h2> with no id`).toBeTruthy();
        expect(
          kid.ariaLabelledBy,
          `"${band.key}" does not point its aria-labelledby at its own heading`,
        ).toBe(kid.h2Id);
        headingIds.push(kid.h2Id!);
      }
      expect(new Set(headingIds).size, `duplicate heading ids: ${headingIds.join(', ')}`).toBe(
        headingIds.length,
      );
    });

    test('each band that has a way in links to the page it introduces, and the link works', async ({
      page,
    }) => {
      await page.goto(`/${locale}`);
      const main = await readMain(page);
      expect(main).not.toBeNull();

      for (const [i, band] of APPROVED.entries()) {
        if (!band.control) continue;
        const kid = main!.kids[i];
        const expected = `/${locale}${band.control}`;
        const link = kid.controls.find((c) => c.href === expected);
        expect(
          link,
          `"${band.key}" has no link to ${expected}; its links are ${JSON.stringify(kid.controls)}`,
        ).toBeTruthy();
        // A real, visible anchor: not a zero-sized node and not a stretched overlay.
        expect(link!.width, `the ${band.key} link has no width`).toBeGreaterThan(0);
        expect(link!.height, `the ${band.key} link has no height`).toBeGreaterThan(0);
        const response = await page.request.get(expected);
        expect(response.status(), `${expected} does not answer`).toBe(200);
      }
    });

    for (const width of [390, 1440]) {
      test(`no approved section disappears and nothing overflows at ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}`);
        const main = await readMain(page);
        expect(main).not.toBeNull();

        for (const [i, band] of APPROVED.entries()) {
          const kid = main!.kids[i];
          expect(kid.display, `"${band.key}" is display:none at ${width}`).not.toBe('none');
          expect(kid.visibility, `"${band.key}" is hidden at ${width}`).not.toBe('hidden');
          expect(kid.height, `"${band.key}" has no height at ${width}`).toBeGreaterThan(40);
        }
        expect(main!.scrollWidth, `the page scrolls horizontally at ${width}`).toBeLessThanOrEqual(
          main!.clientWidth,
        );
      });
    }
  });
}
