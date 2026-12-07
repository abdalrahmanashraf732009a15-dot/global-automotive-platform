import assert from 'node:assert/strict';
import test from 'node:test';
import {
  REQUIRED_PASSING,
  RUNS_PER_URL,
  buildRecord,
  isMeasured,
  median,
  meetsThreshold,
  renderSummaryMarkdown,
} from './run-stats.mjs';

const LCP = 'largest-contentful-paint';

// One URL's five LCP readings against the approved 2500 ms budget.
const lcp = (values, extra = {}) => buildRecord({ id: LCP, values, limit: 2500, ...extra });
const perf = (values) =>
  buildRecord({ id: 'performance', values, limit: 0.9, direction: 'atLeast' });

// The gate object the summary and the artifact are built from.
const gateOf = (urls) => ({
  runsPerUrl: RUNS_PER_URL,
  requiredPassing: REQUIRED_PASSING,
  failed: urls.some((u) => [...u.metrics, ...u.categories].some((r) => !r.pass)),
  urls,
});

test('the policy is five readings per URL and four of them must pass', () => {
  assert.equal(RUNS_PER_URL, 5);
  assert.equal(REQUIRED_PASSING, 4);
});

test('median is the middle reading, and the mean of the two middles for an even set', () => {
  assert.equal(median([5]), 5);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
});

test('only a real finite number is a reading', () => {
  assert.equal(isMeasured(0), true);
  assert.equal(isMeasured(1436.8), true);
  assert.equal(isMeasured(null), false);
  assert.equal(isMeasured(undefined), false);
  assert.equal(isMeasured('1436'), false);
  assert.equal(isMeasured(NaN), false);
  assert.equal(isMeasured(Infinity), false);
});

test('five passing readings pass, and all five are in the record', () => {
  const r = lcp([1440.1, 1441.2, 1439.8, 1440.5, 1441.9]);
  assert.equal(r.totalRuns, 5);
  assert.equal(r.readings.length, 5);
  assert.deepEqual(
    r.readings.map((x) => x.run),
    [1, 2, 3, 4, 5],
  );
  assert.equal(r.passing, 5);
  assert.equal(r.median, 1440.5);
  assert.equal(r.medianPass, true);
  assert.equal(r.enoughPassing, true);
  assert.equal(r.pass, true);
});

test('four passing and one failing passes: the added condition is four of five', () => {
  const r = lcp([2400, 2450, 2480, 2490, 2600]);
  assert.equal(r.median, 2480);
  assert.equal(r.passing, 4);
  assert.equal(r.medianPass, true);
  assert.equal(r.enoughPassing, true);
  assert.equal(r.pass, true);
});

test('three passing and two failing fails even when the median passes', () => {
  const r = lcp([2400, 2450, 2480, 2600, 2700]);
  assert.equal(r.median, 2480, 'the median is inside the budget');
  assert.equal(r.medianPass, true);
  assert.equal(r.passing, 3);
  assert.equal(r.enoughPassing, false);
  assert.equal(r.pass, false);
});

test('five failing readings fail on both halves of the rule', () => {
  const r = lcp([2600, 2700, 2800, 2900, 3000]);
  assert.equal(r.median, 2800);
  assert.equal(r.medianPass, false);
  assert.equal(r.passing, 0);
  assert.equal(r.pass, false);
});

test('a metric that disagrees across the readings fails the gate even when another passes', () => {
  const metrics = [lcp([2400, 2450, 2480, 2490, 2600]), lcp([2400, 2450, 2480, 2600, 2700])];
  const url = { url: '/ar', metrics, categories: [perf([1, 1, 1, 1, 0.8])] };
  const gate = gateOf([url]);
  assert.equal(metrics[0].pass, true);
  assert.equal(metrics[1].pass, false);
  assert.equal(gate.failed, true);
});

test('a missing reading makes the measurement incomplete, and the run is named', () => {
  const r = lcp([1440.1, null, 1441.2, 1440.9, 1442.0]);
  assert.equal(r.complete, false);
  assert.equal(r.median, null, 'no median is invented for an incomplete set');
  assert.deepEqual(
    r.missing.map((m) => m.run),
    [2],
  );
  assert.equal(r.passing, 4, 'the four readings that exist still count');
  assert.equal(r.pass, false, 'a reading that does not exist is not a reading that passed');
});

test('non-numeric and non-finite readings are missing, never numbers', () => {
  const r = lcp([1440.1, 'n/a', NaN, Infinity, 1441.2]);
  assert.deepEqual(
    r.readings.map((x) => x.value),
    [1440.1, null, null, null, 1441.2],
  );
  assert.deepEqual(
    r.missing.map((m) => m.run),
    [2, 3, 4],
  );
  assert.equal(r.pass, false);
});

test('a zero reading is a real value: it passes a layout-shift budget and is counted', () => {
  const cls = buildRecord({
    id: 'cumulative-layout-shift',
    values: [0, 0, 0, 0, 0],
    limit: 0.1,
  });
  assert.equal(cls.complete, true);
  assert.equal(cls.median, 0);
  assert.equal(cls.passing, 5);
  assert.equal(cls.pass, true);
});

