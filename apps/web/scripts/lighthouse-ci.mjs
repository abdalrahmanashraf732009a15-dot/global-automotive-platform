// Lighthouse CI gate: runs each URL five times, takes the median per category and
// per Core Web Vital, and fails if any median misses the thresholds in
// lighthouse.config.json. Separately, and independently of the median, at least
// four of the five readings must meet the threshold for every gated measurement.
//
// Every run counts. There is no warm-up pass, no discarded reading and no retry:
// the five runs per URL include the first one, and that first run is a first visit
// to the page, with a cold browser, a route the server compiles on that request
// and a profile that has not settled. The gate therefore measures the first-visit
// experience instead of conditioning it away, and a regression that only a
// first-time visitor sees is a regression this gate can fail on.
//
// The rule this file follows, stated once: the primary measurement starts from
// the first visit, no warm-up mechanism may exclude it, and no reading is ever
// removed to improve the result. A warm-visit experiment is a different question
// and must not feed this verdict.
//
// The category score is a weighted composite, so a bad LCP can hide behind a
// good TBT; the metric thresholds gate what a visitor actually feels.
// Usage: node scripts/lighthouse-ci.mjs [path/to/lighthouse.config.json]
// Chrome flags below run WebGL through SwiftShader (software), so /studio
// scores stay labelled EMULATED and are not a production performance claim.
import lighthouse from 'lighthouse';
import { spawn, spawnSync } from 'node:child_process';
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
  REQUIRED_PASSING,
  RUNS_PER_URL,
  buildRecord,
  renderSummaryMarkdown,
} from './run-stats.mjs';

const configPath =
  process.argv[2] ?? new URL('../lighthouse.config.json', import.meta.url).pathname;
const cfg = JSON.parse(readFileSync(configPath, 'utf8'));
const chromePath = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';
const runs = cfg.runs ?? RUNS_PER_URL;

async function launchChrome() {
  const proc = spawn(chromePath, [
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--remote-debugging-port=0',
    'about:blank',
  ]);
  const port = await new Promise((resolve, reject) => {
    let buf = '';
    proc.stderr.on('data', (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on ws:\/\/\S+:(\d+)\//);
      if (m) resolve(Number(m[1]));
    });
    proc.on('exit', () => reject(new Error('chrome exited before DevTools was ready')));
    setTimeout(() => reject(new Error('chrome DevTools port timeout')), 30000);
  });
  return { proc, port };
}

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

// Resolve ":first-vehicle" to the first seeded vehicle id from the running API,
// so CI never hardcodes a UUID.
const apiBase = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const vehicles = await (await fetch(`${apiBase}/vehicles`)).json();
const firstId = vehicles.items?.[0]?.id;
if (!firstId) throw new Error(`no vehicles returned by ${apiBase}/vehicles`);
cfg.urls = cfg.urls.map((u) => u.replace(':first-vehicle', firstId));
console.log(`Car detail target: vehicle ${firstId}`);

