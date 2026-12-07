// Lighthouse CI gate: runs each URL N times, takes the median per category and
// per Core Web Vital, and fails if any median misses the thresholds in
// lighthouse.config.json. One extra pass per URL is thrown away before the
// measured runs, so the first, cold run is not one of the numbers.
//
// What the warm-up pass is, and what it is not. It conditions the measurement:
// it lets Chrome start, the Next server compile the route and the profile settle
// before the first number that counts. It is not a fix for a slow page, and it
// does not measure a first visit: after this change nothing in this gate
// measures what a first-time visitor waits for, so a cold-start regression has
// to be caught somewhere else. It runs the same options as the measured runs, so
// the only difference is that its result is not counted. If it fails, the
// failure is logged with its URL and the measured runs continue, because one
// lost warm-up is not evidence about the page; a warm-up that fails every time
// shows up in the log of every run.
//
// The category score is a weighted composite, so a bad
// LCP can hide behind a good TBT; the metric thresholds gate what a visitor
// actually feels.
// Usage: node scripts/lighthouse-ci.mjs [path/to/lighthouse.config.json]
// Chrome flags below run WebGL through SwiftShader (software), so /studio
// scores stay labelled EMULATED and are not a production performance claim.
import lighthouse from 'lighthouse';
import { spawn } from 'node:child_process';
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
import {
  MIN_RUNS_AFTER_DISCARD,
  STALL_RATIO,
  buildRecord,
  renderSummaryMarkdown,
  stalledIndices,
} from './run-stats.mjs';

const configPath =
  process.argv[2] ?? new URL('../lighthouse.config.json', import.meta.url).pathname;
const cfg = JSON.parse(readFileSync(configPath, 'utf8'));
const chromePath = process.env.CHROME_PATH ?? '/usr/bin/google-chrome';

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
// One set of options for every run, warm-up included, so the measured runs and
// the pass that is thrown away are the same measurement.
const lighthouseOptions = {
  port,
  output: 'json',
  formFactor: 'mobile',
  screenEmulation: { mobile: true },
  onlyCategories: Object.keys(cfg.thresholds),
  logLevel: 'error',
};
// Every gated measurement of every URL, with every reading that led to its
// median. The same object is written to gate-summary.json in the artifact and
// rendered into the job summary, so the log, the summary and the artifact cannot
// disagree about a number.
const gate = {
  runsPerUrl: cfg.runs,
  warmupRuns: 1,
  stallRatio: STALL_RATIO,
  minRunsAfterDiscard: MIN_RUNS_AFTER_DISCARD,
  failed: false,
  urls: [],
};
try {
  for (const path of cfg.urls) {
    const url = cfg.baseUrl.replace(/\/$/, '') + path;
    // The first Lighthouse run in a fresh Chrome is slower than the ones after
    // it: the browser is cold, the Next server compiles the route on its first
    // request, and the profile has not settled. Measured as one of the five it
    // moved the median without saying anything about the page, so this pass is
    // run and then dropped.
    let warmupLcp = null;
    let warmupError = null;
    try {
      const warmup = await lighthouse(url, lighthouseOptions);
      const value = warmup.lhr.audits?.['largest-contentful-paint']?.numericValue;
      warmupLcp = typeof value === 'number' && Number.isFinite(value) ? value : null;
    } catch (error) {
      // Reported, not swallowed: the number it would have produced is not
      // counted either way, and one failed pass says nothing about the page, so
      // the measured runs still happen. The failure is named in the log and in
      // the step summary.
      warmupError = error instanceof Error ? error.message : String(error);
    }
    const warmupNote = warmupError
      ? `FAILED, ${warmupError}`
      : warmupLcp === null
        ? 'no LCP value from Lighthouse'
        : `LCP ${formatMetric('largest-contentful-paint', warmupLcp)}${metricUnit('largest-contentful-paint')}`;
    console.log(
      `${path} warm-up pass (not measured, excluded from every count and median): ${warmupNote}`,
    );
    const runs = [];
    for (let i = 0; i < cfg.runs; i++) {
      const res = await lighthouse(url, lighthouseOptions);
      runs.push(res.lhr);
    }
    const safe = path.replaceAll('/', '_').replace(/^_/, '') || 'root';
    // Every measured run is kept, one file per run, not only the last one. A
    // single report per URL made the median impossible to check after the fact:
    // the runs it was taken over no longer existed anywhere. The artifact is the
    // evidence, so all of them go in.
    runs.forEach((lhr, i) => {
      writeFileSync(join(reportDir, `lh_${safe}-run${i + 1}.json`), JSON.stringify(lhr, null, 2));
    });

    const metricIds = Object.keys(cfg.metricThresholds ?? {});
    const metricValues = new Map(
      metricIds.map((id) => [
        id,
        runs.map((r) => {
          const a = r.audits?.[id];
          return typeof a?.numericValue === 'number' ? a.numericValue : null;
        }),
      ]),
    );
    // A stall is judged on LCP alone, once per URL, and the verdict is applied to
    // every metric of that URL. Judging each metric separately let a near-zero
    // CLS flag runs and eat the set; the run that stalled is the run whose paint
    // was late, so LCP decides and the other metrics follow it.
    const stalled = stalledIndices([metricValues.get('largest-contentful-paint') ?? []]);
    const metrics = metricIds.map((id) =>
      buildRecord({
        id,
        values: metricValues.get(id),
        limit: cfg.metricThresholds[id],
        stalled,
      }),
    );
    const categories = Object.entries(cfg.thresholds).map(([cat, limit]) =>
      buildRecord({
        id: cat,
        values: runs.map((r) => r.categories?.[cat]?.score ?? null),
        limit,
        direction: 'atLeast',
        stalled,
      }),
    );
    for (const rec of [...metrics, ...categories]) {
      if (!rec.pass) gate.failed = true;
      const unit = rec.direction === 'atMost' ? metricUnit(rec.id) : '';
      const med =
        rec.median === null
          ? 'no median'
          : rec.direction === 'atMost'
            ? `${formatMetric(rec.id, rec.median)}${unit}`
            : rec.median.toFixed(2);
      const result = !rec.sufficient ? 'FAIL (too few runs left)' : rec.pass ? 'PASS' : 'FAIL';
      const kept = rec.kept.map((k) => k.value.toFixed(3)).join(', ') || 'none';
      const dropped =
        rec.discarded
          .map((d) => `run ${d.run}=${d.value === null ? 'no value' : d.value.toFixed(3)}`)
          .join(', ') || 'none';
      const missing = rec.missing.map((m) => m.run).join(', ') || 'none';
      console.log(
        `${path} ${rec.id}: median ${med} (limit ${rec.limit}${unit}) ${result}; kept [${kept}] discarded [${dropped}] missing runs [${missing}]`,
      );
    }
    const bad = new Map();
    for (const r of runs) {
      for (const a of Object.values(r.audits)) {
        if (a.score !== null && a.score < 1 && a.scoreDisplayMode !== 'informative') {
          bad.set(a.id, `${a.id} (${a.score}) ${a.displayValue ?? ''}`);
        }
      }
    }
    if (bad.size) console.log(`${path} audits below 1: ${[...bad.values()].join(' | ')}`);
    gate.urls.push({
      url: path,
      warmup: { lcp: warmupLcp, error: warmupError },
      metrics,
      categories,
    });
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
