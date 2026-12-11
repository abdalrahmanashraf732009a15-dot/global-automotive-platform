/* Phase 5 — the DOM proof that no project-generated picture is displayed on the
 * public catalogue routes.
 *
 * What it measures, on a real production build served by `next start`:
 *   1. every <img> in the live DOM of each route, after hydration, walking every
 *      page of the catalogue's own pager (the grid shows 6 cards a page);
 *   2. how many of those images resolve under /cars/ — the directory this
 *      project's own renders are written to, and the only place a
 *      project-generated picture can come from;
 *   3. how many images (or their ancestors) carry data-generated="true", the
 *      marker the display_status work adds on PR #143. That attribute does not
 *      exist on feat/vision-phase-a, so the count is reported as measured and
 *      the report says the attribute was absent rather than assuming it was 0;
 *   4. what the API itself sends (imageKey values on GET /vehicles), so the DOM
 *      result is explained by the data and not taken on its own.
 *
 * Exit codes:
 *   0  every route measured, and no generated picture found on any of them;
 *   1  a generated picture was displayed, or a route could not be measured.
 *      A route that could not be measured is not a verified route, so it fails
 *      the same way a displayed picture does; the report then says «غير متحقق»
 *      for that route and carries the reason.
 *
 * Run it against a server that is already up:
 *   VERIFY_BASE_URL=http://127.0.0.1:3000 API_URL=http://127.0.0.1:4000 \
 *     pnpm verify:image-display
 *
 * It writes docs/reports/dom-verification.md. Nothing else is written, and no
 * file in the repository is converted, moved or deleted.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';

type RouteSpec = {
  /** The path as requested. */
  path: string;
  /** Why the route is on the list. */
  purpose: string;
  /** The route the order named, when this row is the corrected form of it. */
  adjustedFrom?: string;
  /** What changed and why. */
  adjustment?: string;
  /** A measured fact about this route that the reader needs. */
  note?: string;
};

/**
 * The routes measured. The order names four; this branch answers all four, but
 * the two market routes it names carry the market code in lowercase, and the
 * catalogue stores codes in uppercase (EG, SA, EU, DE) and compares the URL value
 * exactly — so `?market=eg` matches no car and shows the empty state. Both forms
 * are measured and reported: the route as written, and the route that actually
 * filters. Nothing was dropped.
 */
const ROUTES: RouteSpec[] = [
  { path: '/ar/cars', purpose: 'the Arabic catalogue, unfiltered' },
  { path: '/en/cars', purpose: 'the English catalogue, unfiltered' },
  {
    path: '/ar/cars?market=eg',
    purpose: 'the order’s Egypt route, exactly as written',
    note: 'matches no car: the catalogue stores the market code as EG and the filter compares the URL value exactly, so the page shows its empty state',
  },
  {
    path: '/ar/cars?market=EG',
    purpose: 'the Egypt market in the form the catalogue stores',
    adjustedFrom: '/ar/cars?market=eg',
    adjustment: 'the order wrote the code in lowercase; the catalogue stores EG',
  },
  {
    path: '/ar/cars?market=sa',
    purpose: 'the order’s Saudi route, exactly as written',
    note: 'matches no car for the same reason; the empty state is shown',
  },
  {
    path: '/ar/cars?market=SA',
    purpose: 'the Saudi market in the form the catalogue stores',
    adjustedFrom: '/ar/cars?market=sa',
    adjustment: 'the order wrote the code in lowercase; the catalogue stores SA',
  },
];

