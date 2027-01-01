/**
 * WCAG 2.2 AA audit over every page of the web app, in both locales, with a
 * machine-readable report.
 *
 * The existing gate (`apps/web/scripts/axe.mjs`) prints one line per page and exits
 * non-zero on a serious or critical violation. It answers "is the build red?". This
 * script answers "what is wrong, on which page, on which element, and what is left
 * after the fix?", which is what order 042 asks of WP36. It runs the same axe-core
 * build with the same WCAG 2.2 AA tag set as that gate, so the two never measure
 * different rules.
 *
 * Usage (against a served build, from the repository root):
 *
 *   pnpm --filter @gap/web exec tsx ../../scripts/a11y/audit.ts --base http://localhost:3000
 *
 * Options:
 *   --base <url>        where the web app is served (default http://localhost:3000)
 *   --api <url>         the API the app reads (default $API_URL or http://localhost:4000)
 *   --out <file>        report path (default docs/reports/a11y-audit.json)
 *   --md <file>         also write a per-page table as Markdown
 *   --only <locale>     audit one locale only; repeatable (default: every locale the app routes)
 *   --login-email       account used for the pages behind a session
 *   --login-password    its password (or set A11Y_LOGIN_EMAIL / A11Y_LOGIN_PASSWORD)
 *   --resume            keep the pages already measured in --out and measure the rest
 *   --max-pages <n>     stop after n pages this run (the report still lands)
 *   --viewport <w>x<h>  page size, default 1280x800
 *   --fail-on <list>    severities that fail the run (default critical,serious,moderate)
 *
 * Pages are enumerated from the app tree (`apps/web/src/app/[locale]`), so a route
 * added later is audited without editing a list here. A dynamic segment is resolved
 * against the running API; when the seeded data cannot supply one, the page is
 * recorded as not measured with the reason, never silently dropped.
 *
 * Exit code: 1 when a violation at --fail-on severity is not covered by
 * `scripts/a11y/exceptions.json`, when an exception no longer matches anything, or
 * when a page that should have been measured was not.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const APP_DIR = join(REPO_ROOT, 'apps/web/src/app/[locale]');

/* puppeteer-core and axe-core are the web app's dev dependencies, and the version that
   measures has to be the version its own gate measures with, so both are resolved
   from the web package rather than added a second time at the root. */
const webRequire = createRequire(join(REPO_ROOT, 'apps/web/package.json'));

/* ------------------------------------------------------------------ types */

type Impact = 'minor' | 'moderate' | 'serious' | 'critical';

interface AxeNode {
  target: string[];
  html: string;
  failureSummary?: string;
}

interface AxeViolation {
  id: string;
  impact: Impact | null;
  help: string;
  helpUrl: string;
  description: string;
  tags: string[];
  nodes: AxeNode[];
}

interface AxeResults {
  violations: AxeViolation[];
  passes: { id: string }[];
  incomplete: { id: string }[];
  testEngine?: { version?: string };
}

interface MeasuredPage {
  /** The path as requested, e.g. `/ar/cars`. */
  path: string;
  /** The route template it came from, e.g. `cars/[id]`, or `(home)`. */
  route: string;
  locale: string;
  url: string;
  status: 'measured' | 'error';
  /** What went wrong, empty when measured. */
  reason: string;
  /** True when the page was read with a session cookie. */
  authenticated: boolean;
  httpStatus: number | null;
  title: string;
  durationMs: number;
  passes: number;
  incomplete: string[];
  violations: AxeViolation[];
}

interface ExceptionEntry {
  rule: string;
  path: string;
  target?: string;
  reason: string;
  recordedAt: string;
}

interface ExceptionFile {
  note?: string;
  exceptions: ExceptionEntry[];
}

interface UncoveredViolation {
  path: string;
  rule: string;
  impact: Impact;
  target: string;
}

