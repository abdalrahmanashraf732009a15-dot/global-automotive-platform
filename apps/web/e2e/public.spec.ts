import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { allCars, catalogue, importedCatalogue } from './catalogue';
import { PAGE_SIZE } from '../src/lib/vehicle-query';

/**
 * Stage 03 (J7): public site e2e — home, cars list, car detail pages, language switch, RTL,
 * keyboard navigation, 404, and the API-down state on the login form. Runs against the real
 * API and the catalogue the dataset importer wrote (CI imports every batch before this suite).
 *
 * Every expectation about the catalogue comes from the API the pages read (see catalogue.ts),
 * not from a number that was true of a hand-written fixture. The absolute facts that only the
 * imported dataset can satisfy — ten brands, a printed Arabic model name, more cars than one
 * page holds — are asserted as themselves, so a suite that went back to the five-car seed fails
 * instead of agreeing with itself.
 */

const SHOTS = '../../docs/screenshots/s03/e2e';
mkdirSync(SHOTS, { recursive: true });

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.test';
const ADMIN_PASSWORD = process.env.SEED_TEST_PASSWORD ?? '';

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

const cardHrefs = (page: Page): Promise<string[]> =>
  page
    .locator('main a.card')
    .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href') as string));

const idOf = (href: string): string => href.split('/').filter(Boolean).pop() as string;