const BASE_URL = (process.env.VERIFY_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
const API_URL = (process.env.API_URL ?? 'http://127.0.0.1:4000').replace(/\/+$/, '');
const OUT = resolve(process.env.VERIFY_OUT ?? 'docs/reports/dom-verification.md');

/** One page of the grid: what the DOM held at that moment. */
type PageCount = {
  page: number | null;
  imgs: number;
  generatedImgs: number;
  generatedSrcs: string[];
  markedElements: number;
  markedImgs: number;
  markedAny: number;
  cards: number;
  placeholders: number;
  stateKind: string | null;
};

type RouteResult = {
  path: string;
  purpose: string;
  adjustedFrom?: string;
  adjustment?: string;
  note?: string;
  status: number | null;
  buildSha: string | null;
  pagesWalked: number;
  cards: number;
  imgs: number;
  generatedImgs: number;
  generatedSrcs: string[];
  markedImgs: number;
  placeholders: number;
  stateKind: string | null;
  dataGeneratedAttributePresent: boolean;
  failure: string | null;
};

/**
 * Counts what the browser actually painted on the current page.
 *
 * A picture counts as generated when its resolved path starts with /cars/, or
 * when it, or any ancestor, is marked data-generated="true". Both tests are
 * kept: the path test works on this branch, the attribute test is the one that
 * keeps working once PR #143 lands and a row can be generated without living in
 * /cars/.
 */
async function countPage(page: Page): Promise<PageCount> {
  return page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img'));
    const pathOf = (el: Element): string => {
      const raw = (el.getAttribute('src') ?? (el as HTMLImageElement).currentSrc ?? '').trim();
      if (!raw) return '';
      try {
        return new URL(raw, window.location.href).pathname;
      } catch {
        return raw;
      }
    };
    const marked = Array.from(document.querySelectorAll('[data-generated]'));
    const markedTrue = marked.filter((el) => el.getAttribute('data-generated') === 'true');
    const markedImgs = Array.from(
      document.querySelectorAll('[data-generated="true"] img, img[data-generated="true"]'),
    );
    const generated = imgs.filter(
      (img) =>
        pathOf(img).startsWith('/cars/') ||
        img.closest('[data-generated="true"]') !== null ||
        img.getAttribute('data-generated') === 'true',
    );
    const stateEl = document.querySelector('[data-state]');
    return {
      page: Number(
        document.querySelector('.pager-num[aria-current="page"]')?.textContent?.trim() ?? NaN,
      ),
      imgs: imgs.length,
      generatedImgs: generated.length,
      generatedSrcs: Array.from(new Set(generated.map(pathOf))).slice(0, 10),
      markedElements: markedTrue.length,
      markedImgs: markedImgs.length,
      markedAny: marked.length,
      cards: document.querySelectorAll('.vehcard-media').length,
      placeholders: document.querySelectorAll('.vphoto-missing').length,
      stateKind: stateEl?.getAttribute('data-state') ?? null,
    };
  });
}

/** Clicks the pager's next step until it is disabled, counting every page. */
async function walkRoute(browser: Browser, route: RouteSpec): Promise<RouteResult> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  const result: RouteResult = {
    path: route.path,
    purpose: route.purpose,
    adjustedFrom: route.adjustedFrom,
    adjustment: route.adjustment,
    note: route.note,
    status: null,
    buildSha: null,
    pagesWalked: 0,
    cards: 0,
    imgs: 0,
    generatedImgs: 0,
    generatedSrcs: [],
    markedImgs: 0,
    placeholders: 0,
    stateKind: null,
    dataGeneratedAttributePresent: false,
    failure: null,
  };
  try {
    const response = await page.goto(`${BASE_URL}${route.path}`, {
      waitUntil: 'networkidle',
      timeout: 60_000,
    });
    result.status = response?.status() ?? null;
    result.buildSha = response?.headers()['x-gap-build-sha'] ?? null;
    if (result.status === null || result.status >= 400) {
      result.failure = `HTTP ${result.status ?? 'no response'}`;
      return result;
    }
    /* The grid is client-side: give hydration a beat, then require a card, a
       placeholder or an explicit state block before counting. A page that shows
       none of the three is not measurable and says so. */
    await page
      .waitForFunction(
        () =>
          document.querySelectorAll('.vehcard-media').length > 0 ||
          document.querySelectorAll('.vphoto-missing').length > 0 ||
          document.querySelector('[data-state]') !== null,
        undefined,
        { timeout: 30_000 },
      )
      .catch(() => undefined);

    const first = await countPage(page);
    result.dataGeneratedAttributePresent = first.markedAny > 0;

    let current = first;
    let guard = 0;
    for (;;) {
      guard += 1;
      if (guard > 200) {
        result.failure = 'the pager did not stop within 200 pages';
        break;
      }
      result.pagesWalked += 1;
      result.cards += current.cards;
      result.imgs += current.imgs;
      result.generatedImgs += current.generatedImgs;
      result.placeholders += current.placeholders;
      result.markedImgs += current.markedImgs;
      result.stateKind = result.stateKind ?? current.stateKind;
      for (const src of current.generatedSrcs) {
        if (!result.generatedSrcs.includes(src)) result.generatedSrcs.push(src);
      }
      const next = page.locator('nav.pager .pager-step').last();
      if ((await next.count()) === 0 || (await next.isDisabled())) break;
      await next.click();
      await page.waitForTimeout(150);
      current = await countPage(page);
    }
    /* An empty result is a real answer when the page says so; a page that shows
       neither cards nor a state is broken, and is recorded as unmeasured. */
    if (result.cards === 0 && result.stateKind === null) {
      result.failure = 'the page rendered neither a catalogue card nor a state block';
    }
  } catch (error) {
    result.failure = error instanceof Error ? error.message.split('\n')[0] : String(error);
  } finally {
    await context.close();
  }
  return result;
}

