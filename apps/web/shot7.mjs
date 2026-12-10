import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: 'new' });
const p = await b.newPage();
await p.setViewport({ width: 1440, height: 1331 });
await p.goto('http://localhost:4600/en/cars', { waitUntil: 'load', timeout: 45000 });
await p.evaluate(() => document.fonts.ready);
await new Promise((r) => setTimeout(r, 900));
const m = await p.evaluate(() => {
  const R=(s)=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return {x:+r.x.toFixed(0),y:+r.y.toFixed(0),w:+r.width.toFixed(0),h:+r.height.toFixed(0)};};
  return { crumb:R('.crumb'), h1:R('h1'), top:R('.cat-top'), rail:R('.cat-rail'), card:R('.vehcard'), grid:R('.cat-grid'), tabs:R('.cat-tabs'), doc:[document.documentElement.scrollWidth, document.documentElement.scrollHeight], cards:document.querySelectorAll('.vehcard').length, tabsList:[...document.querySelectorAll('.cat-tabs .tab')].map(t=>t.textContent.trim()) };
});
console.log(JSON.stringify(m));
await p.screenshot({ path: '/downloads/cars-v3-1440.png', fullPage: true });
await b.close();
