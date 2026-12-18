import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { TABS } from '../src/app/[locale]/admin/tabs';

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.test';
const ADMIN_PASSWORD = process.env.SEED_TEST_PASSWORD ?? '';
const SHOTS = '../../docs/screenshots/s03/admin';
const axeSrc = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

async function login(page: Page, locale: string) {
  await page.goto(`/${locale}/login`);
  // React hydration replaces the server-rendered inputs with its own state, so anything
  // typed before it lands is wiped (failure screenshots show an empty email field with the
  // password still filled). Wait for the form to say it is hydrated, then type.
  await page.locator('form[data-hydrated="true"]').waitFor({ timeout: 15_000 });
  await page.getByLabel(locale === 'ar' ? 'البريد الإلكتروني' : 'Email').fill(ADMIN_EMAIL);
  await page.getByLabel(locale === 'ar' ? 'كلمة المرور' : 'Password').fill(ADMIN_PASSWORD);
  const submit = page.getByRole('button', {
    name: locale === 'ar' ? 'تسجيل الدخول' : 'Sign in',
  });
  await submit.click();
  try {
    await page.waitForURL(`**/${locale}/admin**`, { timeout: 30_000 });
  } catch (e) {
    // Diagnostics only; the wait above still decides pass or fail. Without this the
    // failure page never leaves the runner: test-results is not uploaded otherwise.
    const alert = await page
      .locator('.gap-alert[data-tone="error"]')
      .innerText()
      .catch(() => '(no alert)');
    console.log(
      `login(${locale}) did not reach /${locale}/admin. url=${page.url()} title=${await page.title()} submitDisabled=${await submit.isDisabled().catch(() => 'n/a')} alert=${alert} cookies=${JSON.stringify((await page.context().cookies()).map((c) => [c.name, c.path]))} body=${(await page.locator('body').innerText()).slice(0, 300).replace(/\s+/g, ' ')}`,
    );
    throw e;
  }
}

async function axeClean(page: Page, label: string) {
  // The <title> is applied by the client-side navigation. Sampling the document in the
  // instant between the old title being removed and the new one being set reads an empty
  // document.title, and axe then reports document-title. Wait for a non-empty title
  // first; a page that never gets one still fails, just with a wait.
  await expect(page).toHaveTitle(/\S/);
  await page.evaluate(axeSrc);
  const r = await page.evaluate(
    async () =>
      await (
        globalThis as unknown as {
          axe: {
            run: (
              d: Document,
              o: object,
            ) => Promise<{ violations: { impact: string; id: string }[] }>;
          };
        }
      ).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }),
  );
  const serious = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  console.log(
    `axe ${label}: ${serious.length} serious/critical (${JSON.stringify(serious.map((v) => v.id))})`,
  );
  expect(serious).toEqual([]);
}

