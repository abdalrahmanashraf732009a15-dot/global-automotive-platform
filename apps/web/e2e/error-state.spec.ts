import { expect, test, type Page } from '@playwright/test';

/**
 * The error state, tested where it happens.
 *
 * A server render that throws cannot be produced from the browser: the throw happens
 * during the server render, before any page exists. Stopping the API is not enough
 * either, and that is worth knowing: the pages that read the API are statically
 * generated with `revalidate`, and a failure during on-demand generation returns the
 * framework's own 500 before React's boundary is reached (measured against
 * `/[locale]/cars/[id]` with an id that was not prerendered, API stopped).
 *
 * So the throw comes from `/[locale]/error-probe`, a route that only throws when the
 * server was started with GAP_ERROR_PROBE=1 and otherwise 404s like any unknown URL.
 * Run it as:
 *   GAP_ERROR_PROBE=1 pnpm start        # in one shell
 *   npx playwright test error-state     # in another
 *
 * What this holds: the locale's own sentence is on the page, the heading is a sentence
 * and not a status code, no framework text reaches the reader, the language and
 * direction are the locale's, and the header is still there, which is the reader's
 * evidence that the rest of the site still works. What it cannot hold: whether the
 * Arabic reads well. That is a human read, and the report carries it as one.
 */
const bodyText = (page: Page) => page.evaluate(() => document.body.innerText);

async function open(page: Page, locale: 'ar' | 'en') {
  const response = await page.goto(`/${locale}/error-probe`, { waitUntil: 'load' });
  test.skip(
    response?.status() === 404,
    'the error probe is off: start the web server with GAP_ERROR_PROBE=1 to run this',
  );
  expect(response?.status(), 'a throwing render should answer 500').toBe(500);
}

test.describe('the error state', () => {
  test('ar: a failing render prints the Arabic sentence, not a status code', async ({ page }) => {
    await open(page, 'ar');

    /* The assertions are locator-based on purpose: the error document arrives with its
       markup, and the body has no rendered text for the first few hundred milliseconds,
       so a single innerText snapshot taken at `load` reads empty. toContainText retries
       until the text is really there. */
    const body = page.locator('body');
    await expect(body, 'the Arabic heading is missing').toContainText('تعذّر تحميل هذه الصفحة');
    await expect(body, 'the sentence does not say the rest of the site still works').toContainText(
      'باقي الموقع يعمل كما هو',
    );
    await expect(body, 'the way forward to the catalogue is missing').toContainText('الكتالوج');
    await expect(body, 'framework error text reached the reader').not.toContainText(
      'Internal Server Error',
    );

    const text = (await bodyText(page)).replace(/\s+/g, ' ').trim();
    expect(text.length, 'the page is a status code and nothing else').toBeGreaterThan(80);
    expect(text, 'the heading is a status code').not.toMatch(/^\s*500\b/);

    const html = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
    }));
    expect(html, 'the error page lost the locale direction').toEqual({ lang: 'ar', dir: 'rtl' });

    await expect(page.locator('header.top'), 'the site header is gone too').toBeVisible();
    await expect(page.getByRole('button', { name: 'إعادة المحاولة' })).toBeVisible();
  });

  test('en: a failing render prints the English sentence, not a status code', async ({ page }) => {
    await open(page, 'en');

    /* The site's headings are uppercased in CSS and innerText reports what is rendered,
       so the English assertions are case-insensitive on purpose. */
    const body = page.locator('body');
    await expect(body, 'the English heading is missing').toContainText(/this page could not load/i);
    await expect(body, 'the sentence does not say the rest of the site still works').toContainText(
      /the rest of the site still works/i,
    );
    await expect(body, 'the retry control is missing').toContainText(/try again/i);
    await expect(body, 'framework error text reached the reader').not.toContainText(
      'Internal Server Error',
    );

    const html = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      dir: document.documentElement.dir,
    }));
    expect(html, 'the error page lost the locale direction').toEqual({ lang: 'en', dir: 'ltr' });

    await expect(page.locator('header.top'), 'the site header is gone too').toBeVisible();
  });
});