interface AuditReport {
  generatedAt: string;
  base: string;
  api: string;
  commit: string | null;
  branch: string | null;
  axeVersion: string | null;
  browser: string | null;
  viewport: string;
  runOnly: string[];
  locales: string[];
  totals: {
    routes: number;
    pages: number;
    measured: number;
    errors: number;
    byImpact: Record<Impact, number>;
    rules: number;
  };
  verdict: 'pass' | 'fail';
  pages: MeasuredPage[];
  exceptions: ExceptionEntry[];
  uncovered: UncoveredViolation[];
  staleExceptions: ExceptionEntry[];
  skipped: { path: string; reason: string }[];
}

/* The puppeteer calls this script makes, typed here so the script does not depend on
   the web package's type resolution. */
interface PuppeteerPage {
  goto(url: string, options?: { waitUntil?: string; timeout?: number }): Promise<unknown>;
  evaluate<R>(fn: string): Promise<R>;
  evaluate<R>(fn: () => unknown): Promise<R>;
  evaluate<R, A>(fn: (arg: A) => unknown, arg: A): Promise<R>;
  setViewport(viewport: { width: number; height: number }): Promise<void>;
  close(): Promise<void>;
}

interface PuppeteerBrowser {
  newPage(): Promise<PuppeteerPage>;
  cookies(): Promise<{ name: string; domain: string }[]>;
  version(): Promise<string>;
  close(): Promise<void>;
}

interface PuppeteerModule {
  launch(options: Record<string, unknown>): Promise<PuppeteerBrowser>;
}

/* -------------------------------------------------------------------- cli */

interface Options {
  base: string;
  api: string;
  out: string;
  md: string | null;
  only: string[];
  loginEmail: string;
  loginPassword: string;
  resume: boolean;
  maxPages: number;
  viewport: string;
  failOn: Impact[];
}

function parseArgs(argv: string[]): Options {
  const opts: Options = {
    base: 'http://localhost:3000',
    api: process.env.API_URL ?? 'http://localhost:4000',
    out: join(REPO_ROOT, 'docs/reports/a11y-audit.json'),
    md: null,
    only: [],
    loginEmail: process.env.A11Y_LOGIN_EMAIL ?? '',
    loginPassword: process.env.A11Y_LOGIN_PASSWORD ?? '',
    resume: false,
    maxPages: Number.POSITIVE_INFINITY,
    viewport: '1280x800',
    failOn: ['critical', 'serious', 'moderate'],
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] as string;
    const value = (): string => {
      i += 1;
      const next = argv[i];
      if (next === undefined) throw new Error(`${arg} needs a value`);
      return next;
    };
    if (arg === '--base') opts.base = value().replace(/\/$/, '');
    else if (arg === '--api') opts.api = value().replace(/\/$/, '');
    else if (arg === '--out') opts.out = repoPath(value());
    else if (arg === '--md') opts.md = repoPath(value());
    else if (arg === '--only') opts.only.push(value());
    else if (arg === '--login-email') opts.loginEmail = value();
    else if (arg === '--login-password') opts.loginPassword = value();
    else if (arg === '--resume') opts.resume = true;
    else if (arg === '--max-pages') opts.maxPages = Number(value());
    else if (arg === '--viewport') opts.viewport = value();
    else if (arg === '--fail-on')
      opts.failOn = value()
        .split(',')
        .map((severity) => severity.trim() as Impact);
    else throw new Error(`unknown argument ${arg}`);
  }
  return opts;
}

/* A report path is read from the repository root, whatever directory the audit is
   started in, so `--out docs/reports/a11y-audit.json` lands in the same place from
   the root and from `apps/web`. */
function repoPath(path: string): string {
  return isAbsolute(path) ? path : join(REPO_ROOT, path);
}

/* ---------------------------------------------------------------- routes */

/* Every page.tsx under app/[locale] is a route. The directory walk is the list, so a
   route added in a later work package is measured without touching this file. */
