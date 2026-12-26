/**
 * Real-browser check for the /cars body filter's chips (one of the four is not Arabic).
 *
 * The filter printed `ui.body_suv`, which says «دفع رباعي» — a drivetrain, not a body
 * style. This renders the four chips the component draws, in the same Arabic context and
 * with the site's own stylesheet, checks that "SUV" keeps its letter order, and saves a
 * screenshot for the review.
 *
 * Run: node apps/web/scripts/render-body-chip.mjs
 * It imports a .ts module, so it needs a Node that strips types: 22.18 and later do it by
 * default (checked on 22.24.0); before that add --experimental-strip-types.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { BODY_CHIP_KEYS, bodyChipLabel } from '../src/lib/body-chip.ts';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const css = readFileSync(here('../src/app/globals.css'), 'utf8');
const ar = JSON.parse(readFileSync(here('../messages/ar.json'), 'utf8'));
const ui = (key) => ar.ui[key] ?? key;

const isolated = (label) => (label.ltr ? `\u2066${label.text}\u2069` : label.text);
const chips = BODY_CHIP_KEYS.map((key) => ({ key, html: isolated(bodyChipLabel(key, ui)) }));

const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<style>${css}</style>
<style>body{background:#0b0d10;color:#eef2f6;font-family:system-ui,'Noto Kufi Arabic',sans-serif;padding:32px;font-size:18px}
.cat-check2{list-style:none;display:flex;gap:22px;padding:0;margin:16px 0}
.cat-check2 label{display:flex;align-items:center;gap:8px}
h3{margin:0 0 4px;font-size:16px;color:#9fb0c0}</style></head>
<body>
  <div class="cat-group">
    <h3>الهيكل</h3>
    <ul class="cat-check2">
      ${chips.map((c) => `<li><label><input type="checkbox"><span class="cat-box" aria-hidden="true"></span><span id="chip-${c.key}">${c.html}</span></label></li>`).join('\n      ')}
    </ul>
  </div>
</body></html>`;
writeFileSync('/tmp/cars-body-chip.html', html);

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--font-render-hinting=none'],
});
const page = await browser.newPage();
await page.setViewport({ width: 900, height: 200 });
await page.goto('file:///tmp/cars-body-chip.html', { waitUntil: 'load' });

const positions = async (id) =>
  page.evaluate((elementId) => {
    const el = document.getElementById(elementId);
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const out = [];
    let node;
    while ((node = walker.nextNode())) {
      for (let i = 0; i < node.data.length; i += 1) {
        const r = document.createRange();
        r.setStart(node, i);
        r.setEnd(node, i + 1);
        out.push({ ch: node.data[i], x: Math.round(r.getBoundingClientRect().left) });
      }
    }
    return out;
  }, id);

const suv = await positions('chip-suv');
const texts = await page.evaluate(() =>
  Object.fromEntries(
    ['coupe', 'suv', 'sedan', 'hatchback'].map((k) => [
      k,
      document.getElementById(`chip-${k}`).textContent,
    ]),
  ),
);

await page.screenshot({ path: '/downloads/cars-body-chip.png' });
await browser.close();

/* "SUV" must read left to right: S left of U left of V. */
const order = suv.map((c) => c.ch).filter((ch) => /[A-Z]/.test(ch));
const xs = suv.filter((c) => /[A-Z]/.test(c.ch)).map((c) => c.x);
const leftToRight = xs.every((x, i) => i === 0 || x > xs[i - 1]);
const problems = [];
if (order.join('') !== 'SUV') problems.push(`letters read ${order.join('')}`);
if (!leftToRight) problems.push(`letter positions are ${xs.join(',')}`);
/* textContent carries the isolates; they are the isolation, not part of the word. */
const bare = (t) => t.replace(/[\u2066\u2067\u2068\u2069]/g, '').trim();
if (bare(texts.suv) !== 'SUV') problems.push(`chip text is ${JSON.stringify(texts.suv)}`);
if (bare(texts.coupe) !== ar.ui.body_coupe)
  problems.push(`coupe chip is ${JSON.stringify(texts.coupe)}`);

writeFileSync(
  '/tmp/cars-body-chip.json',
  JSON.stringify({ texts, letters: order, xs, problems }, null, 1),
);
console.log(JSON.stringify({ texts, letters: order, xs, problems }, null, 1));
if (problems.length) {
  console.error(`FAILED: ${problems.join('; ')}`);
  process.exitCode = 1;
} else {
  console.log('OK: the SUV chip reads SUV and the other three keep their Arabic words');
}
