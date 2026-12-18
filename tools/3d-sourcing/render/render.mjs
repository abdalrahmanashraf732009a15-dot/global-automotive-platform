// Usage: node render/render.mjs <file.glb> <outPrefix> [--no-inside]
// Writes <prefix>_hero.jpg, <prefix>_inside.jpg and prints JSON stats.
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const [, , glb, prefix, ...flags] = process.argv;
if (!glb || !prefix) {
  console.error('usage: render.mjs <glb> <prefix>');
  process.exit(2);
}
const noInside = flags.includes('--no-inside');
const here = path.dirname(new URL(import.meta.url).pathname);
const out = {};

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--allow-file-access-from-files',
    '--enable-unsafe-swiftshader',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--disable-gpu-sandbox',
    '--js-flags=--max-old-space-size=700',
    '--window-size=1600,1000',
  ],
  protocolTimeout: 120000,
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  page.on('pageerror', (e) => {
    out.pageError = String(e).slice(0, 300);
  });
  await page.goto(pathToFileURL(path.join(here, 'page.html')).href, {
    waitUntil: 'load',
    timeout: 60000,
  });
  await page.waitForFunction('window.ready === true', { timeout: 30000 });
  out.model = await page.evaluate(
    (u) => window.loadModel(u),
    pathToFileURL(path.resolve(glb)).href,
  );

  const hero = await page.evaluate(() => window.shoot(35, 16, 1.32));
  out.hero = hero.stats;
  fs.writeFileSync(`${prefix}_hero.jpg`, Buffer.from(hero.url.split(',')[1], 'base64'));

  if (!noInside) {
    await page.setViewport({ width: 1000, height: 625 });
    await page.evaluate(() => {
      const c = document.querySelector('canvas');
    });
    let ins = await page.evaluate(() => window.shootInside(0.86));
    if (!ins.stats || ins.stats.std < 0.06) {
      const alt = await page.evaluate(() => window.shootInside2(0.86));
      if (alt.stats && alt.stats.std > (ins.stats ? ins.stats.std : 0)) ins = alt;
    }
    out.inside = ins.stats;
    fs.writeFileSync(`${prefix}_inside.jpg`, Buffer.from(ins.url.split(',')[1], 'base64'));
  }
  console.log(JSON.stringify(out));
} catch (e) {
  console.log(JSON.stringify({ ...out, error: String(e).slice(0, 400) }));
  process.exitCode = 1;
} finally {
  await browser.close().catch(() => {});
}