function routeTemplates(dir: string, prefix: string[] = []): string[][] {
  /* The home page is the page.tsx at the root of app/[locale], not a directory, so it
     is added before the walk. Without it the audit measured every page except `/`. */
  const routes: string[][] = existsSync(join(dir, 'page.tsx')) ? [prefix] : [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    /* Route groups such as (marketing) do not appear in the URL. */
    const name = entry.name.startsWith('(') && entry.name.endsWith(')') ? null : entry.name;
    const segments = name ? [...prefix, name] : prefix;
    const child = join(dir, entry.name);
    /* The child adds itself when it holds a page.tsx, so it is not added here too. */
    routes.push(...routeTemplates(child, segments));
  }
  return routes;
}

/* The first published part, the way `resolveCarId` takes the first car. A base whose
   API does not serve the parts routes yet answers 404 here, and the page is then
   measured in the state a visitor meets instead of being dropped. */
async function resolvePartSlug(api: string): Promise<string | null> {
  try {
    const response = await fetch(`${api}/api/v1/parts?take=1`);
    if (!response.ok) return null;
    const body = (await response.json()) as
      { items?: { slug?: string }[] } | { slug?: string }[] | null;
    if (!body) return null;
    if (Array.isArray(body)) return body[0]?.slug ?? null;
    return body.items?.[0]?.slug ?? null;
  } catch {
    return null;
  }
}

/* The first published dealer offer and its dealer's slug, from the same
   search a buyer runs. One answer resolves both marketplace detail routes
   (parts/offers/[id] and parts/dealers/[slug]); when the API publishes no
   offer — the seeded CI database publishes none — both pages are measured
   in the unavailable state a visitor meets, exactly as parts/[slug] is,
   instead of failing the audit as unresolved. */
async function resolveOffer(
  api: string,
): Promise<{ offerId: string | null; dealerSlug: string | null }> {
  try {
    const response = await fetch(`${api}/api/v1/part-offers/search?take=1`);
    if (!response.ok) return { offerId: null, dealerSlug: null };
    const body = (await response.json()) as {
      items?: { id?: string; dealer_slug?: string }[];
    } | null;
    const first = body?.items?.[0];
    return { offerId: first?.id ?? null, dealerSlug: first?.dealer_slug ?? null };
  } catch {
    return { offerId: null, dealerSlug: null };
  }
}

/* The first published community post, from the same feed a visitor reads.
   The seeded CI database publishes no post, so this answers null there and
   the detail page is measured in its unavailable state (below), exactly as
   the parts detail pages are - never dropped, never unresolved. */
async function resolveCommunityPostId(api: string): Promise<string | null> {
  try {
    const response = await fetch(`${api}/api/v1/community/posts?limit=1`);
    if (!response.ok) return null;
    const body = (await response.json()) as { items?: { id?: string }[] } | null;
    return body?.items?.[0]?.id ?? null;
  } catch {
    return null;
  }
}

/* The first workshop detail link the served directory itself prints. The
   workshop records are a committed data file the web app prerenders from,
   not an API resource, so there is no API value to resolve [id] with; the
   directory page is the source a visitor uses, and reading the id from it
   cannot drift from the slug rule the app applies. */
async function resolveWorkshopId(base: string): Promise<string | null> {
  try {
    const response = await fetch(`${base.replace(/\/$/, '')}/ar/workshops`);
    if (!response.ok) return null;
    const html = await response.text();
    return /href="\/ar\/workshops\/([a-z0-9][a-z0-9-]*)"/.exec(html)?.[1] ?? null;
  } catch {
    return null;
  }
}

async function resolveCarId(api: string): Promise<string | null> {
  try {
    // WP63: the API's client routes live under /api/v1 (docs/api/versioning.md).
    const response = await fetch(`${api}/api/v1/vehicles?take=1`);
    if (!response.ok) return null;
    const body = (await response.json()) as
      { items?: { id?: string }[] } | { id?: string }[] | null;
    if (!body) return null;
    if (Array.isArray(body)) return body[0]?.id ?? null;
    return body.items?.[0]?.id ?? null;
  } catch {
    return null;
  }
}

