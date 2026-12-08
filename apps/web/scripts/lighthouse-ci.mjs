// Lighthouse CI gate: runs each URL five times, takes the median per category and
// per Core Web Vital, and fails if any median misses the thresholds in
// lighthouse.config.json. Separately, and independently of the median, at least
// four of the five readings must meet the threshold for every gated measurement.
//
// Every reading counts. There is no warm-up pass, no discarded reading and no
// retry: the five readings per URL include the first one, and a reading that fails
// is recorded as a failure, not replaced by another pass.
//
// Every reading also gets its own browser. The gate used to open one Chrome and
// run all the readings inside it, so only the first pass of the first URL met a
// browser that had just started: the rest ran in renderer and GPU processes that
// had been up for minutes, and the same page measured 424 ms in one reading and
// 2867 ms in another with nothing changed between them. Each reading now starts a
// Chrome process with a new empty profile and kills it before the next reading
// starts, so the five readings of a URL are five browsers in the same condition
// instead of one warm browser and four warm-ups.
//
// What a fresh process and an empty profile isolate, and what they do not, is
// listed in chrome-session.mjs (ISOLATED and NOT_ISOLATED) and written into the
// job summary next to the numbers. A reading is a fresh browser, not a fully cold
// visit: the server, the operating system page cache, the resolver, the network
// path and the machine are shared by every reading, and nothing here describes the
// result as a cold-visit measurement.
//
// The rule this file follows, stated once: the measurement starts from the first
// reading, no warm-up mechanism may exclude it, and no reading is ever removed to
// improve the result. A warm-visit experiment is a different question and must not
// feed this verdict.
//
// The category score is a weighted composite, so a bad LCP can hide behind a good
// TBT; the metric thresholds gate what a visitor actually feels.
// Usage: node scripts/lighthouse-ci.mjs [path/to/lighthouse.config.json]
// Chrome flags below run WebGL through SwiftShader (software), so /studio scores
// stay labelled EMULATED and are not a production performance claim.
import lighthouse from 'lighthouse';
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { formatMetric, metricUnit } from './lighthouse-format.mjs';
import { measureUrl } from './run-measure.mjs';
import {
  CHROME_FLAGS,
  DEFAULT_CHROME_PATH,
  ISOLATED,
  NOT_ISOLATED,
  defaultProfileRoot,
  independenceProblems,
} from './chrome-session.mjs';
import {
  REQUIRED_PASSING,
  RUNS_PER_URL,
  buildRecord,
  renderSummaryMarkdown,
} from './run-stats.mjs';

const configPath =
  process.argv[2] ?? new URL('../lighthouse.config.json', import.meta.url).pathname;
const cfg = JSON.parse(readFileSync(configPath, 'utf8'));
const chromePath = process.env.CHROME_PATH ?? DEFAULT_CHROME_PATH;
const runs = cfg.runs ?? RUNS_PER_URL;

// The browser that produced the numbers, recorded so a reviewer can compare runs.
// A value that cannot be read is recorded as null, never guessed.
function chromeVersion() {
  try {
    const out = spawnSync(chromePath, ['--version'], { encoding: 'utf8' });
    return out.status === 0 ? out.stdout.trim() : null;
  } catch {
    return null;
  }
}

// The commit the working tree is actually at. GITHUB_SHA is what the workflow was
// asked to build, and on a pull_request run that is the merge commit; the tree the
// reports describe is the one HEAD points at. Both are recorded, per reading as
// well as at the top of the artifact, so a report is tied to the commit it came
// from and a disagreement between the two is visible instead of assumed away.
function checkedOutSha() {
  try {
    const out = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
    const sha = out.status === 0 ? out.stdout.trim() : '';
    return sha.length === 40 ? sha : null;
  } catch {
    return null;
  }
}

const profileRoot = defaultProfileRoot();
const treeSha = checkedOutSha();

// Resolve ":first-vehicle" to the first seeded vehicle id from the running API,
// so CI never hardcodes a UUID.
const apiBase = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const vehicles = await (await fetch(`${apiBase}/vehicles`)).json();
const firstId = vehicles.items?.[0]?.id;
if (!firstId) throw new Error(`no vehicles returned by ${apiBase}/vehicles`);
cfg.urls = cfg.urls.map((u) => u.replace(':first-vehicle', firstId));
console.log(`Car detail target: vehicle ${firstId}`);

