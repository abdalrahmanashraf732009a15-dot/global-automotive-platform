// WP46 evidence capture: opens the build studio, drives each live feature, and writes
// one screenshot per feature to /downloads. Not a test; it is how the report's pictures
// are produced, so the same script can be re-run to check a change by eye.
import { chromium } from '@playwright/test';

const BASE = process.env.BASE ?? 'http://127.0.0.1:3000';
const OUT = process.env.OUT ?? '/downloads';

const browser = await chromium.launch({
  args: [
    '--no-sandbox',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
  ],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

await page.goto(`${BASE}/en/studio/build`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('[data-studio-build-stage] canvas', { timeout: 60000 });
await page.waitForFunction(
  () => document.querySelectorAll('[data-feature]').length === 20,
  undefined,
  { timeout: 30000 },
);
await page.waitForTimeout(2500);

const shot = async (name) => {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
  return name;
};

const results = {};

// 1. the page as it opens: the 20 features, the stage, the panels
results.overview = await shot('wp46-01-overview');

const counts = await page.evaluate(() => ({
  features: document.querySelectorAll('[data-feature]').length,
  live: document.querySelectorAll('[data-feature] [data-state="live"]').length,
  blocked: document.querySelectorAll('[data-blocked]').length,
  liveBadges: Array.from(document.querySelectorAll('[data-feature-badge], [data-state]')).length,
  options: document.querySelectorAll('[data-option]').length,
  canvas: Boolean(document.querySelector('[data-studio-build-stage] canvas')),
}));

// 2. body colour
await page.click('[data-option="blue"]');
await page.waitForTimeout(1200);
results.bodyColour = await shot('wp46-02-body-colour');

// 3. wheels
await page.click('[data-option="aero"]');
await page.waitForTimeout(2500);
results.wheels = await shot('wp46-03-wheels');

// 4. interior colour
await page.click('[data-option="sand"]');
await page.waitForTimeout(1200);
results.interiorColour = await shot('wp46-04-interior-colour');

// 5. inside view
await page.click('[data-view="inside"]');
await page.waitForTimeout(1800);
results.inside = await shot('wp46-05-inside-view');

// 6. lighting + exposure
await page.click('[data-option="outdoor"]');
await page.waitForTimeout(2500);
await page.locator('input[type="range"]').fill('1.4');
await page.waitForTimeout(900);
results.lighting = await shot('wp46-06-lighting-exposure');

// 7. camera angle
await page.click('[data-option="exterior_rear"]');
await page.waitForTimeout(1500);
results.angles = await shot('wp46-07-camera-angle');

// 8. realistic render
await page.click('[data-render="1"]');
await page.waitForSelector('[data-render-result] img', { timeout: 30000 });
await page.waitForTimeout(800);
results.render = await shot('wp46-08-render');

// 9. compare with the original
await page.click('[data-compare-toggle="1"]');
await page.waitForTimeout(2000);
results.compare = await shot('wp46-09-compare');

// 10. share + save
await page.click('[data-compare-toggle="1"]');
await page.waitForTimeout(800);
await page.click('[data-save="1"]');
await page.click('[data-share="1"]');
await page.waitForTimeout(600);
results.share = await shot('wp46-10-save-share');

// 11. the whole panel, scrolled to the feature list
await page.evaluate(() => {
  const el = document.querySelector('[data-feature-summary]');
  if (el) el.scrollIntoView({ block: 'center' });
});
await page.waitForTimeout(600);
results.features = await shot('wp46-11-feature-list');

// 12. the same page in Arabic, right to left
const ar = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await ar.goto(`${BASE}/ar/studio/build`, { waitUntil: 'domcontentloaded' });
await ar.waitForSelector('[data-studio-build-stage] canvas', { timeout: 60000 });
await ar.waitForTimeout(2500);
await ar.screenshot({ path: `${OUT}/wp46-12-arabic.png`, fullPage: false });
results.arabic = 'wp46-12-arabic';
const dir = await ar.evaluate(() => getComputedStyle(document.documentElement).direction);

const compareRows = await page.evaluate(() =>
  Array.from(document.querySelectorAll('[data-change]')).map((n) => n.getAttribute('data-change')),
);
const renderError = await page.evaluate(
  () => document.querySelector('[data-render-error]')?.textContent ?? null,
);
const renderImg = await page.evaluate(() => {
  const img = document.querySelector('[data-render-result] img');
  return img ? { w: img.naturalWidth, h: img.naturalHeight, len: img.src.length } : null;
});
const savedCount = await page.evaluate(
  () => document.querySelector('[data-save-count]')?.getAttribute('data-save-count') ?? null,
);

console.log(
  JSON.stringify(
    { counts, results, dir, compareRows, renderError, renderImg, savedCount },
    null,
    2,
  ),
);
console.log('console tail:', logs.slice(-12).join('\n'));

await browser.close();