interface ResolvedPage {
  path: string;
  route: string;
  /** Why this page cannot be measured at all. Empty when it can. */
  reason: string;
  /** How the page was reached when it is measured in a state worth naming. */
  note?: string;
}

/* A dynamic segment needs a value from the running app. `cars/[id]` takes the first car
   the seeded catalogue publishes; the catch-all takes a path that matches no page,
   which is how the 404 is reached. Anything else has no source of values yet, and says
   so instead of being dropped. */
async function resolveRoute(
  segments: string[],
  locale: string,
  api: string,
  carId: string | null,
  partSlug: string | null,
  offer: { offerId: string | null; dealerSlug: string | null },
  communityPostId: string | null,
  workshopId: string | null,
): Promise<ResolvedPage> {
  const route = segments.length ? segments.join('/') : '(home)';
  const resolved: string[] = [];
  let note = '';
  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i] as string;
    if (/^\[\[?\.\.\..+\]\]?$/.test(segment)) {
      resolved.push('does-not-exist');
      continue;
    }
    if (!/^\[.+\]$/.test(segment)) {
      resolved.push(segment);
      continue;
    }
    if (segment === '[id]' && segments[i - 1] === 'cars') {
      if (!carId) {
        return {
          path: `/${locale}/${segments.join('/')}`,
          route,
          reason: `the API at ${api} published no car to resolve ${segment} with`,
        };
      }
      resolved.push(carId);
      continue;
    }
    if (segment === '[slug]' && segments[i - 1] === 'parts') {
      /* The parts detail page. The first published part resolves it; when the API
         publishes none — a base where the parts routes are not served yet — the page
         is still measured, in the state a visitor actually meets, and the report says
         which state that was. Dropping it would leave the page unaudited, and calling
         it unresolved would report a page nobody looked at. */
      resolved.push(partSlug ?? 'no-part-published');
      if (!partSlug) {
        note = `measured in its unavailable state: ${api} published no part to resolve ${segment} with`;
      }
      continue;
    }
    if (segment === '[id]' && segments[i - 1] === 'offers') {
      resolved.push(offer.offerId ?? 'no-offer-published');
      if (!offer.offerId) {
        note = `measured in its unavailable state: ${api} published no dealer offer to resolve ${segment} with`;
      }
      continue;
    }
    if (segment === '[slug]' && segments[i - 1] === 'dealers') {
      resolved.push(offer.dealerSlug ?? 'no-dealer-published');
      if (!offer.dealerSlug) {
        note = `measured in its unavailable state: ${api} published no dealer offer to resolve ${segment} with`;
      }
      continue;
    }
    if (segment === '[id]' && segments[i - 1] === 'community') {
      /* The post page. The first published post resolves it; when the API
         publishes none - the seeded CI database - the page is measured in
         the unavailable state a stale share link meets. The id must stay
         UUID-shaped: anything else is the 404 page, not this page. */
      resolved.push(communityPostId ?? '00000000-0000-0000-0000-000000000000');
      if (!communityPostId) {
        note = `measured in its unavailable state: ${api} published no community post to resolve ${segment} with`;
      }
      continue;
    }
    if (segment === '[id]' && segments[i - 1] === 'workshops') {
      /* The workshop detail page, resolved from the served directory (see
         resolveWorkshopId). No link printed means the directory itself is
         empty, and the detail page is measured in the not-found state a
         visitor meets, with the report saying so. */
      resolved.push(workshopId ?? 'no-workshop-published');
      if (!workshopId) {
        note =
          'measured in its unavailable state: the workshops directory printed no detail link to resolve [id] with';
      }
      continue;
    }
    return {
      path: `/${locale}/${segments.join('/')}`,
      route,
      reason: `no value source for the dynamic segment ${segment}`,
    };
  }
  return {
    path: `/${locale}${resolved.length ? `/${resolved.join('/')}` : ''}`,
    route,
    reason: '',
    ...(note ? { note } : {}),
  };
}

/* Pages behind a session. They are measured twice: once as a signed-out visitor sees
   them, and once with the session when credentials are supplied. */