/** What the API itself sends, which is the layer under the DOM. */
type ApiLayer = {
  reachable: boolean;
  total: number;
  withImageKey: number;
  withCarsKey: number;
  carsKeys: string[];
  error: string | null;
};

async function apiLayer(): Promise<ApiLayer> {
  const out: ApiLayer = {
    reachable: false,
    total: 0,
    withImageKey: 0,
    withCarsKey: 0,
    carsKeys: [],
    error: null,
  };
  try {
    const items: { imageKey?: string | null }[] = [];
    for (let skip = 0; skip < 2000; skip += 100) {
      const res = await fetch(`${API_URL}/vehicles?take=100&skip=${skip}`);
      if (!res.ok) throw new Error(`GET /vehicles?skip=${skip} returned ${res.status}`);
      const body = (await res.json()) as { items: { imageKey?: string | null }[]; total: number };
      out.total = body.total;
      items.push(...body.items);
      if (items.length >= body.total || body.items.length === 0) break;
    }
    out.reachable = true;
    out.withImageKey = items.filter((i) => i.imageKey).length;
    const cars = items
      .map((i) => i.imageKey ?? '')
      .filter((key) => key.startsWith('/cars/') || key.includes('/cars/'));
    out.withCarsKey = cars.length;
    out.carsKeys = Array.from(new Set(cars)).slice(0, 10);
  } catch (error) {
    out.error = error instanceof Error ? error.message : String(error);
  }
  return out;
}

function cell(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return String(value).replace(/\|/g, '\\|');
}

