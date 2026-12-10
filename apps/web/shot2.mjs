import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 1333 });
await p.goto('http://localhost:3000/en', { waitUntil: 'load', timeout: 60000 });
await p.evaluate(() => document.fonts.ready);
await new Promise((r) => setTimeout(r, 1200));
const cards = await p.$$eval('.vehcard', (els) => els.map((e) => ({
  name: e.querySelector('h3')?.textContent.trim(),
  price: e.querySelector('.vehcard-price, .vehcard-cta')?.textContent.trim(),
  chips: [...e.querySelectorAll('.vehcard-chips li')].map((c) => c.textContent.trim()),
  img: !!e.querySelector('img.vphoto-img'),
  missing: !!e.querySelector('.vphoto-missing'),
})));
console.log(JSON.stringify(cards, null, 1));
await p.screenshot({ path: '/tmp/s1/p1440.png', fullPage: true });
await b.close();
