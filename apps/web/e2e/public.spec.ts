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
    await expect(page.locator('h1')).toHaveText("Unleash your car's performance.");
    await shot(page, 'home-en-1280');
  });
});

test.describe('cars list and detail', () => {
  test('list shows the five seeded cars and the make filter works', async ({ page }) => {
    await page.goto('/en/cars');
    await expect(page.locator('h1')).toBeVisible();
    const cards = page.locator('main article.car-card');
    await expect(cards).toHaveCount(5);
    // the count agrees with the number: five cars is the plural form, not "5 car"
    await expect(page.locator('.cat-count')).toHaveText('Showing 5 cars');
    await shot(page, 'cars-en-1280');
    // filter by make: the reference's filter bar is a select, and picking one writes ?make= to the URL
    await page.locator('#f-make').selectOption('honda');
    await expect(cards).toHaveCount(2);
    await expect(page.locator('.cat-count')).toHaveText('Showing 2 cars');
    await expect(page).toHaveURL(/make=honda/);
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, 'cars-en-390-filtered');
  });

  test('every car detail page renders, and unknown values say so', async ({ page }) => {
    await page.goto('/en/cars');
    const hrefs = await page
      .locator('main article.car-card a.car-cta')
      .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href') as string));
    expect(hrefs).toHaveLength(5);
    let pagesWithUnknown = 0;
    for (const [i, href] of hrefs.entries()) {
      await page.goto(href);
      await expect(page.locator('h1')).toBeVisible();
      const body = await page.locator('main').innerText();
      expect(body).not.toMatch(/\bnull\b|\bundefined\b|NaN/);
      if (body.includes('Not published by the manufacturer')) pagesWithUnknown += 1;
      if (i === 0) await shot(page, 'car-detail-en-1280');
    }
    // the seed leaves at least one specification unpublished
    expect(pagesWithUnknown).toBeGreaterThan(0);
  });

  test('unknown car id shows the not-found page', async ({ page }) => {
    const res = await page.goto('/en/cars/00000000-0000-4000-8000-000000000000');
    expect(res?.status()).toBe(404);
    await expect(page.locator('h1')).toHaveText('404');
    await expect(page.locator('.nf-title')).toHaveText('Page not found');
  });
});

test.describe('language switch, RTL and keyboard', () => {
  test('switching language goes to the other locale home page', async ({ page }) => {
    await page.goto('/ar/cars');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    // the switcher goes to the other locale's home (not the same page)
    await page.locator('header a.lang[lang="en"]').click();
    await page.waitForURL('**/en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('h1')).toHaveText("Unleash your car's performance.");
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
    await expect(page.locator('.nf-title')).toHaveText('الصفحة غير موجودة');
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