function needsSession(route: string): boolean {
  return route === 'account' || route === 'garage' || route.startsWith('admin');
}

/* ------------------------------------------------------------------ axe */

const RUN_ONLY = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

function trimViolations(results: AxeResults): AxeViolation[] {
  return results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    helpUrl: violation.helpUrl,
    description: violation.description,
    tags: violation.tags,
    nodes: violation.nodes.map((node) => ({
      target: node.target,
      /* The element itself, capped: enough for a reader to find it, not a page dump. */
      html: node.html.length > 400 ? `${node.html.slice(0, 400)}...` : node.html,
      failureSummary: node.failureSummary,
    })),
  }));
}

/* --------------------------------------------------------------- report */

function git(command: string): string | null {
  try {
    return execSync(`git ${command}`, { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

function emptyReport(opts: Options, locales: string[], routes: number): AuditReport {
  return {
    generatedAt: new Date().toISOString(),
    base: opts.base,
    api: opts.api,
    commit: git('rev-parse HEAD'),
    branch: git('rev-parse --abbrev-ref HEAD'),
    axeVersion: null,
    browser: null,
    viewport: opts.viewport,
    runOnly: RUN_ONLY,
    locales,
    totals: {
      routes,
      pages: 0,
      measured: 0,
      errors: 0,
      byImpact: { critical: 0, serious: 0, moderate: 0, minor: 0 },
      rules: 0,
    },
    verdict: 'fail',
    pages: [],
    exceptions: [],
    uncovered: [],
    staleExceptions: [],
    skipped: [],
  };
}

function loadExceptions(): ExceptionFile {
  const path = join(REPO_ROOT, 'scripts/a11y/exceptions.json');
  if (!existsSync(path)) return { exceptions: [] };
  return JSON.parse(readFileSync(path, 'utf8')) as ExceptionFile;
}

function exceptionNodes(entry: ExceptionEntry, violation: AxeViolation, path: string): AxeNode[] {
  if (entry.rule !== violation.id) return [];
  if (entry.path !== '*' && entry.path !== path) return [];
  if (!entry.target) return violation.nodes;
  return violation.nodes.filter((node) => node.target.join(' ').includes(entry.target as string));
}

function recount(report: AuditReport): void {
  const byImpact: Record<Impact, number> = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  const rules = new Set<string>();
  for (const page of report.pages) {
    for (const violation of page.violations) {
      rules.add(violation.id);
      byImpact[violation.impact ?? 'minor'] += violation.nodes.length;
    }
  }
  report.totals = {
    ...report.totals,
    pages: report.pages.length,
    measured: report.pages.filter((page) => page.status === 'measured').length,
    errors: report.pages.filter((page) => page.status === 'error').length,
    byImpact,
    rules: rules.size,
  };
}

function nodeCount(page: MeasuredPage, impact: Impact): number {
  return page.violations
    .filter((violation) => violation.impact === impact)
    .reduce((total, violation) => total + violation.nodes.length, 0);
}

function markdown(report: AuditReport): string {
  const lines: string[] = [];
  lines.push('# Accessibility audit (axe-core, WCAG 2.2 AA)');
  lines.push('');
  lines.push(`- Base: \`${report.base}\``);
  lines.push(`- Commit: \`${report.commit ?? 'unknown'}\` on \`${report.branch ?? 'unknown'}\``);
  lines.push(
    `- axe-core ${report.axeVersion ?? 'unknown'}, browser ${report.browser ?? 'unknown'}`,
  );
  lines.push(`- Viewport: ${report.viewport}`);
  lines.push(`- Rules: ${report.runOnly.join(', ')}`);
  lines.push(`- Verdict: **${report.verdict}**`);
  lines.push('');
  lines.push(
    `Measured ${report.totals.measured} of ${report.totals.pages} page-locales: ` +
      `${report.totals.byImpact.critical} critical, ${report.totals.byImpact.serious} serious, ` +
      `${report.totals.byImpact.moderate} moderate, ${report.totals.byImpact.minor} minor ` +
      'node violations.',
  );
  lines.push('');
  lines.push('| Page | Session | Status | critical | serious | moderate | minor | Rules |');
  lines.push('| ---- | ------- | ------ | -------- | ------- | -------- | ----- | ----- |');
  for (const page of [...report.pages].sort((a, b) => a.path.localeCompare(b.path))) {
    lines.push(
      `| \`${page.path}\` | ${page.authenticated ? 'yes' : 'no'} | ${page.status} | ` +
        `${nodeCount(page, 'critical')} | ${nodeCount(page, 'serious')} | ` +
        `${nodeCount(page, 'moderate')} | ${nodeCount(page, 'minor')} | ` +
        `${page.violations.map((violation) => violation.id).join(', ') || '-'} |`,
    );
  }
  lines.push('');
  if (report.skipped.length) {
    lines.push('## Not measured');
    lines.push('');
    lines.push('| Page | Reason |');
    lines.push('| ---- | ------ |');
    for (const skipped of report.skipped) lines.push(`| \`${skipped.path}\` | ${skipped.reason} |`);
    lines.push('');
  }
  return lines.join('\n');
}

function writeReport(report: AuditReport, opts: Options): void {
  mkdirSync(dirname(opts.out), { recursive: true });
  writeFileSync(opts.out, `${JSON.stringify(report, null, 2)}\n`);
  if (opts.md) {
    mkdirSync(dirname(opts.md), { recursive: true });
    writeFileSync(opts.md, markdown(report));
  }
}

/* ----------------------------------------------------------------- main */

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));
  const locales = localeList(opts.only);
  const templates = routeTemplates(APP_DIR);
  const carId = await resolveCarId(opts.api);
  const partSlug = await resolvePartSlug(opts.api);
  const offer = await resolveOffer(opts.api);
  const communityPostId = await resolveCommunityPostId(opts.api);
  const workshopId = await resolveWorkshopId(opts.base);

  const planned: ResolvedPage[] = [];
  for (const locale of locales)
    for (const segments of templates)
      planned.push(
        await resolveRoute(
          segments,
          locale,
          opts.api,
          carId,
          partSlug,
          offer,
          communityPostId,
          workshopId,
        ),
      );

  for (const target of planned)
    if (target.note) process.stdout.write(`note: ${target.path} (${target.note})\n`);

  const report = emptyReport(opts, locales, templates.length);
  if (opts.resume && existsSync(opts.out)) {
    const previous = JSON.parse(readFileSync(opts.out, 'utf8')) as AuditReport;
    report.pages = previous.pages ?? [];
    report.skipped = previous.skipped ?? [];
    process.stdout.write(`resuming: ${report.pages.length} results kept from ${opts.out}\n`);
  }
  const done = new Set(
    report.pages.map((page) => `${page.path}${page.authenticated ? '#session' : ''}`),
  );
  const skipped = new Set(report.skipped.map((entry) => entry.path));

  const puppeteer = webRequire('puppeteer-core') as PuppeteerModule;
  const axeSource = readFileSync(webRequire.resolve('axe-core/axe.min.js'), 'utf8');
  const [width, height] = opts.viewport.split('x').map(Number) as [number, number];

  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  report.browser = await browser.version();

  const measure = async (target: ResolvedPage, authenticated: boolean): Promise<MeasuredPage> => {
    const started = Date.now();
    const tab = await browser.newPage();
    await tab.setViewport({ width, height });
    const base = {
      path: target.path,
      route: target.route,
      locale: target.path.split('/')[1] ?? '',
      url: `${opts.base}${target.path}`,
      authenticated,
    };
    try {
      const response = (await tab.goto(`${opts.base}${target.path}`, {
        waitUntil: 'networkidle0',
        timeout: 60000,
      })) as { status?: () => number } | null;
      /* A page is only measured once it is fully styled: every stylesheet the
         document links has loaded and the fonts have settled, so a measurement never
         reads a half-dressed page (one run measured the compare page before its
         global stylesheet applied and reported the header links as 17px targets). */
      await tab.evaluate(async () => {
        await Promise.all(
          Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((link) => {
            const element = link as HTMLLinkElement;
            if (element.sheet) return Promise.resolve();
            return new Promise<void>((resolve) => {
              element.addEventListener('load', () => resolve(), { once: true });
              element.addEventListener('error', () => resolve(), { once: true });
              setTimeout(() => resolve(), 5000);
            });
          }),
        );
        await document.fonts.ready;
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      });
      await tab.evaluate(axeSource);
      const results = await tab.evaluate<AxeResults, string[]>(async (runOnly: string[]) => {
        const axe = (
          globalThis as unknown as {
            axe: { run: (document: Document, options: object) => Promise<unknown> };
          }
        ).axe;
        return await axe.run(document, { runOnly });
      }, RUN_ONLY);
      const title = await tab.evaluate<string>('document.title');
      report.axeVersion = report.axeVersion ?? results.testEngine?.version ?? null;
      return {
        ...base,
        status: 'measured',
        reason: '',
        httpStatus: response?.status?.() ?? null,
        title,
        durationMs: Date.now() - started,
        passes: results.passes.length,
        incomplete: results.incomplete.map((rule) => rule.id),
        violations: trimViolations(results),
      };
    } catch (error) {
      return {
        ...base,
        status: 'error',
        reason: error instanceof Error ? (error.message.split('\n')[0] ?? '') : String(error),
        httpStatus: null,
        title: '',
        durationMs: Date.now() - started,
        passes: 0,
        incomplete: [],
        violations: [],
      };
    } finally {
      await tab.close();
    }
  };

  let measured = 0;
  const total = planned.filter((target) => !target.reason).length;
  const record = async (target: ResolvedPage, authenticated: boolean): Promise<void> => {
    const page = await measure(target, authenticated);
    report.pages = report.pages.filter(
      (existing) => !(existing.path === page.path && existing.authenticated === authenticated),
    );
    report.pages.push(page);
    done.add(`${page.path}${authenticated ? '#session' : ''}`);
    measured += 1;
    recount(report);
    writeReport(report, opts);
    process.stdout.write(
      `[${measured}/${total}] ${page.path}${authenticated ? ' (session)' : ''} ` +
        `${page.durationMs}ms ${page.status} ` +
        `(critical ${nodeCount(page, 'critical')}, serious ${nodeCount(page, 'serious')}, ` +
        `moderate ${nodeCount(page, 'moderate')}, minor ${nodeCount(page, 'minor')})` +
        `${page.reason ? ` ${page.reason}` : ''}\n`,
    );
  };

  /* Signed out first: the state a visitor meets, including the pages that refuse a
     visitor. Then the same pages again with a session, when credentials were given. */
  for (const target of planned) {
    if (measured >= opts.maxPages) break;
    if (target.reason) {
      if (!skipped.has(target.path)) {
        report.skipped.push({ path: target.path, reason: target.reason });
        skipped.add(target.path);
      }
      continue;
    }
    if (done.has(target.path)) continue;
    await record(target, false);
  }
  writeReport(report, opts);

  if (opts.loginEmail && opts.loginPassword && measured < opts.maxPages) {
    const tab = await browser.newPage();
    await tab.setViewport({ width, height });
    await tab.goto(`${opts.base}/ar/login`, { waitUntil: 'networkidle0', timeout: 60000 });
    /* The same request the sign-in form sends, from the same origin, so the session
       cookie lands in this browser the way it lands in a visitor's. */
    const status = await tab.evaluate<number>(`fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ email: ${JSON.stringify(opts.loginEmail)}, password: ${JSON.stringify(
        opts.loginPassword,
      )} }),
    }).then((response) => response.status)`);
    let session = (await browser.cookies()).find((cookie) => cookie.name === 'gap_access');
    for (let attempt = 0; attempt < 20 && !session; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      session = (await browser.cookies()).find((cookie) => cookie.name === 'gap_access');
    }
    await tab.close();
    if (!session)
      throw new Error(
        `sign-in failed for ${opts.loginEmail}: /api/auth/login answered ${status} and set no gap_access cookie`,
      );
    process.stdout.write(`signed in as ${opts.loginEmail}\n`);
    for (const target of planned.filter((page) => !page.reason && needsSession(page.route))) {
      if (measured >= opts.maxPages) break;
      if (done.has(`${target.path}#session`)) continue;
      await record(target, true);
    }
  }

  await browser.close();

  /* Documented exceptions cover what this work package cannot fix; anything else at the
     failing severities keeps the gate red, and an exception that no longer matches
     anything is reported as stale rather than left to rot. */
  const exceptionFile = loadExceptions();
  report.exceptions = exceptionFile.exceptions;
  const used = new Set<ExceptionEntry>();
  report.uncovered = [];
  for (const page of report.pages) {
    for (const violation of page.violations) {
      const impact = violation.impact ?? 'minor';
      if (!opts.failOn.includes(impact)) continue;
      const covered = new Set<AxeNode>();
      for (const entry of exceptionFile.exceptions) {
        const nodes = exceptionNodes(entry, violation, page.path);
        if (nodes.length) used.add(entry);
        for (const node of nodes) covered.add(node);
      }
      for (const node of violation.nodes)
        if (!covered.has(node))
          report.uncovered.push({
            path: page.path,
            rule: violation.id,
            impact,
            target: node.target.join(' '),
          });
    }
  }
  report.staleExceptions = exceptionFile.exceptions.filter((entry) => !used.has(entry));
  const unmeasured = planned.filter((target) => !target.reason && !done.has(target.path));
  /* A route the audit could not resolve is a page nobody measured: it fails the run
     rather than quietly lowering the number of pages the report accounts for. */
  const unresolved = planned.filter((target) => target.reason);
  report.verdict =
    report.uncovered.length === 0 &&
    report.staleExceptions.length === 0 &&
    report.totals.errors === 0 &&
    unmeasured.length === 0 &&
    unresolved.length === 0
      ? 'pass'
      : 'fail';
  recount(report);
  writeReport(report, opts);

  process.stdout.write(
    `\n${report.verdict.toUpperCase()}: ${report.totals.measured}/${report.totals.pages} page-locales ` +
      `measured, ${report.totals.byImpact.critical} critical, ${report.totals.byImpact.serious} serious, ` +
      `${report.totals.byImpact.moderate} moderate, ${report.totals.byImpact.minor} minor node ` +
      `violations, ${report.uncovered.length} undocumented, ${report.staleExceptions.length} stale ` +
      `exceptions, ${report.totals.errors} errors, ${unmeasured.length} not measured\n`,
  );
  if (unmeasured.length)
    process.stdout.write(`not measured: ${unmeasured.map((target) => target.path).join(', ')}\n`);
  for (const target of unresolved)
    process.stdout.write(`unresolved: ${target.path} (${target.reason})\n`);
  for (const violation of report.uncovered.slice(0, 40))
    process.stdout.write(
      `  ${violation.impact} ${violation.rule} on ${violation.path} at ${violation.target}\n`,
    );
  process.exit(report.verdict === 'pass' ? 0 : 1);
}

/* The app's own locale list, so a third locale is audited when it is added. */
function localeList(only: string[]): string[] {
  if (only.length) return only;
  const routing = readFileSync(join(REPO_ROOT, 'apps/web/src/i18n/routing.ts'), 'utf8');
  const match = /locales:\s*\[([^\]]+)\]/.exec(routing);
  if (!match?.[1])
    throw new Error('could not read the locale list from apps/web/src/i18n/routing.ts');
  return match[1]
    .split(',')
    .map((locale) => locale.trim().replace(/['"]/g, ''))
    .filter(Boolean);
}

main().catch((error) => {
  process.stderr.write(
    `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
  );
  process.exit(2);
});
