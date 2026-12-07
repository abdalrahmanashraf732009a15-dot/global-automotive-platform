// Lighthouse CI gate: runs each URL N times, takes the median per category and
// per Core Web Vital, and fails if any median misses the thresholds in
// lighthouse.config.json. One extra pass per URL is thrown away before the
// measured runs, so the first, cold run is not one of the numbers, and a run
// that stalled is dropped before the median is taken (see run-stats.mjs).
// The category score is a weighted composite, so a bad LCP can hide behind a
// good TBT; the metric thresholds gate what a visitor actually feels.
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
import { formatMetric, metricPasses, metricUnit } from './lighthouse-format.mjs';
import {
  MIN_RUNS_AFTER_DISCARD,
  STALL_RATIO,
  enoughRuns,
  median,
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
  if (/^lh_.*\.json$/.test(f)) unlinkSync(join(reportDir, f));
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
// What the gate did, in the run's own summary page. The discarded runs are the
// part a reader cannot reconstruct from the medians alone.
function writeStepSummary(gate) {
  const target = process.env.GITHUB_STEP_SUMMARY;
  if (!target) return;
  const describe = (run) =>
    `run ${run.run}: ` +
    Object.entries(run.values)
      .map(([id, v]) => `${id} ${formatMetric(id, v) ?? 'n/a'}${metricUnit(id)}`)
      .join(', ');
  const lines = [
    '### Lighthouse runs',
    '',
    `Runs per URL: ${gate.runsPerUrl}. A run is stalled when a gated metric exceeds ${gate.stallRatio}x the fastest run in its own set. Stalled runs are discarded before the median, and the gate fails when fewer than ${gate.minRunsAfterDiscard} runs remain.`,
    '',
    '| URL | runs | discarded | kept | discarded runs |',
    '| --- | --- | --- | --- | --- |',
    ...gate.urls.map(
      (u) =>
        `| \`${u.url}\` | ${u.runs} | ${u.discarded} | ${u.kept} | ${
          u.discardedRuns.length ? u.discardedRuns.map(describe).join('<br>') : 'none'
        } |`,
    ),
    '',
  ];
  appendFileSync(target, lines.join('\n') + '\n');
}

let failed = false;
const summary = [];
const stallRecords = [];
try {
  for (const path of cfg.urls) {
    const url = cfg.baseUrl.replace(/\/$/, '') + path;
    // The first Lighthouse run in a fresh Chrome is slower than the ones after
    // it: the browser is cold, the Next server compiles the route on its first
    // request, and the profile has not settled. Measured as one of the five it
    // moved the median without saying anything about the page, so this pass is
    // run and then dropped.
    const warmup = await lighthouse(url, lighthouseOptions);
    const warmupLcp = warmup.lhr.audits?.['largest-contentful-paint']?.numericValue;
    console.log(
      `${path} warm-up pass (not measured): ${
        typeof warmupLcp === 'number'
          ? `LCP ${formatMetric('largest-contentful-paint', warmupLcp)}${metricUnit('largest-contentful-paint')}`
          : 'no LCP value'
      }`,
    );
    const runs = [];
    for (let i = 0; i < cfg.runs; i++) {
      const res = await lighthouse(url, lighthouseOptions);
      runs.push(res.lhr);
    }
    const last = runs[runs.length - 1];
    const safe = path.replaceAll('/', '_').replace(/^_/, '') || 'root';
    writeFileSync(join(reportDir, `lh_${safe}.json`), JSON.stringify(last, null, 2));

    // A stalled run is a fact about the machine, not about the page, so it is
    // dropped before the median is taken. Which runs stalled is decided from the
    // gated time metrics; the same runs then sit out every median for this URL.
    const metricIds = Object.keys(cfg.metricThresholds ?? {});
    const metricValues = Object.fromEntries(
      metricIds.map((id) => [
        id,
        runs.map((r) => {
          const a = r.audits?.[id];
          return typeof a?.numericValue === 'number' ? a.numericValue : null;
        }),
      ]),
    );
    // A stalled run is judged on its LCP, the gated budget a stall actually moves.
    // Judging every gated metric lets a near-zero one decide: a CLS of 0.001 is
    // more than half again a CLS of 0.0005 and says nothing about the machine.
    const stalled = stalledIndices([metricValues['largest-contentful-paint'] ?? []]);
    const keptIdx = runs.map((_, i) => i).filter((i) => !stalled.includes(i));
    const kept = keptIdx.map((i) => runs[i]);
    const enough = enoughRuns(kept.length);
    const describeRun = (i) =>
      `run ${i + 1}: ` +
      metricIds
        .map((id) => `${id} ${formatMetric(id, metricValues[id][i])}${metricUnit(id)}`)
        .join(', ');
    console.log(
      `${path}: ${runs.length} runs, ${stalled.length} stalled and discarded (${stalled.length ? stalled.map(describeRun).join(' | ') : 'none'}), ${kept.length} kept`,
    );
    if (!enough) {
      failed = true;
      console.log(
        `${path}: only ${kept.length} runs left after discarding ${stalled.length} stalled, fewer than the ${MIN_RUNS_AFTER_DISCARD} a median needs - the gate FAILS rather than report one`,
      );
    }
    const row = { url: path, runs: runs.length, discarded: stalled.length, kept: kept.length };
    for (const [cat, threshold] of Object.entries(cfg.thresholds)) {
      const scores = kept.map((r) => r.categories[cat]?.score ?? null);
      // A null score means Lighthouse could not compute that category at all
      // for this URL. That is not a pass and it is not a number to compare, so
      // it fails the gate and says so, instead of crashing the job on toFixed.
      const hasAll = scores.every((s) => typeof s === 'number');
      const med = hasAll && enough ? median(scores) : null;
      const ok = med !== null && med >= threshold - 1e-9;
      if (!ok) failed = true;
      row[cat] = med === null ? 'n/a' : med.toFixed(2);
      const shown = scores.map((s) => (typeof s === 'number' ? s.toFixed(2) : 'n/a')).join(', ');
      console.log(
        `${path} ${cat}: ${med === null ? 'no score from Lighthouse' : `median ${med.toFixed(3)}`} (kept runs: ${shown}) threshold ${threshold} ${ok ? 'PASS' : 'FAIL'}`,
      );
    }
    // Core Web Vitals, gated on their own median. A composite score lets one bad
    // metric hide behind a good one, which is how a 2.7 s LCP passed at 95.
    for (const [auditId, limit] of Object.entries(cfg.metricThresholds ?? {})) {
      const values = kept.map((r) => {
        const a = r.audits?.[auditId];
        return typeof a?.numericValue === 'number' ? a.numericValue : null;
      });
      const hasAll = values.every((v) => typeof v === 'number');
      const med = hasAll && enough ? median(values) : null;
      const ok = metricPasses(med, limit);
      if (!ok) failed = true;
      const shown = values.map((v) => (typeof v === 'number' ? v.toFixed(3) : 'n/a')).join(', ');
      const unit = metricUnit(auditId);
      console.log(
        `${path} ${auditId}: ${med === null ? 'no value from Lighthouse' : `median ${formatMetric(auditId, med)}${unit}`} (kept runs: ${shown}) limit ${limit}${unit} ${ok ? 'PASS' : 'FAIL'}`,
      );
      row[auditId] = med === null ? 'n/a' : Number(med.toFixed(3));
    }
    const bad = new Map();
    for (const r of kept) {
      for (const a of Object.values(r.audits)) {
        if (a.score !== null && a.score < 1 && a.scoreDisplayMode !== 'informative') {
          bad.set(a.id, `${a.id} (${a.score}) ${a.displayValue ?? ''}`);
        }
      }
    }
    if (bad.size) console.log(`${path} audits below 1: ${[...bad.values()].join(' | ')}`);
    summary.push(row);
    stallRecords.push({
      url: path,
      runs: runs.length,
      kept: kept.length,
      discarded: stalled.length,
      discardedRuns: stalled.map((i) => ({
        run: i + 1,
        values: Object.fromEntries(metricIds.map((id) => [id, metricValues[id][i]])),
      })),
    });
  }
  console.table(summary);
  const gate = {
    runsPerUrl: cfg.runs,
    stallRatio: STALL_RATIO,
    minRunsAfterDiscard: MIN_RUNS_AFTER_DISCARD,
    failed,
    urls: stallRecords,
  };
  // The discarded runs are part of the record, not a line in a log that scrolls
  // away: they go into the uploaded artifact and the job summary every time,
  // including when nothing was discarded.
  writeFileSync(join(reportDir, 'gate-summary.json'), JSON.stringify(gate, null, 2));
  writeStepSummary(gate);
} finally {
  proc.kill('SIGKILL');
}
process.exit(failed ? 1 : 0);
