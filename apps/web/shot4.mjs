import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: 'new',
  args: ['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'] });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 800 });
await page.goto('http://localhost:3145/en/studio', { waitUntil: 'networkidle2', timeout: 90000 });
await new Promise((r) => setTimeout(r, 8000));
const sel = await page.$$('.studio-panel select');
await sel[0].select('hyundai_tucson_new');
await new Promise((r) => setTimeout(r, 15000));
const info = await page.evaluate(() => ({
  chip: document.querySelector('.studio-chip')?.textContent?.trim(),
  noInteriorNote: !!document.querySelector('.studio-no-interior'),
  interiorDisabled: [...document.querySelectorAll('[aria-disabled="true"]')].map((e) => e.textContent?.trim()).slice(0, 4),
}));
await page.screenshot({ path: '/downloads/studio-tucson-interior.png' });
// click the Driver camera to prove the interior is reachable
const btns = await page.$$('button');
for (const b of btns) {
  const t = (await b.evaluate((e) => e.textContent || '')).trim();
  if (/driver/i.test(t)) { await b.click(); break; }
}
await new Promise((r) => setTimeout(r, 6000));
await page.screenshot({ path: '/downloads/studio-tucson-driver.png' });
console.log(JSON.stringify(info));
await browser.close();