const reportDir = new URL(`../../../${cfg.reportDir}/`, import.meta.url).pathname;
mkdirSync(reportDir, { recursive: true });
// A report left over from an earlier run used to ride along in the CI artifact
// and read as if this run had measured it. The directory is emptied first, so
// every lh_*.json in the artifact was produced by the run that uploaded it.
for (const f of readdirSync(reportDir)) {
  if (/^lh_.*\.json$/.test(f) || f === 'gate-summary.json') unlinkSync(join(reportDir, f));
}
// One set of options for every reading, so the five readings are the same
// measurement repeated and can be compared with each other. The port is the one
// this reading's own browser reported, added per reading in run-measure.mjs.
const lighthouseOptions = {
  output: 'json',
  formFactor: 'mobile',
  screenEmulation: { mobile: true },
  onlyCategories: Object.keys(cfg.thresholds),
  logLevel: 'error',
};
const metricIds = Object.keys(cfg.metricThresholds ?? {});

// Every gated measurement of every URL, with every reading that led to its
// verdict. The same object is written to gate-summary.json in the artifact and
// rendered into the job summary, so the log, the summary and the artifact cannot
// disagree about a number, and a reviewer can recompute every median from what
// was uploaded. The `readings` list under each URL is the other half of that
// record: which browser, which process and which profile produced each reading.
const gate = {
  policy: {
    runsPerUrl: runs,
    requiredPassing: REQUIRED_PASSING,
    discardedReadings: 0,
    warmupRuns: 0,
    thresholds: cfg.thresholds,
    metricThresholds: cfg.metricThresholds ?? {},
  },
  measurement: {
    browserPerReading: true,
    profilePerReading: true,
    coldVisit: false,
    statement:
      'Every reading starts its own Chrome process with a new, empty profile, and the process is killed and the profile deleted before the next reading starts. The reading is a fresh browser, not a fully cold visit.',
    chromePath,
    chromeFlags: CHROME_FLAGS,
    profileRoot,
    readingsPlanned: null,
    readingsMeasured: null,
    browsersLaunched: 0,
    distinctPids: 0,
    distinctProfiles: 0,
    independence: 'not checked',
    problems: [],
    isolated: ISOLATED,
    notIsolated: NOT_ISOLATED,
  },
  commit: {
    // The SHA the workflow checked out. On a pull_request run that is the merge
    // commit GitHub built, not the pull request's head, so both are recorded.
    sha: process.env.GITHUB_SHA ?? null,
    headSha: process.env.PR_HEAD_SHA || null,
    // The tree the reports actually describe, read from the checkout itself.
    checkedOutSha: treeSha,
    matchesCheckout: treeSha && process.env.GITHUB_SHA ? treeSha === process.env.GITHUB_SHA : null,
    ref: process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME || null,
    runId: process.env.GITHUB_RUN_ID ?? null,
    runAttempt: process.env.GITHUB_RUN_ATTEMPT ?? null,
    workflow: process.env.GITHUB_WORKFLOW ?? null,
    job: process.env.GITHUB_JOB ?? null,
  },
  measuredAt: new Date().toISOString(),
  environment: {
    node: process.version,
    platform: `${process.platform}-${process.arch}`,
    chrome: chromeVersion(),
    lighthouse: null,
    userAgent: null,
    benchmarkIndex: null,
    runner: process.env.RUNNER_NAME ?? null,
  },
  failed: false,
  urls: [],
};

// One reading's own numbers, for the per-reading table in the summary. A reading
// that produced no report has no result and is shown as such.
function readingResult(lhr) {
  if (!lhr) return null;
  const result = {};
  for (const [cat, limit] of Object.entries(cfg.thresholds)) {
    const score = lhr.categories?.[cat]?.score;
    result[cat] = { value: typeof score === 'number' ? score : null, limit, direction: 'atLeast' };
  }
  for (const [id, limit] of Object.entries(cfg.metricThresholds ?? {})) {
    const value = lhr.audits?.[id]?.numericValue;
    result[id] = { value: typeof value === 'number' ? value : null, limit, direction: 'atMost' };
  }
  return result;
}

