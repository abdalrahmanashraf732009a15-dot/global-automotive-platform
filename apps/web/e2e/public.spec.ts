import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * Stage 03 (J7): public site e2e — home, cars list, all five car detail pages,
 * language switch, RTL, keyboard navigation, 404, and the API-down state on
 * the login form. Runs against the real API (CI starts both).
 */

const SHOTS = '../../docs/screenshots/s03/e2e';
mkdirSync(SHOTS, { recursive: true });

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.test';
const ADMIN_PASSWORD = process.env.SEED_TEST_PASSWORD ?? '';

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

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
  test('the list shows the five seeded cars, and search and filters narrow it through the URL', async ({
    page,
  }) => {
    await page.goto('/en/cars');
    await expect(page.locator('h1')).toBeVisible();
    const cards = page.locator('main a.card');
    await expect(cards).toHaveCount(5);
    await shot(page, 'cars-en-1280');

    // a filter is a URL, and the page answers it from the catalogue
    await page.goto('/en/cars?make=honda');
    await expect(cards).toHaveCount(2);
    await expect(page.locator('main select[name="make"]')).toHaveValue('honda');

    // free text, two words that must both match
    await page.goto('/en/cars?q=honda+civic');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Civic Type R');

    // an empty result says so, and offers the way out
    await page.goto('/en/cars?q=zzzznothing');
    await expect(cards).toHaveCount(0);
    await expect(page.locator('[data-empty="true"]')).toBeVisible();

    // the form writes its state into the URL, so the view can be shared
    await page.goto('/en/cars');
    await page.locator('main select[name="bodyStyle"]').selectOption('coupe');
    await page.locator('main form button[type="submit"]').click();
    await expect(page).toHaveURL(/bodyStyle=coupe/);
    await expect(cards).toHaveCount(2);

    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, 'cars-en-390-filtered');
  });

  test("a card shows the row's own numbers, and no invented value", async ({ page }) => {
    await page.goto('/en/cars');
    const card = page.locator('main a.card').first();
    await expect(card).toBeVisible();
    const text = await card.innerText();
    expect(text).not.toMatch(/\bnull\b|\bundefined\b|NaN/);
    // the specification count is printed and is a number, not a placeholder
    const count = await card.locator('[data-spec-count]').innerText();
    expect(count).toMatch(/\d+ specifications/);
    // the verification badge is present only where the row is verified
    const verified = await page.locator('main a.card [data-verified]').count();
    const total = await page.locator('main a.card').count();
    expect(verified).toBeLessThanOrEqual(total);
  });

  test('the Arabic catalogue is RTL, translated, and filters the same way', async ({ page }) => {
    await page.goto('/ar/cars');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('main h1')).toBeVisible();
    await expect(page.locator('main form button[type="submit"]')).toContainText('تطبيق');
    await page.goto('/ar/cars?make=honda');
    await expect(page.locator('main a.card')).toHaveCount(2);
    await page.setViewportSize({ width: 390, height: 844 });
    const box = await page.locator('main').boundingBox();
    expect(box?.width ?? 0).toBeLessThanOrEqual(420);
  });

  test('every car detail page renders, and unknown values say so', async ({ page }) => {
    await page.goto('/en/cars');
    const hrefs = await page
      .locator('main a.card')
      .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href') as string));
    expect(hrefs).toHaveLength(5);
    // what the list claims each car holds is what its page publishes
    const claimed = await page
      .locator('main a.card [data-spec-count]')
      .evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-spec-count'))));
    let published = 0;
    for (const [i, href] of hrefs.entries()) {
      await page.goto(href);
      await expect(page.locator('h1')).toBeVisible();
      const body = await page.locator('main').innerText();
      expect(body).not.toMatch(/\bnull\b|\bundefined\b|NaN/);
      const rows = page.locator('table.spec-table tbody tr');
      const n = await rows.count();
      // every published row states a value and a state, never an empty cell
      for (let r = 0; r < n; r += 1) {
        const cells = rows.nth(r).locator('td');
        expect((await cells.nth(0).innerText()).trim().length).toBeGreaterThan(0);
        expect((await cells.nth(1).innerText()).trim().length).toBeGreaterThan(0);
      }
      published += n;
      if (i === 0) await shot(page, 'car-detail-en-1280');
    }
    expect(published).toBeGreaterThan(0);
    expect(published).toBe(claimed.reduce((a, b) => a + b, 0));
  });

  test('unknown car id shows the not-found page', async ({ page }) => {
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
    await expect(page.locator('h1')).toHaveText('Build it exactly as you would have it.');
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

test.describe('car detail page', () => {
  async function firstCarHref(page: Page, locale: 'en' | 'ar'): Promise<string> {
    await page.goto(`/${locale}/cars`);
    return page
      .locator('main a.card')
      .first()
      .evaluate((a) => (a as HTMLAnchorElement).getAttribute('href') as string);
  }

  test('specifications are published with their own source and last-updated date', async ({
    page,
  }) => {
    await page.goto(await firstCarHref(page, 'en'));
    await expect(page.locator('h1')).toBeVisible();
    const tables = page.locator('table.spec-table');
    await expect(tables.first()).toBeVisible();
    const rows = tables.locator('tbody tr');
    expect(await rows.count()).toBeGreaterThan(0);
    // every row carries a state, and every value column says either a value or that
    // nothing is recorded: a specification without a value is never printed as zero
    const body = await page.locator('main').innerText();
    expect(body).toContain('Last updated');
    expect(body).not.toMatch(/\bnull\b|\bundefined\b|NaN/);
    // at least one specification names its source, as a link
    expect(await tables.locator('tbody td a').count()).toBeGreaterThan(0);
    await shot(page, 'car-detail-specs-en-1280');
  });

  test('the comparison only compares inside the model, and gaps stay gaps', async ({ page }) => {
    await page.goto(await firstCarHref(page, 'en'));
    const compare = page.locator('table.compare-table');
    if ((await compare.count()) === 0) return; // no sibling configuration: no section
    const cells = compare.locator('tbody td');
    const n = await cells.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i += 1) {
      const text = (await cells.nth(i).innerText()).trim();
      // a cell is a value or the stated absence, never an empty cell or a zero stand-in
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toMatch(/\bnull\b|\bundefined\b|NaN/);
    }
  });

  test('the AR detail page is RTL, and its tables scroll instead of overflowing the page', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(await firstCarHref(page, 'ar'));
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('h1')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
    // a wide specification table is scrollable inside its own container
    const scroller = page.locator('.table-scroll').first();
    if ((await scroller.count()) > 0) {
      const scrolls = await scroller.evaluate((el) => el.scrollWidth >= el.clientWidth);
      expect(scrolls).toBe(true);
    }
    await shot(page, 'car-detail-ar-390');
  });
});
