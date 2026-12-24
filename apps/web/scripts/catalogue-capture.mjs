/**
 * The catalogue page's evidence, captured inside the isolated workflow run.
 *
 * It measures what the page actually does — requests per render, render time per
 * locale, the size of the facets answer — and it checks the rendered ids against
 * the ids the API returned for the same filters. Every number it writes belongs to
 * the commit that was checked out; the manifest records that SHA.
 *
 * Run: node apps/web/scripts/catalogue-capture.mjs (from apps/web, with the local
 * API and web running).
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const BASE = process.env.WEB_BASE ?? 'http://localhost:3000';
const API = process.env.API_URL ?? 'http://localhost:4000';
const VIEWPORT = { width: 1440, height: 900 };
const OUT = `/tmp/visual/${process.env.GITHUB_RUN_ID ?? 'local'}-${process.env.GITHUB_RUN_ATTEMPT ?? '0'}`;
const SAMPLES = 5;
const PAGE_SIZE = 6;

mkdirSync(OUT, { recursive: true });
const sha = execSync('git rev-parse HEAD').toString().trim();
const reasons = [];
const note = (text) => {
  reasons.push(text);
  console.error(`BLOCKED: ${text}`);
};

/** The API answers under a version prefix; find it instead of assuming one.
 *
 *  Only prefixed candidates are tried. The root is not one of them: an answer at
 *  `/vehicles` proves the legacy rewrite, not the versioned surface, and every
 *  route this script reads has to be the one the web app itself calls. */
async function apiBase() {
  for (const candidate of [`${API}/api/v1`, `${API}/v1`]) {
    const res = await fetch(`${candidate}/vehicles?take=1`);
    if (res.ok) return candidate;
  }
  throw new Error('the API did not answer under /api/v1 or /v1');
}

const base = await apiBase();

async function apiIds(query) {
  const res = await fetch(`${base}/vehicles?${query}`);
  if (!res.ok) throw new Error(`API ${query} answered ${res.status}`);
  const body = await res.json();
  return { ids: body.items.map((item) => item.id), total: body.total };
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: VIEWPORT, serviceWorkers: 'block' });
const page = await context.newPage();

/** Requests the page made to the API, counted per navigation. */
let apiRequests = 0;
await context.route('**', (route) => {
  const url = route.request().url();
  if (url.startsWith(API)) apiRequests += 1;
  return route.continue();
});

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
};

async function render(locale) {
  const durations = [];
  const counts = [];
  for (let index = 0; index < SAMPLES; index += 1) {
    apiRequests = 0;
    const started = Date.now();
    const response = await page.goto(`${BASE}/${locale}/cars`, { waitUntil: 'networkidle' });
    durations.push(Date.now() - started);
    counts.push(apiRequests);
    if (!response || response.status() !== 200)
      note(`${locale} cars answered ${response?.status()}`);
  }
  return {
    samples: SAMPLES,
    p50_ms: percentile(durations, 50),
    p95_ms: percentile(durations, 95),
    api_requests_per_render: counts,
  };
}

async function ids(query, locale = 'en') {
  await page.goto(`${BASE}/${locale}/cars?${query}`, { waitUntil: 'networkidle' });
  return page
    .locator('ul.vehgrid > li.vehcard h2 a')
    .evaluateAll((links) =>
      links.map((link) => (link.getAttribute('href') ?? '').split('/').pop()),
    );
}

async function shoot(name, pathname) {
  await page.goto(`${BASE}${pathname}`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  return { name: `${name}.png`, path: pathname };
}

const facets = await fetch(`${base}/catalogue/facets`);
const facetsBytes = (await facets.text()).length;
if (!facets.ok) note(`the facets answer was ${facets.status}`);

const measurements = { en: await render('en'), ar: await render('ar') };

/* The rendered ids against the ids the API returned for the same filters. */
const cases = [
  { name: 'page 2', query: `take=${PAGE_SIZE}&skip=${PAGE_SIZE}&stableOrder=true` },
  { name: 'partial body', query: `bodyLike=suv&take=${PAGE_SIZE}&skip=0&stableOrder=true` },
  { name: 'bmw', query: `make=bmw&take=${PAGE_SIZE}&skip=0&stableOrder=true` },
];
const exact = [];
for (const item of cases) {
  const fromApi = await apiIds(item.query);
  const onPage = await ids(item.query);
  const same =
    fromApi.ids.length === onPage.length && fromApi.ids.every((id, i) => id === onPage[i]);
  exact.push({
    case: item.name,
    api: fromApi.ids,
    page: onPage,
    identical: same,
    total: fromApi.total,
  });
  if (!same) note(`the rendered ids for "${item.name}" are not the ids the API returned`);
}

const images = [
  await shoot('en-page2', '/en/cars?page=2'),
  await shoot('ar-page2', '/ar/cars?page=2'),
  await shoot('en-noresults', '/en/cars?q=zzzz-no-such-car'),
  await shoot('ar-noresults', '/ar/cars?q=zzzz-no-such-car'),
  await shoot('en-reset', '/en/cars?bodyLike=suv'),
];

const manifest = {
  commit_sha: sha,
  /* The event's own GITHUB_SHA on a pull request is the synthetic merge commit, so
     it is recorded separately from the commit that was actually checked out and
     measured. The receipt must not be able to confuse the two. */
  github_sha: process.env.GITHUB_SHA ?? 'unknown',
  event: process.env.GITHUB_EVENT_NAME ?? 'local',
  pr_head_sha: process.env.PR_HEAD_SHA ?? '',
  pr_base_sha: process.env.PR_BASE_SHA ?? '',
  fixture: '.github/visual/catalogue-fixture.sql',
  urls: images.map((image) => `${BASE}${image.path}`),
  sample: { navigations_per_locale: SAMPLES, viewport: VIEWPORT, page_size: PAGE_SIZE },
  measurements,
  facets_bytes: facetsBytes,
  exact_id_tests: exact,
  images: images.map((image) => image.name),
  captured_at: new Date().toISOString(),
};
writeFileSync(`${OUT}/catalogue-manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);

await browser.close();
if (reasons.length) {
  writeFileSync(`${OUT}/catalogue-blocked.txt`, `${reasons.map((r) => `- ${r}`).join('\n')}\n`);
  process.exit(1);
}
console.log('catalogue evidence written for', sha);