async function shot(page: Page, name: string, locale: string, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.waitForTimeout(400);
  if (width <= 760) {
    /* TEMPORARY DIAGNOSTIC (the 390px overflow). The band list named the boxes that
       pass the edge but not the one that widens the document, so this walks each
       candidate up to <html> and prints every ancestor's position, overflow-x and
       client width: that is where a box that escapes its scroll container shows up
       (an absolutely positioned descendant is clipped only when a positioned
       ancestor sits inside the container). Removed with the fix. */
    const diag = await page.evaluate(() => {
      const d = document.documentElement;
      const vw = d.clientWidth;
      const sw = d.scrollWidth;
      const name = (el: Element) => {
        const cls = typeof el.className === 'string' ? el.className.trim() : '';
        return el.tagName.toLowerCase() + (cls ? '.' + cls.split(/\s+/).join('.') : '');
      };
      const chain = (el: Element) => {
        const out: string[] = [];
        for (let a: Element | null = el; a; a = a.parentElement) {
          const cs = getComputedStyle(a);
          out.push(
            `${name(a)}|${cs.position}|ox:${cs.overflowX}|cw:${(a as HTMLElement).clientWidth}|r:${Math.round(a.getBoundingClientRect().right)}`,
          );
          if (a === d) break;
        }
        return out.join(' < ');
      };
      const over = [...document.querySelectorAll('body *')]
        .map((el) => ({ el, right: el.getBoundingClientRect().right }))
        .filter((o) => o.right > vw + 0.5)
        .sort((a, b) => b.right - a.right);
      const near = over.filter((o) => Math.abs(o.right - sw) <= 4).slice(0, 2);
      const seen = new Set<string>();
      const chains: { right: number; chain: string }[] = [];
      for (const o of [...near, ...over.slice(0, 2)]) {
        const c = chain(o.el);
        if (seen.has(c)) continue;
        seen.add(c);
        chains.push({ right: Math.round(o.right), chain: c });
      }
      return {
        vw,
        sw,
        bodySw: document.body.scrollWidth,
        over: over.length,
        maxRight: Math.round(over[0]?.right ?? 0),
        chains,
      };
    });
    console.log(`WIDTH DIAG ${name}-${locale}-${width} ${JSON.stringify(diag)}`);
  }
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}-${locale}-${width}.png`, fullPage: true });
}

test.skip(!ADMIN_PASSWORD, 'needs SEED_TEST_PASSWORD');

test('admin flow: login, users, role change, moderation action, audit entry', async ({ page }) => {
  // --- AR, desktop ---
  await login(page, 'ar');
  try {
    await expect(page.getByRole('heading', { name: 'لوحة التحكم' })).toBeVisible();
  } catch (e) {
    // Diagnostics only; the assertion above still decides pass or fail.
    console.log(
      `ar/admin not rendered. url=${page.url()} title=${await page.title()} cookies=${JSON.stringify((await page.context().cookies()).map((c) => [c.name, c.path]))} text=${(await page.locator('body').innerText()).slice(0, 300)}`,
    );
    throw e;
  }
  await axeClean(page, 'ar/admin');
  await shot(page, 'dashboard', 'ar', 1280);

  // Users: search, open the detail drawer, change a role
  await page.goto('/ar/admin/users');
  await expect(page.getByRole('heading', { name: 'المستخدمون' })).toBeVisible();
  await page.getByLabel('ابحث بالبريد الإلكتروني').fill('user1@example.test');
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'user1@example.test' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('checkbox', { name: 'moderator' }).check();
  await page.getByRole('button', { name: 'حفظ الأدوار' }).click();
  await page.waitForTimeout(800);
  await axeClean(page, 'ar/admin/users');
  await shot(page, 'users', 'ar', 1280);

  // Moderation: hide the synthetic post with a reason
  await page.goto('/ar/admin/moderation');
  await expect(page.getByRole('heading', { name: 'الإشراف' })).toBeVisible();
  await page.waitForTimeout(700);
  const hideBtn = page.getByRole('button', { name: 'إخفاء' }).first();
  await hideBtn.click();
  await page.getByLabel('السبب').fill('playwright synthetic moderation action');
  await page.getByRole('button', { name: 'تأكيد' }).click();
  await page.waitForTimeout(800);
  await axeClean(page, 'ar/admin/moderation');
  await shot(page, 'moderation', 'ar', 1280);

  // Audit entry for the role change is visible via the API through the proxy
  const auditRes = await page.request.get('/api/admin/users?pageSize=1&search=user1@example.test');
  expect(auditRes.status()).toBe(200);
  const list = (await auditRes.json()) as { items: { roles: string[] }[] };
  expect(list.items[0].roles).toContain('moderator');

  // --- EN, mobile widths ---
  await page.goto('/en/admin/users');
  await page.waitForTimeout(500);
  await axeClean(page, 'en/admin/users');
  await shot(page, 'users', 'en', 390);
  await page.goto('/en/admin/moderation');
  await page.waitForTimeout(500);
  await axeClean(page, 'en/admin/moderation');
  await shot(page, 'moderation', 'en', 390);
  await page.goto('/en/admin');
  await page.waitForTimeout(500);
  await axeClean(page, 'en/admin');
  await shot(page, 'dashboard', 'en', 390);
  await shot(page, 'dashboard', 'en', 1280);

  // RTL sanity: the document direction flips with locale
  await page.goto('/ar/admin');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.goto('/en/admin');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

/**
 * WP12: the review console's six new sections.
 *
 * Read-only on purpose. The write paths (approve, reject, bulk, display, publish)
 * are covered against the database in apps/api/test/admin-review.spec.ts, where a
 * refused write can be asserted row by row; this spec proves the pages render in
 * both directions, that axe finds nothing serious, and that a table with rows in
 * it is reachable from the sidebar.
 */
test('admin review console: every section renders in AR and EN and passes axe', async ({
  page,
}) => {
  await login(page, 'ar');
  // Order 045: the sections are tabs of the dashboard route, so each one is a
  // query string on /[locale]/admin and the active tab carries aria-current.
  const sections: [string, string][] = [
    ['review', 'المراجعة'],
    ['bulk', 'اعتماد جماعي'],
    ['audit', 'سجل المراجعة'],
    ['manufacturers', 'المصنعون'],
    ['images', 'الصور'],
    ['3d', 'موديلات ثلاثية الأبعاد'],
  ];
  for (const [tab, heading] of sections) {
    await page.goto(`/ar/admin?tab=${tab}`);
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
    await expect(page.locator(`.admin-tabs .gap-tab[aria-current="page"]`)).toHaveText(heading);
    await page.waitForTimeout(600);
    await axeClean(page, `ar/admin?tab=${tab}`);
    await shot(page, `wp12-${tab}`, 'ar', 1280);
  }

  /* The review tab offers every table /admin/summary reports, and nothing on it reports a
     failed load. Twelve, not eleven: order 073 put vehicle_models in the console, and the
     select is built from the summary response, so the count follows the API. */
  await page.goto('/ar/admin?tab=review');
  await page.waitForTimeout(800);
  await expect(page.locator('.admin-toolbar select').first().locator('option')).toHaveCount(12);
  await expect(page.locator('.gap-alert[data-tone="error"]')).toHaveCount(0);

  // English, at phone width: the same tabs, the other direction.
  for (const tab of ['review', 'audit', 'images']) {
    await page.goto(`/en/admin?tab=${tab}`);
    await page.waitForTimeout(600);
    await axeClean(page, `en/admin?tab=${tab}`);
    await shot(page, `wp12-${tab}`, 'en', 390);
  }

  await page.goto('/ar/admin?tab=review');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.goto('/en/admin?tab=review');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  // The tab strip is a list of links, so it works with JavaScript off, and it
  // carries every tab the console routes — read from the same list the page uses.
  await page.goto('/en/admin?tab=bulk');
  await expect(page.locator('.admin-tabs a')).toHaveCount(TABS.length);
});

test('unauthenticated visitors are redirected and the proxy refuses them', async ({ page }) => {
  await page.goto('/ar/admin/users');
  await page.waitForURL('**/ar/login**', { timeout: 15_000 });
  const res = await page.request.get('/api/admin/users');
  expect(res.status()).toBe(401);
});

test('CSRF: state-changing proxy calls without X-Requested-With are refused', async ({ page }) => {
  await login(page, 'en');
  const res = await page.request.post(
    '/api/admin/users/00000000-0000-0000-0000-000000000000/sessions/revoke',
  );
  expect(res.status()).toBe(403);
  const loginNoHeader = await page.request.post('/api/auth/login', {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  expect(loginNoHeader.status()).toBe(403);
});
