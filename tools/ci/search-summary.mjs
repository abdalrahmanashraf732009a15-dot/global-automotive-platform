#!/usr/bin/env node
/**
 * Build the one redacted summary a failed Chromium search test may publish.
 *
 * The inputs stay on the runner: the web server's own stdout, the three-field file the
 * failing test wrote, and Playwright's JSON report. The output holds allowlisted fields
 * only - a request name, its duration, its outcome, how many rows came back, and the
 * page's final state and reason. Never a url, a query, a header, a cookie, a token, a
 * line of the application's text, and never the request id that tied the records
 * together: that link stays on the runner.
 *
 * The page line is the seal. Everything kept here was written before it; a record for the
 * same id that arrives after it is an answer the page never saw, and it is ignored rather
 * than folded into the snapshot.
 *
 * Every check fails closed: an unknown field, a wrong type, a value outside its enum, an
 * answered request with no count, an unsettled request with one, a missing record, or a
 * disagreement with the test's own file - all mean "publish nothing" and a non-zero exit.
 *
 * The report is the proof that this visit is the one worth describing: Playwright's own JSON
 * must show that the pinned test ran in the Chromium project and failed. A link file on its
 * own proves nothing - any catch block can write one.
 */
import { readFileSync, writeFileSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';

const PREFIX = '[search-trace]';
const V = 1;
const RID = /^[0-9a-f]{8}$/;
const OUTCOME = ['ok', 'error', 'timeout', 'pending'];
const UNSETTLED = ['error', 'timeout', 'pending'];
const STATE = ['ready', 'empty', 'unavailable'];
const REASON = ['timeout', 'error'];
const KEYS = {
  facets: ['v', 'rid', 'name', 'ms', 'outcome', 'items', 'status'],
  vehicles: ['v', 'rid', 'name', 'ms', 'outcome', 'items', 'status'],
  page: ['v', 'rid', 'name', 'state', 'reason', 'total', 'items'],
};
const LINK_KEYS = ['rid', 'state', 'reason'];
/** The one test this summary may describe. Pinned here, never read out of the report. */
const TEST_FILE = 'search.spec.ts';
const TEST_PROJECT = 'chromium';
const TEST_TITLE = 'a second make returns its own count, not the first one';
/** Playwright marks a failing test `unexpected`; its last result carries one of these. */
const FAILED_RESULTS = ['failed'];

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
};
const fail = (code, message) => {
  process.stderr.write(`${message}\n`);
  process.exit(code);
};
const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

/** One log record, checked against its own allowlist. Returns the problem, or null. */
function check(record) {
  if (typeof record !== 'object' || record === null || Array.isArray(record))
    return 'not an object';
  const keys = KEYS[record.name];
  if (!keys) return 'unknown record name';
  const extra = Object.keys(record).filter((k) => !keys.includes(k));
  if (extra.length) return `unknown field: ${extra.join(',')}`;
  const missing = keys.filter((k) => !(k in record));
  if (missing.length) return `missing field: ${missing.join(',')}`;
  if (record.v !== V) return 'bad version';
  if (typeof record.rid !== 'string' || !RID.test(record.rid)) return 'bad rid';
  if (!(record.items === null || isInt(record.items, 0, 100_000))) return 'bad items';
  if (record.name === 'page') {
    if (!STATE.includes(record.state)) return 'bad state';
    if (!isInt(record.total, 0, 100_000)) return 'bad total';
    const allowed = record.state === 'unavailable' ? REASON : [null];
    if (!allowed.includes(record.reason)) return 'reason does not match state';
    return null;
  }
  if (!isInt(record.ms, 0, 60_000)) return 'bad ms';
  if (!OUTCOME.includes(record.outcome)) return 'bad outcome';
  /* The status is the one the API actually sent, or null when no answer was confirmed.
     It is never defaulted: an unanswered request carries no number, and an answered one
     carries the number it answered with, even when the body then failed to parse. */
  if (!(record.status === null || isInt(record.status, 100, 599))) return 'bad status';
  if ((record.outcome === 'pending' || record.outcome === 'timeout') && record.status !== null) {
    return 'an unanswered request carries a status';
  }
  if (record.outcome === 'ok' && !isInt(record.status, 200, 299)) {
    return 'an answered request has no 2xx status';
  }
  if (UNSETTLED.includes(record.outcome) && record.items !== null) {
    return 'an unsettled request carries a count';
  }
  if (record.outcome === 'ok' && record.items === null) {
    return 'an answered request carries no count';
  }
  return null;
}

const reportPath = arg('playwright-json', '/tmp/playwright-chromium.json');
const webLog = arg('web-log', '/tmp/web.log');
const linkPath = arg('test-output', '/tmp/search-trace-link.json');
const outDir = arg('out-dir', '/tmp/ci-search-summary');
const OUT_NAME = 'search-summary.json';

/** Every spec in the report, at any suite depth, with the file it came from. */
function collect(suites, file, out = []) {
  for (const suite of suites ?? []) {
    const here = typeof suite.file === 'string' ? suite.file : file;
    for (const spec of suite.specs ?? []) out.push({ spec, file: spec.file ?? here });
    collect(suite.suites, here, out);
  }
  return out;
}

