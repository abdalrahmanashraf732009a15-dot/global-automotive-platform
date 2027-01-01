/**
 * The measurable performance budget (order 044, WP23).
 *
 * A budget is only worth having if something measures it, so this script measures three
 * surfaces and fails on any breach:
 *
 *   1. Static payload — the bytes of every file under the public directories a page can serve
 *      (3D models, images, fonts, HDRI, car photos). Measured from disk, so it runs anywhere,
 *      with or without a build.
 *   2. First-load JavaScript per route — measured by `next build` and judged by
 *      `apps/web/scripts/check-bundle-budget.mjs` against `apps/web/bundle-budget.json`. That
 *      gate owns those numbers and this script runs it, so the two can never disagree.
 *   3. Core Web Vitals — the newest Lighthouse report per URL under docs/evidence/lighthouse,
 *      against the metric thresholds in `apps/web/lighthouse.config.json`.
 *
 * Surfaces 2 and 3 need an artefact (a build log, a Lighthouse run). When the artefact is
 * absent or stale the surface is NOT MEASURED and the gate refuses to pass: a budget that
 * skipped the part that would have failed is not a budget. The one exception is an explicit
 * --allow-partial, for callers whose other jobs measure the missing surfaces themselves
 * (CI's bundle and Lighthouse jobs); the partial verdict then names what it did not measure.
 *
 * Usage:
 *   tsx scripts/ci/performance-budget.ts                          measure what is on disk
 *   tsx scripts/ci/performance-budget.ts --build-log /tmp/web-build.log
 *   tsx scripts/ci/performance-budget.ts --lighthouse-dir docs/evidence/lighthouse --json
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const DEFAULT_BUDGET = join(ROOT, 'apps', 'web', 'performance-budget.json');

interface DirectoryBudget {
  /** The largest single file the directory may hold, in kB. */
  perFileKb: number;
  /** The mean file size in the directory, in kB: a total would have to be raised as the catalogue grows. */
  averageKb: number;
  /** A total ceiling, for a directory whose payload is fixed rather than catalogue data. */
  totalKb?: number;
}

interface Budget {
  directories: Record<string, DirectoryBudget>;
  lighthouse: { config: string };
  bundleBudget: { gate: string; budget: string };
}

interface Row {
  surface: string;
  name: string;
  measured: string;
  limit: string;
  pass: boolean;
  /** `stale` is neither a pass nor a breach: the evidence exists but is too old to count. */
  stale?: boolean;
  note?: string;
}

const args = process.argv.slice(2);
function option(name: string): string | null {
  const index = args.indexOf(name);
  if (index === -1) return null;
  const value = args[index + 1];
  return value && !value.startsWith('--') ? value : null;
}

const json = args.includes('--json');
const allowPartial = args.includes('--allow-partial');
/**
 * A Lighthouse report older than this is not evidence of how the site performs now: the code
 * that produced it has changed since. Such a report is reported as stale and the Core Web
 * Vitals surface is then not measured at all, rather than passed on old numbers.
 */
const MAX_REPORT_AGE_DAYS = 3;
const budgetPath = option('--budget') ?? DEFAULT_BUDGET;
const buildLog = option('--build-log');
const lighthouseDir = option('--lighthouse-dir') ?? join(ROOT, 'docs', 'evidence', 'lighthouse');

function kb(bytes: number): number {
  return Math.round((bytes / 1024) * 10) / 10;
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir).sort()) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

/** Surface 1: the bytes a visitor can be served, measured from disk. */
function measureStatic(budget: Budget): Row[] {
  const rows: Row[] = [];
  for (const [group, limits] of Object.entries(budget.directories)) {
    const dir = join(ROOT, 'apps', 'web', 'public', group);
    if (!existsSync(dir)) {
      rows.push({
        surface: 'static',
        name: group,
        measured: 'missing',
        limit: 'present',
        pass: false,
        note: `apps/web/public/${group} does not exist`,
      });
      continue;
    }
    const files = walk(dir);
    if (files.length === 0) {
      rows.push({
        surface: 'static',
        name: group,
        measured: 'empty',
        limit: 'at least one file',
        pass: false,
      });
      continue;
    }
    const sizes = files.map((file) => statSync(file).size);
    const totalKb = kb(sizes.reduce((sum, size) => sum + size, 0));
    const averageKb = kb((totalKb * 1024) / files.length);
    const largest = sizes.reduce((max, size) => Math.max(max, size), 0);
    rows.push({
      surface: 'static',
      name: `${group} average of ${files.length} file(s)`,
      measured: `${averageKb} kB`,
      limit: `${limits.averageKb} kB`,
      pass: averageKb <= limits.averageKb,
    });
    rows.push({
      surface: 'static',
      name: `${group} largest file`,
      measured: `${kb(largest)} kB`,
      limit: `${limits.perFileKb} kB`,
      pass: kb(largest) <= limits.perFileKb,
    });
    if (typeof limits.totalKb === 'number') {
      rows.push({
        surface: 'static',
        name: `${group} total`,
        measured: `${totalKb} kB`,
        limit: `${limits.totalKb} kB`,
        pass: totalKb <= limits.totalKb,
      });
    }
  }
  return rows;
}

