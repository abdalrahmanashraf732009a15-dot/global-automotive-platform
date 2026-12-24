/**
 * The catalogue page's evidence, captured inside the isolated workflow run.
 *
 * It measures what the page actually does — requests per render, render time per
 * locale, the size of the facets answer — and it checks the ids the page rendered
 * against the ids the API returned for the same state. Every number it writes
 * belongs to the commit that was checked out; the manifest records that SHA.
 *
 * The comparison is built from the page's own state, not from a query string
 * meant for the API. The page reads `page` from its URL and derives take and skip
 * from it (`apiQueryFor` in src/lib/catalogue-filters.ts), so handing the page a
 * `take`/`skip` string would compare it with a list it never asked for. Every
 * case below therefore carries two things: the page URL a visitor would open, and
 * the reference API query that same state produces. Both are printed and
 * recorded, with the first five ids on each side.
 *
 * Run: node apps/web/scripts/catalogue-capture.mjs (from apps/web, with the local
 * API and web running).
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const BASE = process.env.WEB_BASE ?? 'http://localhost:3000';
const API = process.env.API_URL ?? 'http://localhost:4000';
const VIEWPORT = { width: 1440, height: 900 };
const OUT = `/tmp/visual/${process.env.GITHUB_RUN_ID ?? 'local'}-${process.env.GITHUB_RUN_ATTEMPT ?? '0'}`;
const SAMPLES = 5;
const PAGE_SIZE = 6;
/* The order the page asks for when its URL names none: `make` is the catalogue's
 * own default, and the page sends it explicitly on every request, so the
 * reference request sends it too. */
const DEFAULT_SORT = 'make';
/* A page far past the end: the page renders its last page and leaves the address
 * bar as the visitor wrote it. */
const RECOVERY_PAGE = 99;
/* A reference request may name the two local servers and nothing else, and it may
 * not carry the value of a secret that happens to be in this process's
 * environment. The step exports DATABASE_URL for the servers, so this process
 * inherits it and the check is real rather than decorative. */
const SECRET_ENV = ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'POSTGRES_PASSWORD'];
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];

mkdirSync(OUT, { recursive: true });
const sha = execSync('git rev-parse HEAD').toString().trim();
const reasons = [];
const note = (text) => {
  reasons.push(text);
  console.error(`BLOCKED: ${text}`);
};

/* Findings of the dry privacy check, counted so the manifest states what was
 * actually found rather than what was hoped for. */
let privacyFindings = 0;