/* 1. Playwright's own report: the pinned test, in Chromium, failed. */
let report;
try {
  report = JSON.parse(readFileSync(reportPath, 'utf8'));
} catch {
  fail(7, 'the playwright report is missing or unreadable');
}
const found = collect(report.suites, null).filter(
  ({ spec, file }) =>
    typeof file === 'string' && basename(file) === TEST_FILE && spec.title === TEST_TITLE,
);
if (found.length !== 1) fail(7, `expected one ${TEST_TITLE} in the report, found ${found.length}`);
const runs = (found[0].spec.tests ?? []).filter((test) => test.projectName === TEST_PROJECT);
if (runs.length !== 1)
  fail(7, `expected one ${TEST_PROJECT} run of that test, found ${runs.length}`);
const [run] = runs;
if (run.status !== 'unexpected')
  fail(7, `that ${TEST_PROJECT} run is ${run.status}, not a failure`);
const lastResult = (run.results ?? []).at(-1);
if (!lastResult || !FAILED_RESULTS.includes(lastResult.status))
  fail(7, 'that run carries no failed result');

/* 2. What the failing visit itself reported. */
let link;
try {
  link = JSON.parse(readFileSync(linkPath, 'utf8'));
} catch {
  fail(2, 'the test wrote no link file: nothing to publish');
}
if (typeof link !== 'object' || link === null || Array.isArray(link)) {
  fail(3, 'the link is not an object');
}
const linkExtra = Object.keys(link).filter((k) => !LINK_KEYS.includes(k));
if (linkExtra.length || LINK_KEYS.some((k) => !(k in link)))
  fail(3, 'the link is not the agreed shape');
if (typeof link.rid !== 'string' || !RID.test(link.rid))
  fail(3, 'the link has no valid request id');
if (!STATE.includes(link.state)) fail(3, 'the link has no valid state');
if (!(link.reason === null || REASON.includes(link.reason)))
  fail(3, 'the link reason is not allowed');

/* 3. The page's own lines, each checked before it is kept. */
let lines;
try {
  lines = readFileSync(webLog, 'utf8').split('\n');
} catch {
  fail(6, 'the web log is unreadable');
}
const records = [];
for (const line of lines) {
  const at = line.indexOf(PREFIX);
  if (at === -1) continue;
  let record;
  try {
    record = JSON.parse(line.slice(at + PREFIX.length).trim());
  } catch {
    fail(5, 'a search-trace line is not JSON');
  }
  const problem = check(record);
  if (problem) fail(5, `a search-trace record was rejected: ${problem}`);
  records.push(record);
}

/* 4. This visit's records, sealed by exactly one page line. A second page line for the
 * same id is a disagreement, not something to resolve by taking the first. */
const mine = records.filter((r) => r.rid === link.rid);
const pages = mine.filter((r) => r.name === 'page');
if (pages.length === 0) fail(4, 'no page line for that visit');
if (pages.length > 1) fail(4, `expected one page line for that visit, found ${pages.length}`);
const page = pages[0];
const sealed = mine.slice(0, mine.indexOf(page));
if (page.state !== link.state) fail(4, 'the page line disagrees with the test');
if (link.reason !== null && page.reason !== link.reason)
  fail(4, 'the page reason disagrees with the test');
const facets = sealed.filter((r) => r.name === 'facets');
const vehicles = sealed.filter((r) => r.name === 'vehicles');
if (facets.length !== 1)
  fail(4, `expected one facets line before the page line, found ${facets.length}`);
if (vehicles.length !== 1)
  fail(4, `expected one vehicles line before the page line, found ${vehicles.length}`);
/* A snapshot is only honest when the page was cut off by its own budget. Any other page
 * state means the request was still open for some other reason, and that is a refusal. */
const snapshots = sealed.filter((r) => r.outcome === 'pending');
if (snapshots.length && !(page.state === 'unavailable' && page.reason === 'timeout'))
  fail(4, 'an unsettled request was snapshotted by a page that was not cut off by the budget');

/* 5. No request id in the published file: the link stays on the runner. */
const summary = {
  v: V,
  requests: [...facets, ...vehicles].map(({ name, ms, outcome, items, status }) => ({
    name,
    ms,
    outcome,
    items,
    status,
  })),
  page: { state: page.state, reason: page.reason, total: page.total, items: page.items },
};
/* 6. One final file, written whole: a partial write can never be left behind for the
 * upload to pick up, and a failure clears its own temporary file. */
const target = join(outDir, OUT_NAME);
const temp = `${target}.tmp`;
try {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(temp, `${JSON.stringify(summary, null, 2)}\n`, { flag: 'w' });
  renameSync(temp, target);
} catch {
  try {
    rmSync(temp, { force: true });
  } catch {
    /* nothing was written, or the directory itself is gone */
  }
  fail(8, 'the summary could not be written');
}
process.stderr.write('search summary written\n');