function renderReport(
  routes: RouteResult[],
  api: ApiLayer,
  startedAt: Date,
  endedAt: Date,
): string {
  const fmt = (d: Date) =>
    `${d.toISOString().replace('T', ' ').slice(0, 19)}Z (${new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Cairo',
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(d)} Africa/Cairo)`;
  const anyGenerated = routes.some((r) => r.generatedImgs > 0);
  const anyUnmeasured = routes.some((r) => r.failure !== null);
  const verdict = anyGenerated
    ? 'FAILED — a project-generated picture is displayed'
    : anyUnmeasured
      ? 'NOT VERIFIED — at least one route could not be measured'
      : 'PASSED — no project-generated picture on any measured route';

  const buildShas = Array.from(new Set(routes.map((r) => r.buildSha).filter(Boolean)));
  const lines: string[] = [];
  lines.push('# DOM verification — no project-generated picture on the public routes');
  lines.push('');
  lines.push(`**Verdict:** ${verdict}`);
  lines.push('');
  lines.push('| | |');
  lines.push('| --- | --- |');
  lines.push(`| Run started | ${fmt(startedAt)} |`);
  lines.push(`| Run finished | ${fmt(endedAt)} |`);
  lines.push(`| Site under test | \`${BASE_URL}\` (production build, \`next start\`) |`);
  lines.push(`| API the site read | \`${API_URL}\` |`);
  lines.push(
    `| Build served | ${buildShas.length ? buildShas.map((s) => `\`${s}\``).join(', ') : 'not reported'} |`,
  );
  lines.push('| Browser | Chromium via Playwright, 1280×900 |');
  lines.push(
    `| \`data-generated\` attribute on this branch | ${routes.some((r) => r.dataGeneratedAttributePresent) ? 'present' : 'absent — it arrives with PR #143, so the path test carried this run'} |`,
  );
  lines.push('');
  lines.push('## Routes measured');
  lines.push('');
  lines.push(
    'Every `<img>` in the live DOM was counted, on every page of the grid (the catalogue paginates at 6 cards), after hydration and after the market filter had been applied.',
  );
  lines.push('');
  lines.push(
    '| Route | HTTP | Pages walked | Cards | `<img>` | Images under `/cars/` | `data-generated="true"` | Placeholder tiles | State | Result |',
  );
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of routes) {
    const result =
      r.failure !== null
        ? `غير متحقق — ${r.failure}`
        : r.generatedImgs > 0
          ? 'FAILED'
          : 'pass (0 generated)';
    lines.push(
      `| \`${r.path}\` | ${cell(r.status)} | ${cell(r.pagesWalked)} | ${cell(r.cards)} | ${cell(r.imgs)} | ${cell(r.generatedImgs)} | ${cell(r.markedImgs)} | ${cell(r.placeholders)} | ${cell(r.stateKind)} | ${result} |`,
    );
  }
  lines.push('');
  const withSrcs = routes.filter((r) => r.generatedSrcs.length > 0);
  if (withSrcs.length > 0) {
    lines.push('### Generated sources found');
    lines.push('');
    for (const r of withSrcs) {
      lines.push(`- \`${r.path}\`: ${r.generatedSrcs.map((s) => `\`${s}\``).join(', ')}`);
    }
    lines.push('');
  }
  lines.push('## The layer under the DOM');
  lines.push('');
  if (!api.reachable) {
    lines.push(
      `The API could not be read (${cell(api.error)}), so the DOM result stands alone and is not explained by the data.`,
    );
  } else {
    lines.push(
      `\`GET /vehicles\` returned ${api.total} configurations, ${api.withImageKey} of them carrying an \`imageKey\` and ${api.withCarsKey} carrying a key under \`/cars/\`. The catalogue page builds its cards from this response, so a generated picture cannot appear on a card without appearing here first.`,
    );
    if (api.carsKeys.length > 0) {
      lines.push('');
      lines.push(
        `Keys under \`/cars/\` seen on the API: ${api.carsKeys.map((k) => `\`${k}\``).join(', ')}`,
      );
    }
  }
  lines.push('');
  lines.push('## How the check decides');
  lines.push('');
  lines.push(
    '- An image counts as project-generated when its resolved path starts with `/cars/`, or when the image or an ancestor carries `data-generated="true"`. The path test covers this branch; the attribute test is kept so the check still works once a generated row can live outside `/cars/`.',
  );
  lines.push(
    '- The run fails (exit 1) when any route displays a generated picture, and also when a route cannot be measured at all: a route that could not be loaded is recorded as غير متحقق, not as a pass.',
  );
  lines.push(
    '- The pager is walked to its last page, so the count is the whole catalogue, not the first six cards.',
  );
  lines.push(
    '- A route that answers with the site’s own empty state is measured, not failed: zero cards is a real result when the page says so.',
  );
  lines.push('');
  lines.push('## Route list, as ordered and as measured');
  lines.push('');
  lines.push(
    'The market selector is a client-side URL filter (`?market=`) that `CarsBrowser` applies after mount, and it compares the URL value with the stored market code exactly. The catalogue stores uppercase codes, so the two market routes the order wrote in lowercase match no car and show the empty state. Both the route as written and the uppercase route are measured above; nothing was removed from the list.',
  );
  lines.push('');
  for (const r of routes) {
    const bits = [`\`${r.path}\` — ${r.purpose}`];
    if (r.adjustedFrom) bits.push(`adjusted from \`${r.adjustedFrom}\`: ${r.adjustment}`);
    if (r.note) bits.push(`measured: ${r.note}`);
    lines.push(`- ${bits.join('. ')}`);
  }
  lines.push('');
  lines.push('## What this does not prove');
  lines.push('');
  lines.push(
    '- It measures the catalogue routes only, which is what the order names. The car detail page (`/cars/[id]`) and the studio are not on the list.',
  );
  lines.push(
    '- It runs against a local production build reading a local database (PGlite through `scripts/dev-db.mjs`), not against the deployed site. Nothing was deployed in this phase.',
  );
  lines.push(
    '- It proves the pictures are not displayed. It does not delete or convert them: the files and their licence rows stay where they are, which is what the order asks.',
  );
  lines.push('');
  return lines.join('\n');
}

async function main(): Promise<number> {
  const startedAt = new Date();
  console.log(`measuring ${ROUTES.length} routes on ${BASE_URL}`);
  const browser = await chromium.launch();
  const routes: RouteResult[] = [];
  try {
    for (const route of ROUTES) {
      const result = await walkRoute(browser, route);
      console.log(
        `${route.path}: status ${result.status}, pages ${result.pagesWalked}, cards ${result.cards}, images ${result.imgs}, generated ${result.generatedImgs}${result.stateKind ? `, state ${result.stateKind}` : ''}${result.failure ? `, failure ${result.failure}` : ''}`,
      );
      routes.push(result);
    }
  } finally {
    await browser.close();
  }
  const api = await apiLayer();
  const endedAt = new Date();
  const report = renderReport(routes, api, startedAt, endedAt);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${report}\n`);
  const failed = routes.filter((r) => r.generatedImgs > 0 || r.failure !== null);
  console.log(`report written to ${OUT}`);
  if (failed.length > 0) {
    for (const r of failed) {
      console.error(
        `FAIL ${r.path}: ${r.generatedImgs > 0 ? `${r.generatedImgs} generated image(s)` : r.failure}`,
      );
    }
    return 1;
  }
  console.log('no generated image on any measured route');
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
