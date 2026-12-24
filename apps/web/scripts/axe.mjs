// Runs axe-core in headless Chrome against a running web app.
// App mode:      BASE=http://localhost:3000 node scripts/axe.mjs
// Storybook mode: STORYBOOK=1 BASE=http://localhost:6006 node scripts/axe.mjs
// Optional: CAR_ID=<id> includes car detail pages in app mode.
// Optional: STUDIO_MODEL_ID=<id> and COMPARE_A/COMPARE_B=<ids> include the camera preset
// panel and the A-B comparison page - the two Stage 04 criterion 3 surfaces.
import puppeteer from 'puppeteer-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

// The raw JSON must carry the commit it measured, so a reviewer can tie the
// payload to code without trusting a filename or a prose header.
function measuredCommit() {
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

const base = process.env.BASE ?? 'http://localhost:3000';
const storybook = process.env.STORYBOOK === '1';
const axeSrc = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const RUN_ONLY = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});

let bad = 0;
const rawResults = [];

async function check(url, label) {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'networkidle0', timeout: 120000 });
  await page.evaluate(axeSrc);
  const r = await page.evaluate(
    async (runOnly) => await globalThis.axe.run(document, { runOnly }),
    RUN_ONLY,
  );
  rawResults.push({
    url,
    label,
    violations: r.violations,
    passes: r.passes.map((x) => x.id),
    incomplete: r.incomplete,
  });
  const serious = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  console.log(
    `${label}: ${r.violations.length} violations (${serious.length} serious/critical), ${r.passes.length} rules passed`,
  );
  for (const v of r.violations)
    console.log(
      `  - ${v.impact} ${v.id}: ${v.help} (${v.nodes.length} nodes) ${v.nodes
        .map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message ?? ''))
        .join(' | ')}`,
    );
  bad += serious.length;
  await page.close();
}

// Optional: sign in before auditing, so a page that needs a session is measured in its
// real state instead of its signed-out fallback. The A-B comparison page reads builds
// through the authenticated API, so without this it can only ever show "nothing to
// compare" and the populated view never gets audited at all.
const loginEmail = process.env.AXE_LOGIN_EMAIL ?? '';
const loginPassword = process.env.AXE_LOGIN_PASSWORD ?? '';
if (loginEmail && loginPassword) {
  const page = await browser.newPage();
  await page.goto(`${base}/ar/login`, { waitUntil: 'networkidle0', timeout: 120000 });
  /* The submit button stays disabled until the form hydrates, so a click sent before that
     is swallowed and the run continues signed out while still printing "signed in". */
  await page.waitForSelector('button[type=submit]:not([disabled])', { timeout: 60000 });
  await page.type('input[type=email]', loginEmail);
  await page.type('input[type=password]', loginPassword);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 120000 }).catch(() => {}),
    page.click('button[type=submit]'),
  ]);
  const jar = await browser.cookies();
  const session = jar.find((c) => c.name === 'gap_access');
  if (!session) {
    throw new Error(`sign-in failed: no gap_access cookie after submitting ${loginEmail}`);
  }
  console.log(`signed in as ${loginEmail} (gap_access cookie set for ${session.domain})`);
  await page.close();
}

if (storybook) {
  // Run against every story in the built Storybook (or a dev server on BASE).
  const index = await (await fetch(`${base}/index.json`)).json();
  const ids = Object.values(index.entries)
    .filter((e) => e.type === 'story')
    .map((e) => e.id);
  console.log(`Storybook: ${ids.length} stories`);
  for (const id of ids) await check(`${base}/iframe.html?id=${id}&viewMode=story`, `story ${id}`);
} else {
  const ids = process.env.CAR_ID ?? '';
  const modelId = process.env.STUDIO_MODEL_ID ?? '';
  const cmpA = process.env.COMPARE_A ?? '';
  const cmpB = process.env.COMPARE_B ?? '';
  const paths = [
    '/ar',
    '/en',
    '/ar/cars',
    '/en/cars',
    '/ar/studio',
    '/en/studio',
    /* The static information pages and the 404: they are public routes, so the
       audit covers them too rather than only the pages that existed first. */
    '/ar/about',
    '/en/about',
    '/ar/services',
    '/en/services',
    '/ar/contact',
    '/en/contact',
    '/ar/privacy',
    '/en/privacy',
    '/ar/terms',
    '/en/terms',
    '/ar/markets',
    '/en/markets',
    '/ar/workshops',
    '/en/workshops',
    '/ar/dealers',
    '/en/dealers',
    '/ar/garage',
    '/en/garage',
    '/ar/account',
    '/en/account',
    '/ar/does-not-exist',
    '/en/does-not-exist',
    ...(ids ? [`/ar/cars/${ids}`, `/en/cars/${ids}`] : []),
    ...(modelId ? [`/ar/studio?model=${modelId}`, `/en/studio?model=${modelId}`] : []),
    ...(cmpA && cmpB
      ? [`/ar/studio/compare?a=${cmpA}&b=${cmpB}`, `/en/studio/compare?a=${cmpA}&b=${cmpB}`]
      : []),
  ];
  for (const p of paths) await check(base + p, p);
}

if (process.env.AXE_JSON_OUT) {
  mkdirSync(dirname(process.env.AXE_JSON_OUT), { recursive: true });
  writeFileSync(
    process.env.AXE_JSON_OUT,
    JSON.stringify(
      {
        commit: measuredCommit(),
        measuredAt: new Date().toISOString(),
        runOnly: RUN_ONLY,
        results: rawResults,
      },
      null,
      2,
    ),
  );
}
await browser.close();
process.exit(bad ? 1 : 0);
