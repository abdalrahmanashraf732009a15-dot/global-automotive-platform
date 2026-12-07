// Lighthouse CI gate: runs each URL N times, takes the median per category and
// per Core Web Vital, and fails if any median misses the thresholds in
// lighthouse.config.json.
//
// Every run counts. There is no warm-up pass and no discarded first reading: the
// five runs per URL include the first one, and that first run is a first visit to
// the page, with a cold browser, a route the server compiles on that request and
// a profile that has not settled. The gate therefore measures the first-visit
// experience instead of conditioning it away, and a regression that only a
// first-time visitor sees is a regression this gate can fail on.
//
// The rule this file follows, stated once: the primary measurement starts from
// the first visit, and no warm-up mechanism may exclude it. A warm-visit
// experiment is a different question and must not feed this verdict.
//
// The category score is a weighted composite, so a bad LCP can hide behind a
// good TBT; the metric thresholds gate what a visitor actually feels.
// Usage: node scripts/lighthouse-ci.mjs [path/to/lighthouse.config.json]
// Chrome flags below run WebGL through SwiftShader (software), so /studio
// scores stay labelled EMULATED and are not a production performance claim.
import lighthouse from 'lighthouse';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatMetric, metricPasses, metricUnit } from './lighthouse-format.mjs';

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

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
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
let failed = false;
const summary = [];
try {
  for (const path of cfg.urls) {
    const url = cfg.baseUrl.replace(/\/$/, '') + path;
    // Run 1 is the first visit: nothing is run before it and nothing is thrown
    // away after it. The five readings that follow are all of the same page.
    const runs = [];
    for (let i = 0; i < cfg.runs; i++) {
      const res = await lighthouse(url, lighthouseOptions);
      runs.push(res.lhr);
    }
    const last = runs[runs.length - 1];
    const safe = path.replaceAll('/', '_').replace(/^_/, '') || 'root';
    writeFileSync(join(reportDir, `lh_${safe}.json`), JSON.stringify(last, null, 2));
    const row = { url: path };
    for (const [cat, threshold] of Object.entries(cfg.thresholds)) {
      const scores = runs.map((r) => r.categories[cat]?.score ?? null);
      // A null score means Lighthouse could not compute that category at all
      // for this URL. That is not a pass and it is not a number to compare, so
      // it fails the gate and says so, instead of crashing the job on toFixed.
      const hasAll = scores.every((s) => typeof s === 'number');
      const med = hasAll ? median(scores) : null;
      const ok = med !== null && med >= threshold - 1e-9;
      if (!ok) failed = true;
      row[cat] = med === null ? 'n/a' : med.toFixed(2);
      const shown = scores.map((s) => (typeof s === 'number' ? s.toFixed(2) : 'n/a')).join(', ');
      console.log(
        `${path} ${cat}: ${med === null ? 'no score from Lighthouse' : `median ${med.toFixed(3)}`} (runs: ${shown}) threshold ${threshold} ${ok ? 'PASS' : 'FAIL'}`,
      );
    }
    // Core Web Vitals, gated on their own median. A composite score lets one bad
    // metric hide behind a good one, which is how a 2.7 s LCP passed at 95.
    for (const [auditId, limit] of Object.entries(cfg.metricThresholds ?? {})) {
      const values = runs.map((r) => {
        const a = r.audits?.[auditId];
        return typeof a?.numericValue === 'number' ? a.numericValue : null;
      });
      const hasAll = values.every((v) => typeof v === 'number');
      const med = hasAll ? median(values) : null;
      const ok = metricPasses(med, limit);
      if (!ok) failed = true;
      const shown = values.map((v) => (typeof v === 'number' ? v.toFixed(3) : 'n/a')).join(', ');
      const unit = metricUnit(auditId);
      console.log(
        `${path} ${auditId}: ${med === null ? 'no value from Lighthouse' : `median ${formatMetric(auditId, med)}${unit}`} (runs: ${shown}) limit ${limit}${unit} ${ok ? 'PASS' : 'FAIL'}`,
      );
      row[auditId] = med === null ? 'n/a' : Number(med.toFixed(3));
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
    summary.push(row);
  }
  console.table(summary);
} finally {
  proc.kill('SIGKILL');
}
process.exit(failed ? 1 : 0);