let readingsDone = 0;
for (const path of cfg.urls) {
  const url = cfg.baseUrl.replace(/\/$/, '') + path;
  // Reading 1 is a measured reading: nothing is run before it, nothing is thrown
  // away after it, and no reading is repeated because its number was not liked.
  // It is also not the only reading that gets a fresh browser: every one does.
  const { lhrs, files, readings } = await measureUrl({
    path,
    url,
    runs,
    lighthouse,
    options: lighthouseOptions,
    reportDir,
    chrome: { chromePath, flags: CHROME_FLAGS, profileRoot },
    browserOffset: readingsDone,
    sha: treeSha ?? gate.commit.sha,
    log: (reading) => {
      const b = reading.browser ?? {};
      const where = b.pid
        ? `browser ${b.index} (pid ${b.pid}, profile ${b.profileDir})`
        : 'no browser';
      const outcome = reading.ok
        ? `${reading.reportFile} in ${reading.durationMs} ms`
        : `FAILED: ${reading.error}`;
      console.log(`${path} reading ${reading.run} of ${runs} in ${where} -> ${outcome}`);
    },
  });
  readingsDone += readings.length;
  if (gate.environment.lighthouse === null) {
    const first = lhrs.find((l) => l);
    if (first) {
      gate.environment.lighthouse = first.lighthouseVersion ?? null;
      gate.environment.userAgent = first.userAgent ?? null;
      gate.environment.benchmarkIndex = first.environment?.benchmarkIndex ?? null;
    }
  }
  const metrics = metricIds.map((id) =>
    buildRecord({
      id,
      values: lhrs.map((l) => {
        const a = l?.audits?.[id];
        return typeof a?.numericValue === 'number' ? a.numericValue : null;
      }),
      limit: cfg.metricThresholds[id],
      runs,
    }),
  );
  const categories = Object.entries(cfg.thresholds).map(([cat, limit]) =>
    buildRecord({
      id: cat,
      values: lhrs.map((l) => l?.categories?.[cat]?.score ?? null),
      limit,
      direction: 'atLeast',
      runs,
    }),
  );
  for (const rec of [...metrics, ...categories]) {
    if (!rec.pass) gate.failed = true;
    const unit = rec.direction === 'atMost' ? metricUnit(rec.id) : '';
    const shown = rec.readings
      .map((r) =>
        r.value === null
          ? `run ${r.run}=no value`
          : `${rec.direction === 'atMost' ? formatMetric(rec.id, r.value) + unit : r.value.toFixed(2)}`,
      )
      .join(', ');
    const med =
      rec.median === null
        ? 'no median (incomplete)'
        : rec.direction === 'atMost'
          ? `${formatMetric(rec.id, rec.median)}${unit}`
          : rec.median.toFixed(2);
    console.log(
      `${path} ${rec.id}: readings [${shown}]; median ${med} (limit ${rec.limit}${unit}); ${rec.passing} of ${rec.totalRuns} meet the threshold; ${rec.pass ? 'PASS' : 'FAIL'}`,
    );
  }
  const bad = new Map();
  for (const l of lhrs) {
    for (const a of Object.values(l?.audits ?? {})) {
      if (a.score !== null && a.score < 1 && a.scoreDisplayMode !== 'informative') {
        bad.set(a.id, `${a.id} (${a.score}) ${a.displayValue ?? ''}`);
      }
    }
  }
  if (bad.size) {
    console.log(
      `${path} audits below 1 in at least one of the five readings: ${[...bad.values()].join(' | ')}`,
    );
  }
  gate.urls.push({
    url: path,
    reports: files,
    readings: readings.map((r, i) => ({
      ...r,
      benchmarkIndex: lhrs[i]?.environment?.benchmarkIndex ?? null,
      result: readingResult(lhrs[i]),
    })),
    metrics,
    categories,
  });
}

// The isolation is checked, not assumed. Two readings with the same pid or the
// same profile did not get their own browser, and a measurement that did not
// isolate what it claims to isolate is not one to take a verdict from.
const browsers = gate.urls.flatMap((u) => u.readings.map((r) => r.browser).filter(Boolean));
gate.measurement.readingsPlanned = cfg.urls.length * runs;
gate.measurement.readingsMeasured = gate.urls.flatMap((u) => u.readings).filter((r) => r.ok).length;
gate.measurement.browsersLaunched = browsers.length;
gate.measurement.distinctPids = new Set(browsers.map((b) => b.pid)).size;
gate.measurement.distinctProfiles = new Set(browsers.map((b) => b.profileDir)).size;
gate.measurement.problems = independenceProblems(browsers);
gate.measurement.independence = gate.measurement.problems.length ? 'failed' : 'ok';
if (gate.measurement.problems.length) {
  gate.failed = true;
  for (const problem of gate.measurement.problems) console.log(`ISOLATION FAILURE: ${problem}`);
}
console.log(
  `Browsers: ${gate.measurement.browsersLaunched} launched, ${gate.measurement.distinctPids} distinct pids, ${gate.measurement.distinctProfiles} distinct profiles, independence ${gate.measurement.independence}`,
);
if (gate.commit.matchesCheckout === false) {
  console.log(
    `WARNING: the tree that was measured (${gate.commit.checkedOutSha}) is not the SHA the workflow reports (${gate.commit.sha}); the reports are tied to the checked-out tree.`,
  );
}

const markdown = renderSummaryMarkdown({ ...gate, ...gate.policy });
console.log(`\n${markdown}`);
writeFileSync(join(reportDir, 'gate-summary.json'), JSON.stringify(gate, null, 2));
// The job summary is where a reviewer reads the result, and it is written from
// the same records as the artifact.
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}
process.exit(gate.failed ? 1 : 0);
