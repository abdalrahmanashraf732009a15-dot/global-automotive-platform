/**
 * Real-browser check for the approved labels (import fix §4).
 *
 * Two things a string test cannot see: whether an isolated "SUV" keeps its letters
 * in order inside an Arabic paragraph, and where the digit lands in a mixed label
 * like "أوتوماتيك 7 سرعات".
 *
 * Run: node apps/web/scripts/bidi-spec-labels.mjs
 *
 * It imports src/lib/spec-labels.ts directly, so it needs a Node that strips types:
 * 22.18 and later do it by default (checked on 22.24.0), and an older Node needs
 * `node --experimental-strip-types apps/web/scripts/bidi-spec-labels.mjs`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { specLabel } from '../src/lib/spec-labels.ts';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const css = readFileSync(here('../src/app/globals.css'), 'utf8');

const suv = specLabel('body', 'suv', 'ar');
const gearboxRaw = '7 gears, automatic transmission DSG';
const gearbox = specLabel('transmission', gearboxRaw, 'ar');
const drive = specLabel('drive', 'Front wheel drive', 'ar');
const gearboxArabic = specLabel('transmission', 'أوتوماتيك ٧ سرعات', 'ar');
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
  <p class="vc-strip" id="gearbox-ar">${isolated(gearboxArabic)}</p>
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

/* The gearbox is free text: it must come out exactly as the record states it, and it
   must read left-to-right inside the Arabic page. */
const visible = (chars) => chars.filter((c) => c.ch !== '\u2066' && c.ch !== '\u2069');
const gearVisible = visible(gearChars);
const gearText = gearVisible.map((c) => c.ch).join('');
if (gearText !== gearboxRaw) problems.push(`the gearbox text changed: "${gearText}"`);
const seven = x(gearVisible, '7');
const g = x(gearVisible, 'g');
const lastChar = gearVisible[gearVisible.length - 1];
if (seven === null || g === null) problems.push('the gearbox text lost a part');
else if (!(seven < g && g < lastChar.x)) {
  problems.push(`the gearbox text is not left-to-right (7=${seven}, g=${g}, last=${lastChar.x})`);
}

console.log(
  JSON.stringify(
    {
      labels: {
        suv: isolated(suv),
        mpv: isolated(mpv),
        estate: isolated(estate),
        gearbox: isolated(gearbox),
        gearboxArabic: isolated(gearboxArabic),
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
console.log('OK: SUV keeps its letter order and the gearbox text is unchanged and left-to-right');
