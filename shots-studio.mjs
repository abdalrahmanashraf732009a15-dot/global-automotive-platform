import { chromium } from '/tmp/w36/node_modules/.pnpm/playwright@1.65.2/node_modules/playwright/index.mjs';
const M = 'd0000000-0000-0000-0000-000000000001';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
for (const [name, path] of [['studio-fixture-ar-mobile-390', `/ar/studio?model=${M}`], ['studio-fixture-en-mobile-390', `/en/studio?model=${M}`]]) {
  await page.goto(`http://localhost:3000${path}`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `/tmp/shots/${name}.png`, fullPage: true });
  const labels = await page.locator('.preset-btn').allInnerTexts();
  console.log(name, JSON.stringify(labels));
}
await browser.close();
