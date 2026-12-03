// Renders the studio viewer headlessly and captures a still of each model as
// the WebGL-unavailable fallback poster (Stage 03, J6). The poster is a still
// of the repo's own CC-BY models - no third-party asset.
import { chromium } from '@playwright/test';

const base = process.env.WEB_BASE ?? 'http://127.0.0.1:3100';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await page.goto(`${base}/en/studio?lod=0`);
await page.waitForFunction(() => window.__studio?.ready === 1, null, { timeout: 60_000 });
await page.waitForTimeout(2500); // env + shadows settle
const viewer = page.locator('div[role="img"][aria-label="3D viewer"]');
await viewer.screenshot({ path: '/tmp/poster-coupe.png' });
await page.locator('select').first().selectOption('suv');
const prevLoads = await page.evaluate(() => Number(window.__studio?.loads ?? 0));
await page.waitForFunction((n) => Number(window.__studio?.loads ?? 0) > n, prevLoads, {
  timeout: 30_000,
});
await page.waitForTimeout(2500);
await viewer.screenshot({ path: '/tmp/poster-suv.png' });
await browser.close();
console.log('posters captured');
