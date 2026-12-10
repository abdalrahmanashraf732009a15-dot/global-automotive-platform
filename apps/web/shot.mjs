import puppeteer from 'puppeteer-core';
const [url, out, w, h] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: Number(w), height: Number(h), deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: 'load', timeout: 45000 });
await page.evaluate(async () => {
  await new Promise((r) => {
    let y = 0;
    const t = setInterval(() => {
      window.scrollTo(0, y);
      y += 500;
      if (y > document.documentElement.scrollHeight) {
        clearInterval(t);
        r();
      }
    }, 50);
  });
});
await page.evaluate(() => window.scrollTo(0, 0));
await new Promise((r) => setTimeout(r, 700));
const info = await page.evaluate(() => ({
  overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  nav: (() => {
    const n = document.querySelector('.studio-bar-nav');
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return { x: Math.round(r.x), r: Math.round(r.right) };
  })(),
  power: (() => {
    const p = document.querySelector('.studio-metric-line');
    if (!p) return null;
    const r = p.getBoundingClientRect();
    return { y: Math.round(r.y) };
  })(),
}));
await page.screenshot({ path: out, type: 'jpeg', quality: 85 });
console.log(JSON.stringify(info));
await browser.close();
