import { expect, test } from '@playwright/test';

/**
 * Diagnosis only, temporary. Two open questions, no assertion on either: the logs are
 * the result. Deleted before this branch is merged.
 *
 * 1. Where does the <title> live on the session-gated (dynamic) routes? A client-side
 *    navigation to /ar/admin must end with a non-empty document.title, because axe
 *    reports `document-title` when it does not.
 * 2. What does the EN sign-in click do on WebKit? admin.spec.ts:123 waits 30s for
 *    **\/en/admin** and never gets there.
 */
const PW = process.env.SEED_TEST_PASSWORD ?? '';
const EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.test';

test('diagnose: title element on /ar/login and after the client-side nav to /ar/admin', async ({
  page,
  browserName,
}) => {
  test.skip(!PW, 'needs SEED_TEST_PASSWORD');

  const rawProbe = async (path: string) => {
    const raw = await (await page.request.get(path)).text();
    const t = raw.indexOf('<title');
    const head = raw.indexOf('</head>');
    console.log(
      `[${browserName}] raw ${path}: titleIndex=${t} headEnd=${head} titleInHead=${t > -1 && t < head} bytes=${raw.length}`,
    );
  };

  const probe = async (label: string) => {
    const state = await page.evaluate(() => ({
      url: location.href,
      title: document.title,
      headTitles: Array.from(document.head.querySelectorAll('title')).map((t) => t.textContent),
      allTitles: Array.from(document.querySelectorAll('title')).map((t) => [
        t.parentElement?.tagName ?? '?',
        t.textContent,
      ]),
    }));
    console.log(`[${browserName}] ${label} ${JSON.stringify(state)}`);
  };

  await rawProbe('/ar/login');
  await page.goto('/ar/login');
  await probe('login-ssr');
  await page.getByLabel('البريد الإلكتروني').fill(EMAIL);
  await page.getByLabel('كلمة المرور').fill(PW);
  await page.getByRole('button', { name: 'تسجيل الدخول' }).click();
  await page.waitForURL('**/ar/admin**', { timeout: 30_000 });
  await probe('admin-nav-immediate');
  await page.waitForTimeout(1500);
  await probe('admin-nav-plus-1.5s');
  await rawProbe('/ar/admin');
  expect(1).toBe(1);
});

test('diagnose: EN sign-in click, then what the page does for eight seconds', async ({
  page,
  browserName,
}) => {
  test.skip(!PW, 'needs SEED_TEST_PASSWORD');
  await page.goto('/en/login');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password').fill(PW);
  await page.getByRole('button', { name: 'Sign in' }).click();
  for (let i = 1; i <= 8; i += 1) {
    await page.waitForTimeout(1000);
    const text = (await page.locator('body').innerText()).slice(0, 160).replace(/\s+/g, ' ');
    console.log(
      `[${browserName}] en t+${i}s url=${page.url()} title=${await page.title()} text=${text}`,
    );
  }
  expect(1).toBe(1);
});

test('diagnose: how late the login form hydrates, per engine', async ({ page, browserName }) => {
  test.skip(!PW, 'needs SEED_TEST_PASSWORD');
  await page.route('**/api/auth/login', (route) => route.abort('connectionrefused'));
  const started = Date.now();
  await page.goto('/ar/login');
  const read = async (label: string) =>
    console.log(
      `[${browserName}] ${label} t+${Date.now() - started}ms hydrated=${await page.locator('form').getAttribute('data-hydrated')} url=${page.url()}`,
    );
  await read('after-goto');
  await page.getByLabel('البريد الإلكتروني').fill(EMAIL);
  await read('after-email-fill');
  await page.getByLabel('كلمة المرور').fill(PW);
  await read('after-password-fill');
  await page.getByRole('button', { name: 'تسجيل الدخول' }).click();
  await page.waitForTimeout(1500);
  await read('after-click');
  console.log(
    `[${browserName}] alert-visible=${await page.locator('.gap-alert[data-tone="error"]').isVisible()}`,
  );
  expect(1).toBe(1);
});
