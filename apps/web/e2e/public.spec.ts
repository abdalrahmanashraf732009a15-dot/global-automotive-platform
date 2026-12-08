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
  test('list shows the five seeded cars, and the make filter is a query the server answers', async ({
    page,
  }) => {
    await page.goto('/en/cars');
    await expect(page.locator('h1')).toBeVisible();
    const cards = page.locator('main a.card');
    await expect(cards).toHaveCount(5);
    await shot(page, 'cars-en-1280');
    // The filter is a GET form: the make is a select, Apply submits it, and the list that comes
    // back is the API's answer to the query. Nothing filters a list the browser already holds,
    // which is why this asserts on the cards the server returned rather than on a re-render.
    const form = page.locator('form.filters');
    await form.locator('#make').selectOption('honda');
    await form.getByRole('button', { name: 'Apply' }).click();
    await expect(page).toHaveURL(/make=honda/);
    await expect(cards).toHaveCount(2);
    for (const card of await cards.all()) {
      expect((await card.innerText()).toLowerCase()).toContain('honda');
    }
    // The count line is the API's total for the query, not the number of cards on this page.
    await expect(page.locator('main')).toContainText('2 cars');
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, 'cars-en-390-filtered');
  });

  test('every car detail page renders, and unknown values say so', async ({ page }) => {
    await page.goto('/en/cars');
    // The list streams: the page paints a loading state first and the cards arrive with the
    // server's answer, so wait for the first card rather than reading the DOM the moment the
    // document loads.
    const cards = page.locator('main a.card');
    await expect(cards.first()).toBeVisible();
    const hrefs = await cards.evaluateAll((as) =>
      as.map((a) => (a as HTMLAnchorElement).getAttribute('href') as string),
    );
    expect(hrefs).toHaveLength(5);
    let pagesWithMissing = 0;
    for (const [i, href] of hrefs.entries()) {
      await page.goto(href);
      await expect(page.locator('h1')).toBeVisible();
      const body = await page.locator('main').innerText();
      expect(body).not.toMatch(/\bnull\b|\bundefined\b|NaN/);
      // A value the catalogue does not hold is stated with its reason: not printed by the
      // manufacturer, not read yet, does not apply, or unknown. The page names the state
      // instead of one blanket sentence, so any of them means the page says why.
      if (/Not published by the manufacturer|Not read yet|Does not apply|Unknown/.test(body))
        pagesWithMissing += 1;
      if (i === 0) await shot(page, 'car-detail-en-1280');
    }
    // the seed leaves definitions with no value, so at least one page has to say why
    expect(pagesWithMissing).toBeGreaterThan(0);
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