const { proc, port } = await launchChrome();
const reportDir = new URL(`../../../${cfg.reportDir}/`, import.meta.url).pathname;
mkdirSync(reportDir, { recursive: true });
// A report left over from an earlier run used to ride along in the CI artifact
// and read as if this run had measured it. The directory is emptied first, so
// every lh_*.json in the artifact was produced by the run that uploaded it.
for (const f of readdirSync(reportDir)) {
  if (/^lh_.*\.json$/.test(f) || f === 'gate-summary.json') unlinkSync(join(reportDir, f));
}
// One set of options for every run, so the five readings are the same
// measurement repeated and can be compared with each other.
const lighthouseOptions = {
  port,
  output: 'json',
  formFactor: 'mobile',
  screenEmulation: { mobile: true },
  onlyCategories: Object.keys(cfg.thresholds),
  logLevel: 'error',
};
// Every gated measurement of every URL, with every reading that led to its
// verdict. The same object is written to gate-summary.json in the artifact and
// rendered into the job summary, so the log, the summary and the artifact cannot
// disagree about a number, and a reviewer can recompute every median from what
// was uploaded.
const gate = {
  policy: {
    runsPerUrl: runs,
    requiredPassing: REQUIRED_PASSING,
    discardedReadings: 0,
    warmupRuns: 0,
    thresholds: cfg.thresholds,
    metricThresholds: cfg.metricThresholds ?? {},
    scoreExemptions: cfg.scoreExemptions ?? [],
  },
  commit: {
    // The SHA the workflow checked out. On a pull_request run that is the merge
    // commit GitHub built, not the pull request's head, so both are recorded.
    sha: process.env.GITHUB_SHA ?? null,
    headSha: process.env.PR_HEAD_SHA || null,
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
/* A declared exemption, and the only way an audit stops counting.
 *
 * lighthouse.config.json may name a category and, for named URLs only, the audit
 * ids that are scored out of that category. The reason travels with the entry and
 * is printed in the run log and written into gate-summary.json, so a reader sees
 * the exception next to the number it produced instead of finding it in the code.
 *
 * The recomputation is the same weighted mean Lighthouse uses: audits with no
 * numeric score (not applicable on this page) are left out of the denominator
 * rather than counted as zero, so removing one audit cannot inflate the rest.
 */
function exemptAuditsFor(path, category, config) {
  return (config.scoreExemptions ?? [])
    .filter((e) => e.category === category && (e.urls ?? []).includes(path))
    .flatMap((e) => e.audits ?? []);
}

function categoryScore(lhr, category, exempt) {
  const cat = lhr?.categories?.[category];
  if (!cat) return null;
  if (!exempt.length) return cat.score ?? null;
  const refs = (cat.auditRefs ?? []).filter((r) => {
    const audit = lhr.audits?.[r.id];
    return !exempt.includes(r.id) && r.weight > 0 && typeof audit?.score === 'number';
  });
  const total = refs.reduce((sum, r) => sum + r.weight, 0);
  if (total === 0) return cat.score ?? null;
  const earned = refs.reduce((sum, r) => sum + r.weight * lhr.audits[r.id].score, 0);
  return earned / total;
}

const metricIds = Object.keys(cfg.metricThresholds ?? {});
try {
  for (const path of cfg.urls) {
    const url = cfg.baseUrl.replace(/\/$/, '') + path;
    // Run 1 is the first visit: nothing is run before it, nothing is thrown away
    // after it, and no pass is repeated because its reading was not liked.
    const { lhrs, files } = await measureUrl({
      path,
      url,
      runs,
      lighthouse,
      options: lighthouseOptions,
      reportDir,
    });
    if (gate.environment.lighthouse === null) {
      gate.environment.lighthouse = lhrs[0].lighthouseVersion ?? null;
      gate.environment.userAgent = lhrs[0].userAgent ?? null;
      gate.environment.benchmarkIndex = lhrs[0].environment?.benchmarkIndex ?? null;
    }
    const metrics = metricIds.map((id) =>
      buildRecord({
        id,
        values: lhrs.map((l) => {
          const a = l.audits?.[id];
          return typeof a?.numericValue === 'number' ? a.numericValue : null;
        }),
        limit: cfg.metricThresholds[id],
        runs,
      }),
    );
    const categories = Object.entries(cfg.thresholds).map(([cat, limit]) => {
      const exempt = exemptAuditsFor(path, cat, cfg);
      if (exempt.length) {
        const rule = (cfg.scoreExemptions ?? []).find(
          (e) => e.category === cat && e.urls.includes(path),
        );
        console.log(
          `${path} ${cat}: scored without ${exempt.join(', ')} - declared exemption, not a measurement: ${rule?.reason ?? ''}`,
        );
      }
      return buildRecord({
        id: cat,
        values: lhrs.map((l) => categoryScore(l, cat, exempt)),
        limit,
        direction: 'atLeast',
        runs,
      });
    });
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
      for (const a of Object.values(l.audits ?? {})) {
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
    gate.urls.push({ url: path, reports: files, metrics, categories });
  }
} finally {
  proc.kill('SIGKILL');
}
const markdown = renderSummaryMarkdown(gate);
console.log(`\n${markdown}`);
writeFileSync(join(reportDir, 'gate-summary.json'), JSON.stringify(gate, null, 2));
// The job summary is where a reviewer reads the result, and it is written from
// the same records as the artifact.
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}
process.exit(gate.failed ? 1 : 0);