/** Surface 2: first-load JavaScript, judged by the gate that owns the baselines. */
function measureFirstLoadJs(
  budget: Budget,
  logPath: string | null,
): { rows: Row[]; measured: boolean } {
  if (!logPath) return { rows: [], measured: false };
  const gate = join(ROOT, budget.bundleBudget.gate);
  const budgetJson = join(ROOT, budget.bundleBudget.budget);
  const result = spawnSync(process.execPath, [gate, logPath, budgetJson], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  const failing = output
    .split('\n')
    .filter((line) => line.startsWith('FAIL '))
    .map((line) => line.trim());
  const rows: Row[] = [
    {
      surface: 'first-load JS',
      name: relative(ROOT, logPath) || logPath,
      measured: failing.length === 0 ? 'within budget' : `${failing.length} breach(es)`,
      limit: 'bundle-budget.json + allowance',
      pass: result.status === 0,
      note: failing.slice(0, 5).join('; ') || undefined,
    },
  ];
  return { rows, measured: true };
}

interface LighthouseReport {
  finalDisplayedUrl?: string;
  requestedUrl?: string;
  fetchTime?: string;
  audits?: Record<string, { numericValue?: number }>;
  categories?: Record<string, { score?: number }>;
}

/** Surface 3: Core Web Vitals from the newest report per URL. */
function measureLighthouse(
  budget: Budget,
  dir: string,
): {
  rows: Row[];
  measured: boolean;
  staleUrls: number;
} {
  // Absolute so the self-test can point at a configuration of its own.
  const configPath = isAbsolute(budget.lighthouse.config)
    ? budget.lighthouse.config
    : join(ROOT, budget.lighthouse.config);
  if (!existsSync(dir) || !existsSync(configPath))
    return { rows: [], measured: false, staleUrls: 0 };
  const config = JSON.parse(readFileSync(configPath, 'utf8')) as {
    thresholds?: Record<string, number>;
    metricThresholds?: Record<string, number>;
  };
  const metricThresholds = config.metricThresholds ?? {};
  const thresholds = config.thresholds ?? {};

  /* The CI gate decides on the median of a URL's runs, never on one run, so this reads every
   * report it can find under the evidence directory — including the per-run directories — and
   * compares the median. One report is a median of one and is reported as such, which is honest
   * about how thin the evidence behind the number is. The CI gate's own five-run median stays
   * authoritative for a merge decision; this surface is a second reading of the same evidence. */
  const runs = new Map<string, LighthouseReport[]>();
  for (const file of walk(dir)) {
    if (!file.endsWith('.json')) continue;
    let report: LighthouseReport;
    try {
      report = JSON.parse(readFileSync(file, 'utf8')) as LighthouseReport;
    } catch {
      continue;
    }
    const url = report.finalDisplayedUrl ?? report.requestedUrl;
    if (!url || !report.audits) continue;
    const path = new URL(url).pathname;
    runs.set(path, [...(runs.get(path) ?? []), report]);
  }
  if (runs.size === 0) return { rows: [], measured: false, staleUrls: 0 };

  const median = (values: number[]): number | null => {
    const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
    if (sorted.length === 0) return null;
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  };

  const rows: Row[] = [];
  let staleUrls = 0;
  const now = Date.now();
  for (const [path, reports] of [...runs].sort(([a], [b]) => a.localeCompare(b))) {
    const newestFetch = reports
      .map((report) => Date.parse(String(report.fetchTime)))
      .filter((value) => Number.isFinite(value))
      .reduce((max, value) => Math.max(max, value), 0);
    const ageDays = newestFetch === 0 ? null : Math.floor((now - newestFetch) / 86_400_000);
    if (ageDays === null || ageDays > MAX_REPORT_AGE_DAYS) {
      staleUrls += 1;
      rows.push({
        surface: 'lighthouse',
        name: `${path} evidence age`,
        measured: ageDays === null ? 'no fetch time' : `${ageDays} day(s)`,
        limit: `${MAX_REPORT_AGE_DAYS} day(s)`,
        pass: false,
        stale: true,
        note:
          ageDays === null
            ? 'the report carries no fetchTime, so its age cannot be established'
            : `Lighthouse report is ${ageDays} days old (max ${MAX_REPORT_AGE_DAYS})`,
      });
      continue;
    }
    for (const [auditId, limit] of Object.entries(metricThresholds)) {
      const value = median(
        reports.map((report) => report.audits?.[auditId]?.numericValue ?? Number.NaN),
      );
      rows.push({
        surface: 'lighthouse',
        name: `${path} ${auditId} (median of ${reports.length})`,
        measured: value === null ? 'no value' : String(Math.round(value * 100) / 100),
        limit: String(limit),
        pass: value !== null && value <= limit,
      });
    }
    for (const [category, limit] of Object.entries(thresholds)) {
      const value = median(
        reports.map((report) => report.categories?.[category]?.score ?? Number.NaN),
      );
      rows.push({
        surface: 'lighthouse',
        name: `${path} ${category} score (median of ${reports.length})`,
        measured: value === null ? 'no value' : value.toFixed(2),
        limit: String(limit),
        pass: value !== null && value >= limit,
      });
    }
  }
  /* One stale URL is enough to make the surface not measured: a set of readings that mixes a
   * ten-day-old report with a fresh one is not evidence about the site either. The early return
   * above guarantees `rows` is non-empty here, so `every` cannot pass on nothing. */
  const measured = rows.every((row) => row.stale !== true);
  return { rows, measured, staleUrls };
}

/**
 * The verdict for a set of rows. A stale row is neither a breach nor a pass: the evidence exists
 * but is too old to count, so it is kept out of the breaches and reported on its own line.
 */
function judge(rows: Row[]): { breaches: Row[]; stale: Row[] } {
  return {
    breaches: rows.filter((row) => !row.pass && row.stale !== true),
    stale: rows.filter((row) => row.stale === true),
  };
}

/* ---- Self-test: the staleness rule has to hold for the cases it exists for ----
 * A Lighthouse report that nobody refreshed must never be read as a pass, and one stale URL in
 * a directory is enough to leave the whole surface unmeasured. The cases below build their own
 * report files in a temporary directory, so the rule is proven on every run rather than asserted
 * in a comment.
 */
function writeReport(dir: string, path: string, fetchTime: string, tbt: number): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, `${path.replace(/\W/g, '_')}.json`),
    JSON.stringify({
      finalDisplayedUrl: `http://localhost:3000${path}`,
      fetchTime,
      audits: {
        'largest-contentful-paint': { numericValue: 1200 },
        'cumulative-layout-shift': { numericValue: 0.02 },
        'total-blocking-time': { numericValue: tbt },
      },
      categories: {
        performance: { score: 0.95 },
        accessibility: { score: 1 },
        'best-practices': { score: 1 },
        seo: { score: 1 },
      },
    }),
  );
}

