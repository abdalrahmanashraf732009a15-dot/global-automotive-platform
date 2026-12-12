// Fails when a page lays content out past the viewport edge.
//
// The bug this guards against: `main` has no gutter of its own (the home page is
// full-bleed), so a route that forgets the page container draws from x=0 to the
// full viewport width. Nothing scrolls sideways in RTL, so scrollWidth ===
// clientWidth still passes; the content is simply clipped at the right edge.
// Measuring element boxes against the viewport is what catches it.
//
// App mode: BASE=http://localhost:3000 node scripts/layout-bounds.mjs
// Optional: ROUTES="/ar,/ar/cars" to override the route list.
import puppeteer from 'puppeteer-core';
import { execSync } from 'node:child_process';

const base = process.env.BASE ?? 'http://localhost:3000';
const routes = (
  process.env.ROUTES ??
  [
    '/ar',
    '/ar/cars',
    '/ar/cars/honda-civic-type-r-2023',
    '/ar/studio',
    '/ar/studio/compare',
    '/ar/studio/measure',
    '/ar/login',
    '/ar/about',
    '/ar/services',
    '/ar/contact',
    '/ar/privacy',
    '/ar/terms',
    '/ar/does-not-exist',
    '/en/about',
    '/en/services',
    '/en/contact',
    '/en/privacy',
    '/en/terms',
    '/en/does-not-exist',
  ].join(',')
)
  .split(',')
  .map((r) => r.trim())
  .filter(Boolean);
const viewports = [
  [1440, 900],
  [390, 844],
];

function headSha() {
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const problems = [];
const report = [];

for (const [width, height] of viewports) {
  for (const route of routes) {
    const page = await browser.newPage();
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    const response = await page.goto(base + route, { waitUntil: 'networkidle2', timeout: 120000 });
    const found = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      // The smallest inset any shell in the site uses: the login page draws its own
      // 1rem shell instead of the page container. The page gutter (22px on a phone,
      // 48-60px on a desktop) is wider, so 16px is the floor a heading must clear.
      // A route that forgot the container lays its heading out at 0.
      const minInset = 16;
      const clippedBy = (el) => {
        for (let p = el.parentElement; p; p = p.parentElement) {
          const o = getComputedStyle(p).overflowX;
          if (o === 'hidden' || o === 'clip' || o === 'auto' || o === 'scroll') return true;
        }
        return false;
      };
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        // The skip link is parked off-canvas on purpose and only shows on focus.
        if (el.closest('.skip')) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.right <= vw + 0.5 && r.left >= -0.5) continue;
        // A deliberate crop (a full-bleed hero, a scroll container) is not a leak.
        if (clippedBy(el)) continue;
        out.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className || '').slice(0, 60),
          text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50),
          left: Math.round(r.left),
          right: Math.round(r.right),
        });
      }
      const h1 = document.querySelector('h1');
      const h1Box = h1
        ? {
            left: Math.round(h1.getBoundingClientRect().left),
            right: Math.round(h1.getBoundingClientRect().right),
            text: (h1.textContent || '').trim().slice(0, 40),
          }
        : null;
      return {
        vw,
        minInset,
        scrollWidth: document.documentElement.scrollWidth,
        out,
        h1Box,
        hasHeader: Boolean(document.querySelector('header.top')),
        hasMain: Boolean(document.querySelector('main')),
      };
    });
    report.push({
      route,
      viewport: `${width}x${height}`,
      status: response?.status() ?? null,
      scrollWidth: found.scrollWidth,
      clientWidth: found.vw,
      outOfBounds: found.out.length,
      h1: found.h1Box,
      siteLayout: found.hasHeader && found.hasMain,
    });
    // Every route, the 404 included, is drawn inside the site's own layout.
    // Next's built-in 404 is a white English page with no header at all.
    if (!found.hasHeader || !found.hasMain) {
      problems.push({
        route,
        viewport: `${width}x${height}`,
        elements: [{ tag: 'layout', note: 'rendered outside the site layout (no header/main)' }],
      });
    }
    // The page container's job: keep the heading inside the gutter on both edges.
    if (found.h1Box) {
      const outside =
        found.h1Box.right > found.vw - found.minInset + 1 || found.h1Box.left < found.minInset - 1;
      if (outside) {
        problems.push({
          route,
          viewport: `${width}x${height}`,
          elements: [
            {
              tag: 'h1',
              note: `heading box ${found.h1Box.left}..${found.h1Box.right} sits on the edge of a ${found.vw}px viewport (no page container: less than the ${found.minInset}px minimum inset)`,
            },
          ],
        });
      }
    }
    if (found.out.length > 0) {
      problems.push({ route, viewport: `${width}x${height}`, elements: found.out.slice(0, 10) });
    }
    if (found.scrollWidth > found.vw) {
      problems.push({
        route,
        viewport: `${width}x${height}`,
        elements: [{ tag: 'document', note: `scrollWidth ${found.scrollWidth} > ${found.vw}` }],
      });
    }
    await page.close();
  }
}

await browser.close();

console.log(JSON.stringify({ base, commit: headSha(), checked: report, problems }, null, 2));
if (problems.length > 0) {
  console.error(
    `layout-bounds: ${problems.length} page/viewport combination(s) put content past the viewport edge`,
  );
  process.exit(1);
}
console.log('layout-bounds: ok');
