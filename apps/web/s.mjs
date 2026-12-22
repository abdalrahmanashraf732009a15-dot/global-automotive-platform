import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new',
  args: ['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'] });
const p = await b.newPage();
await p.setViewport({ width: 1200, height: 800 });
const t0 = Date.now();
await p.goto('http://localhost:3163/en/studio', { waitUntil: 'domcontentloaded', timeout: 50000 });
await new Promise((r) => setTimeout(r, 2500));
const loadingShot = await p.evaluate(() => !!document.querySelector('.studio-loading'));
await p.screenshot({ path: '/downloads/studio-loading-state.png' });
await new Promise((r) => setTimeout(r, 26000));
const done = await p.evaluate(() => ({
  loading: !!document.querySelector('.studio-loading'),
  chip: document.querySelector('.studio-chip')?.textContent?.trim(),
  badges: document.querySelectorAll('.studio-poster-badge, [data-placeholder]').length,
}));
await p.screenshot({ path: '/downloads/studio-loaded.png' });
console.log(JSON.stringify({ loadingShot, done, ms: Date.now() - t0 }));
await b.close();
