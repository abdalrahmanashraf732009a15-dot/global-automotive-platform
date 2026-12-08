import { expect, test, type Page } from '@playwright/test';
import { DIALECT, mentions } from '../scripts/arabic-review.mjs';

/**
 * What the pages actually print, in both languages.
 *
 * The message files being clean is not proof that the pages are clean: a string can be
 * hardcoded in a component, a key can be missing so next-intl prints the key path, and a
 * value can reach the DOM without ever passing through the audit. This spec reads the
 * rendered text of every route the site ships and fails on:
 *   - a dialect form from the reviewed list (scripts/arabic-review.mjs);
 *   - a message key printed where a sentence belongs (the signature of a missing key);
 *   - the words undefined, null or NaN, which is what a broken value looks like;
 *   - the wrong document direction or language for the locale.
 *
 * What it cannot do, and does not pretend to: judge whether the Arabic is good. Register,
 * tone, and a dialect form nobody has listed yet are a human read.
 */

const ROUTES = [
  '',
  '/cars',
  '/studio',
  '/studio/compare',
  '/cars/compare',
  '/favorites',
  '/login',
  '/register',
];
const LOCALES = ['ar', 'en'] as const;

/** A namespace followed by a key, e.g. "cars.count" or "werks.hero.title1". */
const KEY_LEAK =
  /\b(?:cars|car|studio|studioMeasure|werks|favorites|compare|register|admin|notFound|errors)\.[a-zA-Z][\w.]*/;

const visibleText = (page: Page) => page.evaluate(() => document.body.innerText);

async function check(page: Page, locale: 'ar' | 'en', where: string) {
  const text = await visibleText(page);

  for (const { form, standard } of DIALECT) {
    expect(
      mentions(text, form),
      `${where}: the dialect form "${form}" is on the page, the standard is "${standard}"`,
    ).toBe(false);
  }

  const leaked = text.match(KEY_LEAK);
  expect(
    leaked,
    `${where}: a message key is printed where a sentence belongs: ${leaked?.[0]}`,
  ).toBeNull();

  expect(text, `${where}: the page prints undefined, null or NaN`).not.toMatch(
    /\b(undefined|NaN)\b|>\s*null\s*</,
  );

  const html = await page.evaluate(() => ({
    dir: document.documentElement.dir,
    lang: document.documentElement.lang,
  }));
  expect(html.lang, `${where}: <html lang> is ${html.lang}`).toBe(locale);
  expect(html.dir, `${where}: <html dir> is ${html.dir}`).toBe(locale === 'ar' ? 'rtl' : 'ltr');
}

for (const locale of LOCALES) {
  test.describe(`rendered text (${locale})`, () => {
    for (const route of ROUTES) {
      test(`${locale}${route || '/'} prints clean text in its own language and direction`, async ({
        page,
      }) => {
        const response = await page.goto(`/${locale}${route}`, { waitUntil: 'load' });
        expect(response?.status(), `/${locale}${route} does not answer 200`).toBe(200);
        await check(page, locale, `/${locale}${route}`);
      });
    }

    test(`${locale}: a car detail page prints clean text`, async ({ page }) => {
      await page.goto(`/${locale}/cars`, { waitUntil: 'load' });
      const href = await page.evaluate(() => {
        const link = [...document.querySelectorAll('a[href*="/cars/"]')].find((a) =>
          /\/cars\/[^/]+$/.test(a.getAttribute('href') || ''),
        );
        return link?.getAttribute('href') ?? null;
      });
      expect(href, 'the catalogue lists no car to open').toBeTruthy();
      const response = await page.goto(href!, { waitUntil: 'load' });
      expect(response?.status(), `${href} does not answer 200`).toBe(200);
      await check(page, locale, href!);
    });

    test(`${locale}: the 404 page prints clean text`, async ({ page }) => {
      const response = await page.goto(`/${locale}/this-route-does-not-exist`, {
        waitUntil: 'load',
      });
      expect(response?.status()).toBe(404);
      await check(page, locale, `/${locale}/404`);
    });

    test(`${locale}: the language switch leads to the other locale and flips the direction`, async ({
      page,
    }) => {
      await page.goto(`/${locale}/cars`, { waitUntil: 'load' });
      const other = locale === 'ar' ? 'en' : 'ar';
      /* What the switch does today, as e2e/public.spec.ts states it: it goes to the
         other locale's home page, not to the same page in the other locale. That is
         a product decision on the design branch, not something this test decides;
         if the owner ever makes the switch keep the page, this test and
         public.spec.ts both have to move with it. */
      const switcher = page.locator(`header a.lang[lang="${other}"]`).first();
      await expect(switcher, 'the header offers no switch to the other locale').toHaveCount(1);
      await expect(switcher).toHaveAttribute('href', `/${other}`);
      await switcher.click();
      /* A next/link client transition fires no page load, so wait on the URL. */
      await page.waitForURL((url) => url.pathname === `/${other}`, { timeout: 15000 });
      const html = await page.evaluate(() => ({
        dir: document.documentElement.dir,
        lang: document.documentElement.lang,
      }));
      expect(html.lang).toBe(other);
      expect(html.dir).toBe(other === 'ar' ? 'rtl' : 'ltr');
      await check(page, other, `/${other} after the switch`);
    });
  });
}