test('reading order does not change the median, and the record keeps the run order', () => {
  const ordered = lcp([1436.4, 1441.5, 1442.6, 1445.8, 2720.2]);
  const shuffled = lcp([2720.2, 1445.8, 1441.5, 1442.6, 1436.4]);
  assert.equal(ordered.median, shuffled.median);
  assert.deepEqual(
    ordered.readings.map((r) => r.value),
    [1436.4, 1441.5, 1442.6, 1445.8, 2720.2],
  );
});

test('a reading exactly at the budget passes and one over it fails', () => {
  assert.equal(meetsThreshold(2500, 2500), true);
  assert.equal(meetsThreshold(2500.1, 2500), false);
  assert.equal(meetsThreshold(0.9, 0.9, 'atLeast'), true);
  assert.equal(meetsThreshold(0.89, 0.9, 'atLeast'), false);
  assert.equal(lcp([2500, 2500, 2500, 2500, 2500]).pass, true);
});

test('no reading is excluded from the calculation', () => {
  // The slow first visit from run 47808526516 is a reading like any other: it is
  // in the record, it is counted, and it is the reason the set fails.
  const values = [2714.158, 1436.831, 2642.634, 2647.74, 1434.412];
  const r = lcp(values);
  assert.equal(r.totalRuns, 5);
  assert.deepEqual(
    r.readings.map((x) => x.value),
    values,
  );
  assert.equal(r.readings.filter((x) => x.pass).length, 2);
  assert.equal(r.passing, 2);
  assert.equal(r.pass, false);
});

test('the record that goes into the artifact carries the five readings unchanged', () => {
  const values = [1440.902, 1441.119, 1438.41, 1438.751, 1439.901];
  const gate = gateOf([
    { url: '/ar', metrics: [lcp(values)], categories: [perf([1, 1, 1, 1, 1])] },
  ]);
  // gate-summary.json is this object serialised, so what a reviewer downloads is
  // what the verdict was computed from.
  const written = JSON.parse(JSON.stringify(gate));
  const record = written.urls[0].metrics[0];
  assert.deepEqual(
    record.readings.map((r) => r.value),
    values,
  );
  assert.equal(record.median, median(values));
  assert.equal(record.passing, 5);
  assert.equal(record.pass, true);
  assert.equal(written.failed, false);
});

test('the step summary prints the verdict the records computed, with every reading', () => {
  const values = [2400, 2450, 2480, 2600, 2700];
  const gate = gateOf([
    { url: '/ar', metrics: [lcp(values)], categories: [perf([1, 1, 1, 1, 1])] },
  ]);
  const md = renderSummaryMarkdown(gate);
  assert.match(md, /five readings per URL, four of five must pass/);
  assert.match(
    md,
    /\| `\/ar` \| largest-contentful-paint \| 5 \| 3 of 5 \| 2480\.0 ms \| <= 2500\.0 ms \| FAIL \|/,
  );
  assert.match(
    md,
    /largest-contentful-paint: 2400\.0 ms, 2450\.0 ms, 2480\.0 ms, 2600\.0 ms, 2700\.0 ms; median 2480\.0 ms against at most 2500\.0 ms; 3 of 5 meet it; FAIL \(fewer than 4 readings meet the threshold\)/,
  );
  assert.equal(gate.failed, true);
});

test('the summary says PASS for a set that passes, and names an incomplete set as such', () => {
  const passing = gateOf([
    { url: '/en', metrics: [lcp([1440, 1441, 1439, 1440, 1441])], categories: [] },
  ]);
  assert.match(
    renderSummaryMarkdown(passing),
    /\| `\/en` \| largest-contentful-paint \| 5 \| 5 of 5 \| 1440\.0 ms \| <= 2500\.0 ms \| PASS \|/,
  );
  assert.equal(passing.failed, false);
  const incomplete = gateOf([
    { url: '/en', metrics: [lcp([1440, null, 1439, 1440, 1441])], categories: [] },
  ]);
  assert.match(
    renderSummaryMarkdown(incomplete),
    /\| `\/en` \| largest-contentful-paint \| 5 \| 4 of 5 \| incomplete \|/,
  );
  assert.match(renderSummaryMarkdown(incomplete), /FAIL \(a reading is missing\)/);
});

test('two URLs never mix their readings', () => {
  const a = lcp([2400, 2450, 2480, 2490, 2500]);
  const b = lcp([1400, 1450, 1480, 1490, 1500]);
  assert.equal(a.median, 2480);
  assert.equal(b.median, 1480);
  assert.deepEqual(
    a.readings.map((r) => r.value),
    [2400, 2450, 2480, 2490, 2500],
  );
});

test('a category score is judged the other way round, with the same four-of-five rule', () => {
  const r = perf([1, 1, 1, 1, 0.8]);
  assert.equal(r.direction, 'atLeast');
  assert.equal(r.median, 1);
  assert.equal(r.passing, 4);
  assert.equal(r.pass, true);
  const worse = perf([1, 1, 0.8, 0.8, 1]);
  assert.equal(worse.median, 1);
  assert.equal(worse.passing, 3);
  assert.equal(worse.pass, false);
});