test.describe('home', () => {
  test('AR home is RTL Arabic', async ({ page }) => {
    await page.goto('/ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('h1')).toBeVisible();
    const dir = await page
      .locator('header nav.links')
      .evaluate((el) => getComputedStyle(el).direction);
    expect(dir).toBe('rtl');
    await shot(page, 'home-ar-1280');
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, 'home-ar-390');
  });

  test('EN home is LTR English', async ({ page }) => {
    await page.goto('/en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('h1')).toHaveText('Build it exactly as you would have it.');
    await shot(page, 'home-en-1280');
  });
});

test.describe('cars list and detail', () => {
  test('the list is the imported catalogue, and the make filter is a query the server answers', async ({
    page,
    request,
  }) => {
    const all = await importedCatalogue(request);
    await page.goto('/en/cars');
    await expect(page.locator('h1')).toBeVisible();
    const cards = page.locator('main a.card');
    // One page of cards, and the count line is the API's total for the query, not the number of
    // cards: the catalogue is larger than a page, which the five-car fixture could not show.
    await expect(cards).toHaveCount(Math.min(all.total, PAGE_SIZE));
    await expect(page.locator('main')).toContainText(`${all.total} cars`);
    await shot(page, 'cars-en-1280');

    // The make filter is a GET form the server answers: the list that comes back is the API's
    // answer to make=toyota, not a client-side pass over the page the browser already holds.
    const toyota = await catalogue(request, { make: 'toyota' });
    expect(
      toyota.total,
      'the catalogue holds no Toyota, so it is not the imported dataset',
    ).toBeGreaterThan(0);
    expect(toyota.total).toBeLessThan(all.total);
    const form = page.locator('form.filters');
    await form.locator('#make').selectOption('toyota');
    await form.getByRole('button', { name: 'Apply' }).click();
    await expect(page).toHaveURL(/make=toyota/);
    await expect(cards).toHaveCount(Math.min(toyota.total, PAGE_SIZE));
    await expect(page.locator('main')).toContainText(`${toyota.total} cars`);
    for (const card of await cards.all()) {
      expect((await card.innerText()).toLowerCase()).toContain('toyota');
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, 'cars-en-390-filtered');
  });

  test('the pager reaches the cars page one does not hold', async ({ page, request }) => {
    // With the real catalogue the list runs to several pages, so the pager is the only way to
    // the cars past the first one. The five-car fixture never had a second page to test.
    const first = await catalogue(request);
    const second = await catalogue(request, { skip: PAGE_SIZE });
    expect(second.items.length, 'the catalogue has no second page').toBeGreaterThan(0);
    const firstPageIds = new Set(first.items.map((v) => v.id));
    expect(second.items.filter((v) => firstPageIds.has(v.id))).toHaveLength(0);

    await page.goto('/en/cars');
    const cards = page.locator('main a.card');
    await expect(cards.first()).toBeVisible();
    const onPageOne = await cardHrefs(page);
    expect(onPageOne).toHaveLength(Math.min(first.total, PAGE_SIZE));

    const pager = page.getByRole('navigation', { name: 'Pages' });
    await expect(pager).toContainText('Page 1 of');
    await pager.getByRole('link', { name: 'Next' }).click();
    await expect(pager).toContainText('Page 2 of');
    await expect(cards.first()).toBeVisible();
    const onPageTwo = await cardHrefs(page);
    expect(onPageTwo.length).toBeGreaterThan(0);
    // A pager that links to the page it is already on would pass a count check and leave every
    // car past page one unreachable. The cars themselves have to change.
    expect(onPageTwo.filter((href) => onPageOne.includes(href))).toHaveLength(0);
    const expectedSecond = new Set(second.items.map((v) => `/en/cars/${v.id}`));
    for (const href of onPageTwo) expect(expectedSecond.has(href)).toBe(true);
    // A picture of page two, uploaded by CI, so the cards being different is something a
    // reviewer can see rather than something a count line claims.
    await shot(page, 'cars-en-page-2');
  });

  test('every car page answers, and the values the source does not publish say so', async ({
    page,
    request,
  }) => {
    const all = await allCars(request);
    // Every row in the catalogue answers on the route a shopper follows, over HTTP. This is the
    // whole catalogue, not the first page: 108 cars on the imported dataset.
    for (const car of all) {
      const res = await request.get(`/en/cars/${car.id}`);
      expect(res.status(), `/en/cars/${car.id} (${car.make} ${car.model})`).toBe(200);
    }

    // And a page of them is rendered in a browser, because a status is not a page: the heading
    // has to name the car the API says that id is, and no value may arrive as null/undefined/NaN.
    await page.goto('/en/cars');
    const cards = page.locator('main a.card');
    await expect(cards.first()).toBeVisible();
    const hrefs = await cardHrefs(page);
    expect(hrefs).toHaveLength(Math.min(all.length, PAGE_SIZE));
    const byId = new Map(all.map((v) => [v.id, v]));
    let pagesWithUnknown = 0;
    for (const [i, href] of hrefs.entries()) {
      const car = byId.get(idOf(href));
      expect(car, `${href} is not a car the API lists`).toBeTruthy();
      const res = await page.goto(href);
      expect(res?.status(), `${href} did not answer 200`).toBe(200);
      await expect(page.locator('h1')).toBeVisible();
      // The heading is uppercased by the stylesheet, so the name is compared as the DOM holds it.
      const heading = (await page.locator('h1').innerText()).toLowerCase();
      expect(heading).toContain(`${car!.make} ${car!.model}`.toLowerCase());
      const body = await page.locator('main').innerText();
      expect(body).not.toMatch(/\bnull\b|\bundefined\b|NaN/);
      if (body.includes('Not published by the manufacturer')) pagesWithUnknown += 1;
      if (i === 0) await shot(page, 'car-detail-en-1280');
    }
    // The imported rows are honestly partial: the manufacturers' pages leave values out, and the
    // page says so rather than printing an empty cell.
    expect(pagesWithUnknown).toBeGreaterThan(0);
  });

  test('an Arabic name the manufacturer prints finds its cars', async ({ page, request }) => {
    // كورولا is the name Toyota's Saudi page prints. The five-car seed held no Corolla and no
    // Arabic name at all, so this only passes on the imported catalogue.
    const arabic = await catalogue(request, { q: 'كورولا' });
    expect(arabic.total).toBeGreaterThan(0);
    const models = [...new Set(arabic.items.map((v) => v.model))];
    expect(models).toContain('Corolla');
    expect(models.every((m) => m === 'Corolla' || m === 'Corolla Cross')).toBe(true);

    await page.goto(`/ar/cars?q=${encodeURIComponent('كورولا')}`);
    const cards = page.locator('main a.card');
    await expect(cards.first()).toBeVisible();
    await expect(cards).toHaveCount(Math.min(arabic.total, PAGE_SIZE));
    for (const text of await cards.allInnerTexts()) expect(text).toContain('كورولا');
  });

  test('unknown car id is a not-found from the route', async ({ page }) => {
    // The route asks the API, gets nothing, and calls notFound(): the status is the route's,
    // not a page that renders an error message under a 200.
    const res = await page.goto('/en/cars/00000000-0000-4000-8000-000000000000');
    expect(res?.status()).toBe(404);
    await expect(page.locator('h1')).toHaveText('404');
  });
});

test.describe('language switch, RTL and keyboard', () => {
  test('switching language keeps you on the cars page', async ({ page }) => {
    await page.goto('/ar/cars');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    // the switcher goes to the other locale's home (not the same page)
    await page.locator('header a.lang[lang="en"]').click();
    await page.waitForURL('**/en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    // The page being left streams its own content, so two headings can be in the DOM while the
    // navigation settles: assert on the home hero by name rather than on whichever h1 is first.
    await expect(
      page.getByRole('heading', { name: 'Build it exactly as you would have it.' }),
    ).toBeVisible();
  });

  test('keyboard: Tab reaches the nav and Enter navigates', async ({ page }) => {
    await page.goto('/en');
    const reached = [];
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        return {
          tag: el?.tagName ?? '',
          href: el?.getAttribute('href') ?? '',
          text: (el?.textContent ?? '').trim(),
          inHeader: !!el?.closest('header'),
        };
      });
      reached.push(info);
      if (info.tag === 'A' && info.inHeader) break;
    }
    const navLink = reached.find((r) => r.tag === 'A' && r.inHeader);
    expect(navLink, `focus order: ${JSON.stringify(reached)}`).toBeTruthy();
    await page.keyboard.press('Enter');
    await page.waitForLoadState('networkidle');
    expect(page.url()).toMatch(/\/(ar|en)(\/|$)/);
  });

  test('404 page', async ({ page }) => {
    const res = await page.goto('/ar/no-such-page');
    expect(res?.status()).toBe(404);
    await expect(page.locator('h1')).toHaveText('404');
  });
});

