import { expect, test } from '@playwright/test';

/**
 * Diagnosis only, temporary: where does the refresh cookie go on WebKit?
 * Prints what the login proxy answers and what the browser keeps, so the WebKit
 * failure in public.spec.ts and admin.spec.ts can be attributed to the server or
 * to the browser's cookie store. No assertion on the cookie itself.
 */
const PW = process.env.SEED_TEST_PASSWORD ?? '';

test('diagnose: login proxy response and stored cookies', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(!PW, 'needs SEED_TEST_PASSWORD');
  await page.goto('/ar/login');
  const res = await page.request.post('/api/auth/login', {
    data: { email: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.test', password: PW },
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
  });
  console.log(`[${browserName}] proxy status=${res.status()}`);
  console.log(
    `[${browserName}] proxy set-cookie=${JSON.stringify(res.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie'))}`,
  );
  console.log(`[${browserName}] body=${(await res.text()).slice(0, 200)}`);
  console.log(
    `[${browserName}] jar after request=${JSON.stringify((await context.cookies()).map((c) => [c.name, c.path]))}`,
  );

  // Same call from inside the page, which is how the app logs in.
  const inPage = await page.evaluate(async (password) => {
    const r = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ email: 'admin@example.test', password }),
    });
    return { status: r.status, body: (await r.text()).slice(0, 200) };
  }, PW);
  console.log(`[${browserName}] in-page status=${inPage.status} body=${inPage.body}`);
  console.log(
    `[${browserName}] jar after in-page=${JSON.stringify((await context.cookies()).map((c) => [c.name, c.path]))}`,
  );

  // The CSRF guard: the same call without the header must be refused.
  const noHeader = await page.evaluate(async (password) => {
    const r = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@example.test', password }),
    });
    return { status: r.status, body: (await r.text()).slice(0, 200) };
  }, PW);
  console.log(`[${browserName}] no-csrf-header status=${noHeader.status} body=${noHeader.body}`);
  expect(res.status()).toBeGreaterThan(0);
});