/** A dry privacy check, run before a line is printed or written. */
function privacyScan(text, where) {
  const flag = (text) => {
    privacyFindings += 1;
    note(text);
  };
  for (const match of text.matchAll(/[a-z][a-z0-9+.-]*:\/\/[^\s"'\\]+/gi)) {
    const url = match[0];
    if (!url.startsWith(BASE) && !url.startsWith(API)) {
      flag(`${where} carries a URL outside the two local servers: ${url}`);
    }
  }
  if (/postgres(ql)?:\/\//i.test(text)) flag(`${where} carries a database URL`);
  for (const key of SECRET_ENV) {
    const value = process.env[key];
    if (value && text.includes(value)) flag(`${where} carries the value of ${key}`);
  }
}

/* One line per case, printed as it is recorded, so the log and the manifest carry
 * the same numbers and neither has to be trusted over the other. */
const evidence = [];
function record(entry) {
  const line = JSON.stringify(entry);
  privacyScan(line, 'an evidence line');
  evidence.push(entry);
  console.log(`EVIDENCE ${line}`);
}

for (const [name, value] of [
  ['WEB_BASE', BASE],
  ['API_URL', API],
]) {
  const host = new URL(value).hostname;
  if (!LOCAL_HOSTS.includes(host)) note(`${name} is not a local address: ${value}`);
}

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
console.log(`chosen local base: ${base}`);
privacyScan(base, 'the chosen base');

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

/* The API's own request log, read for the count a browser cannot see.
 *
 * Only the time, the method, the url and the status are read, and no line is ever
 * printed or written: the logger also serialises the authorization and cookie
 * headers, so a raw line could carry a credential. A window is the only binding
 * this process can make between a request and a navigation, so it is named as one;
 * when the log is missing or a time cannot be read, the answer is "not measured"
 * rather than a zero that would look like a measurement. */
const API_LOG = process.env.API_LOG ?? '/tmp/api.log';
const COUNTED_URLS = ['/api/v1/vehicles', '/api/v1/catalogue/facets'];

function apiLogEntries() {
  let text;
  try {
    text = readFileSync(API_LOG, 'utf8');
  } catch {
    return null;
  }
  const entries = [];
  for (const line of text.split('\n')) {
    if (!line.startsWith('{')) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }
    const raw = typeof row.time === 'number' ? row.time : Date.parse(String(row.time ?? ''));
    if (!Number.isFinite(raw)) return null;
    const url = typeof row.req?.url === 'string' ? row.req.url : row.url;
    entries.push({
      time: raw,
      url: typeof url === 'string' ? url : '',
      method: row.req?.method ?? row.method ?? '',
      status: row.res?.statusCode ?? row.statusCode ?? null,
    });
  }
  return entries;
}

function requestsInWindow(from, to) {
  const entries = apiLogEntries();
  if (!entries) return 'not measured';
  return entries.filter(
    (entry) => entry.time >= from && entry.time <= to && COUNTED_URLS.includes(entry.url),
  ).length;
}

/** The page's HTML as the server answers it, with no browser in the way: a render
 *  time of its own, separate from the browser's wall time. */
async function serverHtml(locale) {
  const times = [];
  for (let index = 0; index < 3; index += 1) {
    const started = Date.now();
    const response = await fetch(`${BASE}/${locale}/cars`);
    await response.text();
    times.push(Date.now() - started);
    if (!response.ok) note(`${locale} cars answered ${response.status} on the server read`);
  }
  return { samples: 3, p50_ms: percentile(times, 50), p95_ms: percentile(times, 95) };
}

/* The count line, two ways: as the page actually renders it for the counts this
 * catalogue can reach, and computed for the five counts the reviewer named. The
 * computed ones are Intl's own plural rules with the same locale, not the app's
 * formatter, and the manifest keeps the two apart. */
const PLURAL_COUNTS = [0, 1, 2, 3, 11];
const LRI = '\u2066';
const PDI = '\u2069';

function computedCount(locale, count) {
  const number = new Intl.NumberFormat(locale).format(count);
  if (locale === 'en') return count === 1 ? `${number} car` : `${number} cars`;
  switch (new Intl.PluralRules(locale).select(count)) {
    case 'zero':
      return 'لا سيارات';
    case 'one':
      return 'سيارة واحدة';
    case 'two':
      return 'سيارتان';
    case 'few':
      return `${LRI}${number}${PDI} سيارات`;
    case 'many':
      return `${LRI}${number}${PDI} سيارة`;
    default:
      return `${LRI}${number}${PDI} سيارة`;
  }
}

async function renderedCount(pathname) {
  await page.goto(`${BASE}${pathname}`, { waitUntil: 'networkidle' });
  const line = page.locator('.cat-showing');
  if ((await line.count()) === 0) return null;
  return (await line.first().innerText()).replace(/\s+/g, ' ').trim();
}

async function render(locale) {
  const durations = [];
  const counts = [];
  const windows = [];
  for (let index = 0; index < SAMPLES; index += 1) {
    apiRequests = 0;
    const started = Date.now();
    const response = await page.goto(`${BASE}/${locale}/cars`, { waitUntil: 'networkidle' });
    const ended = Date.now();
    durations.push(ended - started);
    counts.push(apiRequests);
    windows.push([started, ended]);
    if (!response || response.status() !== 200)
      note(`${locale} cars answered ${response?.status()}`);
  }
  /* Two numbers, kept apart: what the browser asked for, and what the API's own log
     recorded inside each navigation's window. */
  const fromLog = windows.map(([from, to]) => requestsInWindow(from, to));
  return {
    samples: SAMPLES,
    p50_ms: percentile(durations, 50),
    p95_ms: percentile(durations, 95),
    api_requests_per_render: counts,
    api_requests_from_log: fromLog,
    api_requests_attribution: fromLog.includes('not measured') ? 'not measured' : 'time-window',
  };
}

/** The ids the page rendered for a URL, and the URL the browser ended on. */
async function rendered(url) {
  await page.goto(url, { waitUntil: 'networkidle' });
  const ids = await page
    .locator('ul.vehgrid > li.vehcard h2 a')
    .evaluateAll((links) =>
      links.map((link) => (link.getAttribute('href') ?? '').split('/').pop()),
    );
  return { ids, landed: page.url() };
}

/** The reference API query the page's own state produces: the same filters, the
 *  same order, the same take, and the skip the page number means. */
function apiQueryForState({ page: pageNumber, filters }) {
  const skip = (pageNumber - 1) * PAGE_SIZE;
  const filter = filters ? `${filters}&` : '';
  return `${filter}take=${PAGE_SIZE}&skip=${skip}&sort=${DEFAULT_SORT}&stableOrder=true`;
}

async function shoot(name, pathname) {
  await page.goto(`${BASE}${pathname}`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  return { name: `${name}.png`, path: pathname, url: `${BASE}${pathname}` };
}

const facets = await fetch(`${base}/catalogue/facets`);
const facetsBytes = (await facets.text()).length;
if (!facets.ok) note(`the facets answer was ${facets.status}`);

const measurements = { en: await render('en'), ar: await render('ar') };
const serverHtmlMs = { en: await serverHtml('en'), ar: await serverHtml('ar') };

/* The page's states, each with the URL a visitor opens and the API query that
 * state produces. */
const cases = [
  { name: 'page 2', page: 2, filters: '', path: '/en/cars?page=2' },
  { name: 'page 2 (ar)', page: 2, filters: '', path: '/ar/cars?page=2' },
  { name: 'partial body', page: 1, filters: 'bodyLike=suv', path: '/en/cars?bodyLike=suv' },
  { name: 'bmw', page: 1, filters: 'make=bmw', path: '/en/cars?make=bmw' },
];

const exact = [];
for (const item of cases) {
  const query = apiQueryForState(item);
  const apiUrl = `${base}/vehicles?${query}`;
  const pageUrl = `${BASE}${item.path}`;
  try {
    const fromApi = await apiIds(query);
    const onPage = await rendered(pageUrl);
    const identical =
      fromApi.ids.length === onPage.ids.length &&
      fromApi.ids.every((id, i) => id === onPage.ids[i]);
    const entry = {
      case: item.name,
      page_url: pageUrl,
      api_url: apiUrl,
      expected_page: item.page,
      expected_skip: (item.page - 1) * PAGE_SIZE,
      expected_pages: Math.max(1, Math.ceil(fromApi.total / PAGE_SIZE)),
      api_count: fromApi.ids.length,
      page_count: onPage.ids.length,
      api_first5: fromApi.ids.slice(0, 5),
      page_first5: onPage.ids.slice(0, 5),
      total: fromApi.total,
      identical,
    };
    record(entry);
    exact.push(entry);
    if (!fromApi.ids.length) note(`the API returned no ids for "${item.name}"`);
    if (!onPage.ids.length) note(`the page rendered no ids for "${item.name}"`);
    if (!identical) note(`the rendered ids for "${item.name}" are not the ids the API returned`);
  } catch (error) {
    note(`the reference request for "${item.name}" failed: ${error.message}`);
  }
}

/* A page past the end is recovered rather than answered empty: the page renders
 * its last page and keeps the address the visitor asked for. The reference is the
 * API's own last page for the same filters and order. */
const recovery = { case: `recovery page ${RECOVERY_PAGE}` };
try {
  const unfiltered = await apiIds(`take=${PAGE_SIZE}&skip=0&sort=${DEFAULT_SORT}&stableOrder=true`);
  const totalPages = Math.max(1, Math.ceil(unfiltered.total / PAGE_SIZE));
  const lastSkip = (totalPages - 1) * PAGE_SIZE;
  const lastQuery = `take=${PAGE_SIZE}&skip=${lastSkip}&sort=${DEFAULT_SORT}&stableOrder=true`;
  const lastApi = await apiIds(lastQuery);
  const recoveryUrl = `${BASE}/en/cars?page=${RECOVERY_PAGE}`;
  const recovered = await rendered(recoveryUrl);
  const asked = new URL(recoveryUrl).searchParams.get('page');
  const landed = new URL(recovered.landed).searchParams.get('page');
  const identical =
    lastApi.ids.length === recovered.ids.length &&
    lastApi.ids.every((id, i) => id === recovered.ids[i]);
  Object.assign(recovery, {
    page_url: recoveryUrl,
    landed_url: recovered.landed,
    url_unchanged: asked === landed,
    api_url: `${base}/vehicles?${lastQuery}`,
    expected_last_page: totalPages,
    expected_last_skip: lastSkip,
    api_count: lastApi.ids.length,
    page_count: recovered.ids.length,
    api_first5: lastApi.ids.slice(0, 5),
    page_first5: recovered.ids.slice(0, 5),
    total: lastApi.total,
    identical,
  });
  record(recovery);
  if (asked !== landed)
    note(`the recovered page changed the address it was asked for: ${recovered.landed}`);
  if (!lastApi.ids.length) note('the API returned no ids for the last page');
  if (!recovered.ids.length) note(`the page rendered no ids for page ${RECOVERY_PAGE}`);
  if (!identical) note(`the ids on page ${RECOVERY_PAGE} are not the ids of the API's last page`);
} catch (error) {
  note(`the recovery comparison failed: ${error.message}`);
}

/* The count line: what the page renders, and what the formatter should produce for
 * the five counts the reviewer named. The rendered side is only the counts this
 * catalogue can reach (0, 1 and the whole catalogue), and the manifest says which
 * is which. */
const plural = { rendered: {}, computed: {} };
for (const locale of ['en', 'ar']) {
  plural.computed[locale] = Object.fromEntries(
    PLURAL_COUNTS.map((count) => [count, computedCount(locale, count)]),
  );
  plural.rendered[locale] = {
    0: await renderedCount(`/${locale}/cars?q=zzzz-no-such-car`),
    1: await renderedCount(`/${locale}/cars?make=bmw`),
    25: await renderedCount(`/${locale}/cars?page=2`),
  };
}
record({ case: 'count line', rendered: plural.rendered, computed: plural.computed });

/* A link written before the options were folded: the page must answer it, keep the
 * address as it was written, and show the option as the chosen one. */
const FUEL_LEGACY = '/en/cars?fuelAny=Petrol';
const fuelLegacy = { case: 'legacy fuel link', page_url: `${BASE}${FUEL_LEGACY}` };
try {
  await page.goto(`${BASE}${FUEL_LEGACY}`, { waitUntil: 'networkidle' });
  fuelLegacy.landed_url = page.url();
  fuelLegacy.url_unchanged = page.url() === `${BASE}${FUEL_LEGACY}`;
  const query = 'fuelAny=Petrol&take=6&skip=0&sort=make&stableOrder=true';
  const fromApi = await apiIds(query);
  const onPage = await page
    .locator('ul.vehgrid > li.vehcard h2 a')
    .evaluateAll((links) =>
      links.map((link) => (link.getAttribute('href') ?? '').split('/').pop()),
    );
  fuelLegacy.api_url = `${base}/vehicles?${query}`;
  fuelLegacy.api_count = fromApi.ids.length;
  fuelLegacy.page_count = onPage.length;
  fuelLegacy.api_first5 = fromApi.ids.slice(0, 5);
  fuelLegacy.page_first5 = onPage.slice(0, 5);
  fuelLegacy.identical =
    fromApi.ids.length === onPage.length && fromApi.ids.every((id, index) => id === onPage[index]);
  const chip = page.getByRole('link', { name: 'petrol', exact: true });
  fuelLegacy.chip_count = await chip.count();
  fuelLegacy.chip_selected =
    fuelLegacy.chip_count > 0
      ? ((await chip.first().getAttribute('class')) ?? '').split(/\s+/).includes('on')
      : null;
  record(fuelLegacy);
  if (!fuelLegacy.url_unchanged)
    note(`the fuel link changed the address it was asked for: ${fuelLegacy.landed_url}`);
  if (!fuelLegacy.identical)
    note('the ids for the legacy fuel link are not the ids the API returned');
  if (fuelLegacy.chip_selected !== true)
    note('the chosen fuel option is not shown as chosen on the legacy link');
} catch (error) {
  note(`the legacy fuel link check failed: ${error.message}`);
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
  synthetic_rows: '.github/workflows/visual-car-title.yml (the pull-request path, after the seed)',
  chosen_base: base,
  urls: images.map((image) => image.url),
  sample: { navigations_per_locale: SAMPLES, viewport: VIEWPORT, page_size: PAGE_SIZE },
  measurements,
  server_html_ms: serverHtmlMs,
  plural_samples: plural,
  fuel_legacy_link: fuelLegacy,
  facets_bytes: facetsBytes,
  exact_id_tests: exact,
  recovery,
  privacy_checks: {
    findings: privacyFindings,
    local_addresses_only: privacyFindings === 0,
    secret_values_absent: privacyFindings === 0,
    scanned: evidence.length + 1,
  },
  images: images.map((image) => image.name),
  captured_at: new Date().toISOString(),
};
const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
privacyScan(manifestText, 'the manifest');
writeFileSync(`${OUT}/catalogue-manifest.json`, manifestText);

await browser.close();
if (reasons.length) {
  writeFileSync(`${OUT}/catalogue-blocked.txt`, `${reasons.map((r) => `- ${r}`).join('\n')}\n`);
  process.exit(1);
}
console.log('catalogue evidence written for', sha);
