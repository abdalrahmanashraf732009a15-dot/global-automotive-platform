import { chromium } from '/tmp/w36/node_modules/.pnpm/playwright@1.65.2/node_modules/playwright/index.mjs';
const A = 'a0000000-0000-0000-0000-000000000001';
const B = 'a0000000-0000-0000-0000-000000000002';
const pages = [
  ['compare-fixture-ar-mobile-390', `/ar/studio/compare?a=${A}&b=${B}`],
  ['compare-fixture-en-mobile-390', `/en/studio/compare?a=${A}&b=${B}`],
];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
for (const [name, path] of pages) {
  await page.goto(`http://localhost:3000${path}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('[data-compare]', { timeout: 20000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `/tmp/shots/${name}.png`, fullPage: true });
  const c = await page.locator('[data-compare]').first().getAttribute('data-compare');
  const rows = await page.locator('.compare-table tbody tr').count();
  console.log(name, 'compare=' + c, 'rows=' + rows);
}
await browser.close();
