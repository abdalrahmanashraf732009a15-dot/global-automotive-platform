// Rear three-quarter render of one GLB, using the same harness as the hero renders.
// Usage: node rear.mjs <file.glb> <out.jpg> [azimuth]
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const [, , glb, outFile, azArg] = process.argv;
const az = Number(azArg ?? 215);
const here = '/home/sandbox/work/3d/render';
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
  await page.goto(pathToFileURL(path.join(here, 'page-nofix.html')).href, {
    waitUntil: 'load',
    timeout: 60000,
  });
  await page.waitForFunction('window.ready === true', { timeout: 30000 });
  await page.evaluate((u) => window.loadModel(u), pathToFileURL(path.resolve(glb)).href);
  const shot = await page.evaluate((a) => window.shoot(a, 16, 1.32), az);
  fs.writeFileSync(outFile, Buffer.from(shot.url.split(',')[1], 'base64'));
  console.log('OK ' + outFile);
} catch (e) {
  console.log('ERR ' + outFile + ' ' + String(e).slice(0, 80));
} finally {
  await browser.close().catch(() => {});
}