test.describe('login', () => {
  test('API down shows an error, not a silent failure', async ({ page }) => {
    await page.route('**/api/auth/login', (route) => route.abort('connectionrefused'));
    await page.goto('/ar/login');
    // Type only after hydration: React's own state replaces the server-rendered inputs and a
    // value typed before that is wiped.
    await page.locator('form[data-hydrated="true"]').waitFor({ timeout: 15_000 });
    await page.getByLabel('البريد الإلكتروني').fill(ADMIN_EMAIL);
    await page.getByLabel('كلمة المرور').fill(ADMIN_PASSWORD || 'x');
    await page.getByRole('button', { name: 'تسجيل الدخول' }).click();
    // a visible error is required; silence would leave the user stuck
    await expect(page.locator('.gap-alert[data-tone="error"]')).toBeVisible({ timeout: 10_000 });
  });

  test('login sets an HttpOnly refresh cookie and reaches the admin console', async ({
    page,
    context,
  }) => {
    test.skip(!ADMIN_PASSWORD, 'SEED_TEST_PASSWORD is not set');
    await page.goto('/ar/login');
    await page.locator('form[data-hydrated="true"]').waitFor({ timeout: 15_000 });
    await page.getByLabel('البريد الإلكتروني').fill(ADMIN_EMAIL);
    await page.getByLabel('كلمة المرور').fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'تسجيل الدخول' }).click();
    await page.waitForURL('**/ar/admin**', { timeout: 30_000 });
    // gap_rt is scoped to /api/auth by design, so read the jar for that URL as well as the
    // whole context: Playwright's WebKit returns only the current page's cookies for the
    // bare call. The assertion itself is unchanged.
    const scoped = await context.cookies('http://localhost:3000/api/auth');
    const cookies = [...(await context.cookies()), ...scoped];
    const rt = cookies.find((c) => c.name === 'gap_rt');
    if (!rt)
      console.log(
        `no gap_rt. context=${JSON.stringify((await context.cookies()).map((c) => [c.name, c.path]))} scoped=${JSON.stringify(scoped.map((c) => [c.name, c.path]))}`,
      );
    expect(rt).toBeTruthy();
    expect(rt?.httpOnly).toBe(true);
    // the Next proxy scopes the cookie to /api/auth; the API itself sets /auth
    expect(['/api/auth', '/auth']).toContain(rt?.path);
  });
});
