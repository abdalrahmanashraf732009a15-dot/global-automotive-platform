// Diagnostic only: put the old harness (5499487, one shared browser) and the new
// harness (one browser per reading) side by side on the same tree, the same runner
// and the same pages, so a reader can see whether the spread that failed the
// four-of-five rule is still there once every reading has its own browser.
//
// This file changes nothing about the gate. It reads two gate-summary.json files
// and prints a table.
//
// Usage: node apps/web/diag-old/compare-lighthouse.mjs <old-gate-summary.json> <new-gate-summary.json> [control-gate-summary.json]

import { existsSync, readFileSync } from 'node:fs';

const [oldPath, newPath, controlPath] = process.argv.slice(2);
if (!oldPath || !newPath) {
  console.error(
    'usage: compare-lighthouse.mjs <old-gate-summary.json> <new-gate-summary.json> [control-gate-summary.json]',
  );
  process.exit(2);
}

function load(path, label) {
  if (!existsSync(path)) {
    console.log(`\nNo ${label} gate summary at ${path}: that harness did not finish its run.\n`);
    return null;
  }
  return JSON.parse(readFileSync(path, 'utf8'));
}

const oldGate = load(oldPath, 'old harness');
const newGate = load(newPath, 'new harness');
const controlGate = controlPath ? load(controlPath, 'control arm') : null;
if (!oldGate || !newGate) process.exit(0);

const IDS = [
  'performance',
  'accessibility',
  'best-practices',
  'seo',
  'largest-contentful-paint',
  'cumulative-layout-shift',
  'total-blocking-time',
];

function show(id, value) {
  if (value === null || value === undefined) return 'no value';
  if (id === 'largest-contentful-paint') return `${(value / 1000).toFixed(2)} s`;
  if (id === 'cumulative-layout-shift') return value.toFixed(3);
  if (id === 'total-blocking-time') return `${Math.round(value)} ms`;
  return value.toFixed(2);
}

function byUrl(gate) {
  const map = new Map();
  for (const url of gate.urls ?? []) {
    const recs = new Map();
    for (const rec of [...(url.metrics ?? []), ...(url.categories ?? [])]) recs.set(rec.id, rec);
    map.set(url.url, recs);
  }
  return map;
}

function spread(rec) {
  const values = rec.readings.map((r) => r.value).filter((v) => typeof v === 'number');
  if (values.length < 2) return null;
  return Math.max(...values) - Math.min(...values);
}

const oldUrls = byUrl(oldGate);
const newUrls = byUrl(newGate);
const urls = [...new Set([...oldUrls.keys(), ...newUrls.keys()])];

const readings = (rec, id) =>
  rec
    ? rec.readings.map((r) => (r.value === null ? 'none' : show(id, r.value))).join(', ')
    : 'no record';
const median = (rec, id) =>
  rec ? (rec.median === null ? 'incomplete' : show(id, rec.median)) : '-';
const met = (rec) => (rec ? `${rec.passing} of ${rec.totalRuns}` : '-');
const gap = (rec, id) => {
  const value = rec ? spread(rec) : null;
  return value === null ? '-' : show(id, value);
};

const out = [];
out.push('### Old harness (5499487, one shared browser) vs new harness (one browser per reading)');
out.push('');
out.push(
  `Old tree \`${oldGate.commit?.checkedOutSha ?? oldGate.commit?.sha ?? 'unknown'}\`, new tree \`${newGate.commit?.checkedOutSha ?? newGate.commit?.sha ?? 'unknown'}\`. Same pages, same thresholds, five readings per URL, same runner, one job.`,
);
if (newGate.measurement) {
  const m = newGate.measurement;
  out.push(
    `New harness: ${m.browsersLaunched} browsers, ${m.distinctPids} distinct pids, ${m.distinctProfiles} distinct profiles, independence ${m.independence}. Old harness: one Chrome for all of its readings.`,
  );
}
out.push('');
out.push(
  '| URL | measurement | old readings | old median | old meet | old spread | new readings | new median | new meet | new spread |',
);
out.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const url of urls) {
  const o = oldUrls.get(url) ?? new Map();
  const n = newUrls.get(url) ?? new Map();
  for (const id of IDS) {
    const ro = o.get(id);
    const rn = n.get(id);
    if (!ro && !rn) continue;
    out.push(
      `| \`${url}\` | ${id} | ${readings(ro, id)} | ${median(ro, id)} | ${met(ro)} | ${gap(ro, id)} | ${readings(rn, id)} | ${median(rn, id)} | ${met(rn)} | ${gap(rn, id)} |`,
    );
  }
}
out.push('');
out.push('#### LCP, the measurement that failed the gate');
out.push('');
out.push('| URL | old LCP readings | old spread | new LCP readings | new spread |');
out.push('| --- | --- | --- | --- | --- |');
for (const url of urls) {
  const ro = (oldUrls.get(url) ?? new Map()).get('largest-contentful-paint');
  const rn = (newUrls.get(url) ?? new Map()).get('largest-contentful-paint');
  out.push(
    `| \`${url}\` | ${readings(ro, 'largest-contentful-paint')} | ${gap(ro, 'largest-contentful-paint')} | ${readings(rn, 'largest-contentful-paint')} | ${gap(rn, 'largest-contentful-paint')} |`,
  );
}
out.push('');
if (controlGate) {
  const controlUrls = byUrl(controlGate);
  out.push('');
  out.push('#### Control arm: one browser per reading, the five flags the gate used before');
  out.push('');
  out.push(
    'This arm runs the same one-browser-per-reading harness as the new one and differs in one thing only: the seven flags that keep a fresh profile from doing first-run work are removed. It separates "the browser had just started" from "the browser started with different flags".',
  );
  out.push('');
  out.push(
    '| URL | measurement | control readings | control median | control meet | control spread |',
  );
  out.push('| --- | --- | --- | --- | --- | --- |');
  for (const url of urls) {
    const c = controlUrls.get(url) ?? new Map();
    for (const id of ['performance', 'largest-contentful-paint', 'total-blocking-time']) {
      const rc = c.get(id);
      if (!rc) continue;
      out.push(
        `| \`${url}\` | ${id} | ${readings(rc, id)} | ${median(rc, id)} | ${met(rc)} | ${gap(rc, id)} |`,
      );
    }
  }
  out.push('');
  out.push(`Control arm gate failed: ${controlGate.failed}.`);
}

out.push(`Old harness gate failed: ${oldGate.failed}. New harness gate failed: ${newGate.failed}.`);
console.log(out.join('\n'));
