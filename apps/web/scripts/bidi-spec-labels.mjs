/**
 * Real-browser check for the approved labels (import fix §4).
 *
 * Two things a string test cannot see: whether an isolated "SUV" keeps its letters
 * in order inside an Arabic paragraph, and where the digit lands in a mixed label
 * like "أوتوماتيك 7 سرعات".
 *
 * Run: node apps/web/scripts/bidi-spec-labels.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { specLabel } from '../src/lib/spec-labels.ts';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const css = readFileSync(here('../src/app/globals.css'), 'utf8');

const suv = specLabel('body', 'suv', 'ar');
const gearbox = specLabel('transmission', '7 gears, automatic transmission DSG', 'ar');
const drive = specLabel('drive', 'Front wheel drive', 'ar');
const mpv = specLabel('body', 'mpv', 'ar');
const estate = specLabel('body', 'estate', 'ar');

const isolated = (label) => (label.ltr ? `\u2066${label.text}\u2069` : label.text);

const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<style>${css}</style>
<style>body{background:#0b0d10;color:#eef2f6;font-family:system-ui,'Noto Kufi Arabic',sans-serif;padding:40px;font-size:20px}
.vc-strip{display:block;margin:8px 0}</style></head>
<body>
  <p class="vc-strip" id="suv"><span>${isolated(suv)}</span></p>
  <p class="vc-strip" id="gearbox">${isolated(gearbox)}</p>
  <p class="vc-strip" id="mpv">${isolated(mpv)}</p>
  <p class="vc-strip" id="estate">${isolated(estate)}</p>
  <p class="vc-strip" id="drive">${isolated(drive)}</p>
</body></html>`;
writeFileSync('/tmp/bidi-spec-labels.html', html);

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--font-render-hinting=none'],
});
const page = await browser.newPage();
await page.setViewport({ width: 800, height: 260 });
await page.goto('file:///tmp/bidi-spec-labels.html', { waitUntil: 'load' });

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

const suvChars = await positions('suv');
const gearChars = await positions('gearbox');
await page.screenshot({ path: '/downloads/bidi-spec-labels.png' });
await browser.close();

const x = (chars, ch, from = 0) => {
  const hit = chars.slice(from).find((c) => c.ch === ch);
  return hit ? hit.x : null;
};

const problems = [];
const s = x(suvChars, 'S');
const u = x(suvChars, 'U');
const v = x(suvChars, 'V');
if (!(s !== null && u !== null && v !== null && s < u && u < v)) {
  problems.push(`SUV letters are not in order (S=${s}, U=${u}, V=${v})`);
}

const seven = x(gearChars, '7');
const firstArabic = gearChars.find((c) => /[\u0621-\u064A]/.test(c.ch));
const lastArabic = [...gearChars].reverse().find((c) => /[\u0621-\u064A]/.test(c.ch));
if (seven === null || !firstArabic || !lastArabic) problems.push('the gearbox label lost a part');
else if (!(seven < firstArabic.x && seven > lastArabic.x)) {
  problems.push(`the digit sits outside the Arabic run (7=${seven}, first=${firstArabic.x}, last=${lastArabic.x})`);
}

console.log(
  JSON.stringify(
    {
      labels: {
        suv: isolated(suv),
        mpv: isolated(mpv),
        estate: isolated(estate),
        gearbox: isolated(gearbox),
        drive: isolated(drive),
      },
      suvLetters: { S: s, U: u, V: v },
      gearboxDigit: seven,
      problems,
    },
    null,
    1,
  ),
);
if (problems.length) {
  console.error('FAILED: ' + problems.join('; '));
  process.exit(1);
}
console.log('OK: SUV keeps its letter order and the gearbox digit sits inside the Arabic run');
