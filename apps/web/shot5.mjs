import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new',
  args: ['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 800 });
await page.goto('http://localhost:3147/en/studio', { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 16000));
const info = await page.evaluate(() => ({
  chip: document.querySelector('.studio-chip')?.textContent?.trim(),
  badge: document.querySelector('.studio-poster-badge')?.textContent?.trim() ?? null,
  note: document.querySelector('.studio-placeholder-note')?.textContent?.trim().slice(0, 160) ?? null,
  modelOptions: [...document.querySelectorAll('.studio-panel select')][0]?.options.length ?? null,
}));
await page.screenshot({ path: '/downloads/studio-catalogue-default.png' });
console.log(JSON.stringify(info));
await browser.close();
