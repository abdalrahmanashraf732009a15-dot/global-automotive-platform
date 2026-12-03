// Runs axe-core in headless Chrome against a running web app. Usage: BASE=http://localhost:3000 node scripts/axe.mjs
import puppeteer from 'puppeteer-core';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const base = process.env.BASE ?? 'http://localhost:3000';
const axeSrc = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const ids = process.env.CAR_ID ?? '';
const paths = [
  '/ar',
  '/en',
  '/ar/cars',
  '/en/cars',
  ...(ids ? [`/ar/cars/${ids}`, `/en/cars/${ids}`] : []),
];
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox'],
});
let bad = 0;
for (const p of paths) {
  const page = await browser.newPage();
  await page.goto(base + p, { waitUntil: 'networkidle0' });
  await page.evaluate(axeSrc);
  const r = await page.evaluate(
    async () =>
      await globalThis.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }),
  );
  const serious = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  console.log(
    `${p}: ${r.violations.length} violations (${serious.length} serious/critical), ${r.passes.length} rules passed`,
  );
  for (const v of r.violations)
    console.log(
      `  - ${v.impact} ${v.id}: ${v.help} (${v.nodes.length} nodes) ${v.nodes.map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '')).join(' | ')}`,
    );
  bad += serious.length;
  await page.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