function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function selfTest(): boolean {
  const root = mkdtempSync(join(tmpdir(), 'performance-budget-selftest-'));
  const cases: { name: string; ok: boolean }[] = [];
  try {
    const config = join(root, 'lighthouse.config.json');
    writeFileSync(
      config,
      JSON.stringify({
        thresholds: { performance: 0.9, accessibility: 1, 'best-practices': 0.95, seo: 1 },
        metricThresholds: {
          'largest-contentful-paint': 2500,
          'cumulative-layout-shift': 0.1,
          'total-blocking-time': 300,
        },
      }),
    );
    const budget = {
      directories: {},
      lighthouse: { config },
      bundleBudget: { gate: '', budget: '' },
    } as Budget;

    const fresh = join(root, 'fresh');
    writeReport(fresh, '/ar', new Date().toISOString(), 120);
    const freshResult = measureLighthouse(budget, fresh);
    cases.push({
      name: 'a fresh report is measured',
      ok: freshResult.measured === true && freshResult.staleUrls === 0,
    });

    const stale = join(root, 'stale');
    writeReport(stale, '/ar', daysAgo(10), 120);
    const staleResult = measureLighthouse(budget, stale);
    cases.push({
      name: 'all rows stale means the surface is not measured',
      ok: staleResult.measured === false && staleResult.staleUrls === 1,
    });
    cases.push({
      name: 'a stale row is neither a pass nor a breach',
      ok:
        staleResult.rows.filter((row) => row.stale === true && row.pass === false).length ===
          staleResult.rows.length && judge(staleResult.rows).breaches.length === 0,
    });
    cases.push({
      name: 'a stale row names its age',
      ok:
        staleResult.rows.filter(
          (row) => (row.note ?? '') === 'Lighthouse report is 10 days old (max 3)',
        ).length > 0,
    });

    const mixed = join(root, 'mixed');
    writeReport(mixed, '/ar', new Date().toISOString(), 120);
    writeReport(mixed, '/en', daysAgo(10), 120);
    const mixedResult = measureLighthouse(budget, mixed);
    cases.push({
      name: 'one stale URL among fresh ones still leaves the surface unmeasured',
      ok: mixedResult.measured === false && mixedResult.staleUrls === 1,
    });

    cases.push({
      name: 'no report at all is not measured',
      ok: measureLighthouse(budget, join(root, 'empty')).measured === false,
    });

    const failing = cases.filter((testCase) => !testCase.ok);
    for (const testCase of failing) console.error(`SELF-TEST FAILED ${testCase.name}`);
    console.log(
      `self-test: ${cases.length - failing.length}/${cases.length} case(s) behaved as specified`,
    );
    return failing.length === 0;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function main(): number {
  if (args.includes('--self-test')) return selfTest() ? 0 : 1;
  if (!selfTest()) return 1;

  const budget = JSON.parse(readFileSync(budgetPath, 'utf8')) as Budget;
  const staticRows = measureStatic(budget);
  const firstLoad = measureFirstLoadJs(budget, buildLog);
  const lighthouse = measureLighthouse(budget, lighthouseDir);
  const rows = [...staticRows, ...firstLoad.rows, ...lighthouse.rows];

  const { breaches, stale } = judge(rows);
  const measuredSurfaces = [
    staticRows.length > 0 ? 'static payload' : null,
    firstLoad.measured ? 'first-load JS' : null,
    lighthouse.measured ? 'Core Web Vitals' : null,
  ].filter((surface): surface is string => surface !== null);

  if (json) {
    console.log(
      JSON.stringify(
        {
          budget: relative(ROOT, budgetPath),
          measured: measuredSurfaces,
          notMeasured: [
            firstLoad.measured ? null : 'first-load JS (no --build-log given)',
            lighthouse.measured
              ? null
              : lighthouse.staleUrls > 0
                ? `Core Web Vitals (stale evidence: ${stale[0]?.note ?? 'reports are too old'})`
                : 'Core Web Vitals (no Lighthouse report in the evidence directory)',
          ].filter((entry): entry is string => entry !== null),
          rows,
          breaches: breaches.length,
          stale: stale.map((row) => row.note ?? row.name),
        },
        null,
        2,
      ),
    );
  } else {
    console.log('performance budget: static payload, first-load JS and Core Web Vitals');
    console.log('');
    const width = Math.max(...rows.map((row) => `${row.surface} ${row.name}`.length));
    for (const row of rows) {
      const label = `${row.surface} ${row.name}`.padEnd(width);
      const verdict = row.stale === true ? 'STALE' : row.pass ? 'PASS ' : 'FAIL ';
      console.log(`${verdict} ${label} ${row.measured.padStart(12)}  limit ${row.limit}`);
      if (row.stale === true && row.note) console.log(`     ${row.note}`);
      else if (!row.pass && row.note) console.log(`     ${row.note}`);
    }
    console.log('');
    console.log(`measured: ${measuredSurfaces.join(', ') || 'nothing'}`);
    if (!firstLoad.measured)
      console.log('not measured: first-load JS (pass --build-log <next build output>)');
    if (!lighthouse.measured) {
      console.log(
        lighthouse.staleUrls > 0
          ? `not measured: Core Web Vitals (stale evidence: ${stale[0]?.note ?? 'reports are too old'})`
          : 'not measured: Core Web Vitals (no report in docs/evidence/lighthouse)',
      );
    }
    console.log(`budget file: ${relative(ROOT, budgetPath)}`);
  }

  if (measuredSurfaces.length === 0) {
    console.error('\nperformance budget: nothing could be measured, which is not a pass');
    return 1;
  }
  if (measuredSurfaces.length < 3 && !allowPartial) {
    console.error(
      '\nperformance budget: not every surface was measured, which is not a pass ' +
        '(pass --allow-partial only when another gate measures the missing surfaces)',
    );
    return 1;
  }
  if (breaches.length > 0) {
    if (!json) console.error(`\nperformance budget: ${breaches.length} breach(es)`);
    return 1;
  }
  if (!json)
    console.log(
      measuredSurfaces.length < 3
        ? '\nperformance budget: PARTIAL (--allow-partial): every measured surface is within its ceiling; the surfaces named above were not measured here'
        : '\nperformance budget: every measured surface is within its ceiling',
    );
  return 0;
}

process.exitCode = main();
