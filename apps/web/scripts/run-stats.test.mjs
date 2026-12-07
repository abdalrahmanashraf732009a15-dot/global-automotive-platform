import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MIN_RUNS_AFTER_DISCARD,
  STALL_RATIO,
  buildRecord,
  enoughRuns,
  isMeasured,
  median,
  renderSummaryMarkdown,
  stalledIndices,
} from './run-stats.mjs';

const LCP = 'largest-contentful-paint';

// One URL's measured LCP readings, and the records the gate builds from them.
const record = (values, extra = {}) => buildRecord({ id: LCP, values, limit: 2500, ...extra });

test('median is the middle value, and the mean of the two middles for an even set', () => {
  assert.equal(median([5]), 5);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
  assert.equal(median([2, 1]), 1.5);
});

test('only a real finite number counts as a measured reading', () => {
  assert.equal(isMeasured(0), true);
  assert.equal(isMeasured(1436.8), true);
  assert.equal(isMeasured(null), false);
  assert.equal(isMeasured(undefined), false);
  assert.equal(isMeasured('1436'), false);
  assert.equal(isMeasured(NaN), false);
  assert.equal(isMeasured(Infinity), false);
});

test('a stable set of five runs has no stalled run and keeps all five', () => {
  const r = record([1440.1, 1441.2, 1439.8, 1440.5, 1441.9]);
  assert.deepEqual(
    r.kept.map((k) => k.run),
    [1, 2, 3, 4, 5],
  );
  assert.deepEqual(r.discarded, []);
  assert.deepEqual(r.missing, []);
  assert.equal(r.median, 1440.5);
  assert.equal(r.sufficient, true);
  assert.equal(r.pass, true);
});

test('one stalled reading is discarded, and its value is kept in the record', () => {
  const values = [1440.1, 1441.2, 1439.8, 9000, 1440.5];
  const stalled = stalledIndices([values]);
  assert.deepEqual(stalled, [3]);
  const r = record(values, { stalled });
  assert.deepEqual(
    r.discarded.map((d) => [d.run, d.value]),
    [[4, 9000]],
  );
  assert.equal(r.discarded[0].reason.includes('stalled run'), true);
  assert.equal(r.kept.length, 4);
  assert.equal(r.median, 1440.3);
});

test('more than one stalled reading is discarded, and the median is of what is left', () => {
  const values = [2725.8, 2642.6, 1436.8, 1434.4, 2714.2];
  const stalled = stalledIndices([values]);
  assert.deepEqual(stalled, [0, 1, 4]);
  const r = record(values, { stalled });
  assert.equal(r.kept.length, 2);
  assert.equal(r.sufficient, false);
  assert.equal(r.pass, false);
  assert.equal(r.median, 1435.6);
});

test('a reading exactly at the ratio is kept, and one just over it is discarded', () => {
  assert.deepEqual(stalledIndices([[1000, 1500]]), []);
  assert.deepEqual(stalledIndices([[1000, 1500.1]]), [1]);
  assert.equal(STALL_RATIO, 1.5);
});

test('a missing value is not a stall, is not the fastest, and is reported as missing', () => {
  const values = [null, 1440.1, 1441.2, 1440.9];
  assert.deepEqual(stalledIndices([values]), []);
  const r = record(values);
  assert.deepEqual(
    r.missing.map((m) => m.run),
    [1],
  );
  assert.equal(r.kept.length, 3);
  assert.equal(r.sufficient, true);
  assert.equal(r.median, 1440.9);
});

test('a set where Lighthouse produced nothing has no median and fails as insufficient', () => {
  const r = record([null, null, null, null, null]);
  assert.equal(r.median, null);
  assert.equal(r.kept.length, 0);
  assert.equal(r.missing.length, 5);
  assert.equal(r.sufficient, false);
  assert.equal(r.pass, false);
});

test('non-numeric and non-finite readings are treated as missing, never as a number', () => {
  const r = record([1440.1, 'n/a', NaN, Infinity, 1441.2]);
  assert.deepEqual(
    r.missing.map((m) => m.run),
    [2, 3, 4],
  );
  assert.deepEqual(
    r.kept.map((k) => k.run),
    [1, 5],
  );
  assert.equal(r.kept.length, 2);
  assert.equal(r.sufficient, false);
});

test('zero readings do not make every other reading look stalled', () => {
  assert.deepEqual(stalledIndices([[0, 1000, 1440]]), []);
  const r = record([0, 1000, 1440]);
  assert.equal(r.kept.length, 3);
  assert.equal(r.median, 1000);
});

test('a single reading cannot show a stall, and one reading is not enough for a median', () => {
  assert.deepEqual(stalledIndices([[null, null, 1440]]), []);
  const r = record([null, null, 1440]);
  assert.equal(r.kept.length, 1);
  assert.equal(r.sufficient, false);
  assert.equal(r.pass, false);
});

test('a metric missing from some readings is recorded per run, not discarded as a stall', () => {
  const lcp = [1440.1, 9000, 1441.2, 1440.9, 1442.0];
  const cls = [0.015, null, 0.015, 0.015, 0.015];
  const stalled = stalledIndices([lcp]);
  assert.deepEqual(stalled, [1]);
  const lcpRecord = buildRecord({ id: LCP, values: lcp, limit: 2500, stalled });
  const clsRecord = buildRecord({
    id: 'cumulative-layout-shift',
    values: cls,
    limit: 0.1,
    stalled,
  });
  // The stalled run sits out both metrics, whether or not it had a value there.
  assert.deepEqual(
    lcpRecord.discarded.map((d) => d.run),
    [2],
  );
  assert.deepEqual(
    clsRecord.discarded.map((d) => [d.run, d.value]),
    [[2, null]],
  );
  assert.deepEqual(
    clsRecord.kept.map((k) => k.run),
    [1, 3, 4, 5],
  );
});

test('a run discarded for a stall is discarded from every metric and category score', () => {
  const lcp = [1440.1, 9000, 1441.2, 1440.9, 1442.0];
  const stalled = stalledIndices([lcp]);
  const tbt = buildRecord({
    id: 'total-blocking-time',
    values: [40, 41, 39, 42, 40],
    limit: 300,
    stalled,
  });
  const perf = buildRecord({
    id: 'performance',
    values: [1, 0.83, 1, 1, 1],
    limit: 0.9,
    direction: 'atLeast',
    stalled,
  });
  assert.deepEqual(
    tbt.discarded.map((d) => d.run),
    [2],
  );
  assert.deepEqual(
    perf.discarded.map((d) => d.run),
    [2],
  );
  assert.equal(tbt.median, 40);
  assert.equal(perf.median, 1);
});

test('two URLs never mix their readings, and each is judged on its own fastest', () => {
  const first = [760, 765, 758, 762, 764];
  const second = [1440, 1441, 1439, 1440, 9000];
  assert.deepEqual(stalledIndices([first]), []);
  assert.deepEqual(stalledIndices([second]), [4]);
  const a = buildRecord({ id: LCP, values: first, limit: 2500, stalled: stalledIndices([first]) });
  const b = buildRecord({
    id: LCP,
    values: second,
    limit: 2500,
    stalled: stalledIndices([second]),
  });
  assert.equal(a.kept.length, 5);
  assert.equal(b.kept.length, 4);
  assert.equal(a.median, 762);
  assert.equal(b.median, 1440);
});

test('a uniformly slow set cannot be discarded, because its fastest run is slow too', () => {
  const values = [4800, 4900, 5100, 4700, 5000];
  const stalled = stalledIndices([values]);
  assert.deepEqual(stalled, []);
  const r = record(values, { stalled });
  assert.equal(r.kept.length, 5);
  assert.equal(r.median, 4900);
  assert.equal(r.pass, false);
});

test('a regression in every run fails the gate; the ratio cannot hide it', () => {
  const before = record([1440, 1441, 1439, 1440, 1441]);
  const after = record([2600, 2610, 2590, 2620, 2605]);
  assert.equal(before.pass, true);
  assert.equal(after.pass, false);
  assert.equal(after.discarded.length, 0);
});

test('a regression in three of five runs is hidden by the rule, and the record shows it', () => {
  // The measured case from run 47808526516: two fast runs and three slow ones.
  const values = [1436.831, 2642.634, 2647.74, 1434.412, 2714.158];
  const stalled = stalledIndices([values]);
  const r = record(values, { stalled });
  assert.deepEqual(stalled, [1, 2, 4]);
  assert.equal(r.sufficient, false);
  assert.equal(r.pass, false);
  // This is the documented risk: three real slow readings look like stalls. The
  // gate fails on the run count rather than reporting a healthy median.
  assert.equal(r.median, 1435.6215);
});

test('a category score passes when it is at or above its threshold and fails below it', () => {
  const at = buildRecord({
    id: 'performance',
    values: [0.9, 0.9, 0.9],
    limit: 0.9,
    direction: 'atLeast',
  });
  const below = buildRecord({
    id: 'performance',
    values: [0.89, 0.89, 0.89],
    limit: 0.9,
    direction: 'atLeast',
  });
  assert.equal(at.pass, true);
  assert.equal(below.pass, false);
});

test('a time passes when it is at or under its budget and fails over it', () => {
  const at = record([2500, 2500, 2500]);
  const over = record([2500.1, 2500.1, 2500.1]);
  assert.equal(at.pass, true);
  assert.equal(over.pass, false);
});

test('a median needs at least three runs after the stalled ones are dropped', () => {
  assert.equal(MIN_RUNS_AFTER_DISCARD, 3);
  assert.equal(enoughRuns(3), true);
  assert.equal(enoughRuns(4), true);
  assert.equal(enoughRuns(2), false);
});

test('the summary names every reading, the discarded ones with their reason, and the result', () => {
  const values = [1440.1, 9000, 1441.2, 1440.9, 1442.0];
  const stalled = stalledIndices([values]);
  const gate = {
    runsPerUrl: 5,
    warmupRuns: 1,
    stallRatio: STALL_RATIO,
    minRunsAfterDiscard: MIN_RUNS_AFTER_DISCARD,
    failed: false,
    urls: [
      {
        url: '/ar',
        warmup: { lcp: 2610.4 },
        metrics: [
          buildRecord({ id: LCP, values, limit: 2500, stalled }),
          buildRecord({
            id: 'total-blocking-time',
            values: [40, 41, 39, 42, 40],
            limit: 300,
            stalled,
          }),
        ],
        categories: [
          buildRecord({
            id: 'performance',
            values: [1, 0.83, 1, 1, 1],
            limit: 0.9,
            direction: 'atLeast',
            stalled,
          }),
        ],
      },
    ],
  };
  const md = renderSummaryMarkdown(gate);
  assert.match(
    md,
    /\| `\/ar` \| largest-contentful-paint \| 5 \| 4 \| 1 \| 0 \| 1441\.1 ms \| <= 2500\.0 ms \| PASS \|/,
  );
  assert.match(md, /\| `\/ar` \| performance \| 5 \| 4 \| 1 \| 0 \| 1\.00 \| >= 0\.90 \| PASS \|/);
  assert.match(md, /run 2: LCP 9000\.0 ms, discarded \(stalled run/);
  assert.match(md, /Kept LCP readings: 1440\.1 ms, 1441\.2 ms, 1440\.9 ms, 1442\.0 ms/);
  assert.match(md, /`\/ar`: LCP 2610\.4 ms, excluded from every count and median above/);
});

test('the summary says so plainly when nothing was discarded', () => {
  const gate = {
    runsPerUrl: 5,
    warmupRuns: 1,
    stallRatio: STALL_RATIO,
    minRunsAfterDiscard: MIN_RUNS_AFTER_DISCARD,
    failed: false,
    urls: [
      {
        url: '/en',
        warmup: { lcp: null },
        metrics: [record([1440, 1441, 1439, 1440, 1441])],
        categories: [],
      },
    ],
  };
  const md = renderSummaryMarkdown(gate);
  assert.match(md, /None: no run was discarded in this run\./);
  assert.match(md, /`\/en`: no LCP value, excluded/);
});

test('the summary marks an insufficient set as a failure, not as a median', () => {
  const values = [1436.831, 2642.634, 2647.74, 1434.412, 2714.158];
  const gate = {
    runsPerUrl: 5,
    warmupRuns: 1,
    stallRatio: STALL_RATIO,
    minRunsAfterDiscard: MIN_RUNS_AFTER_DISCARD,
    failed: true,
    urls: [
      {
        url: '/ar',
        warmup: { lcp: 2610.4 },
        metrics: [record(values, { stalled: stalledIndices([values]) })],
        categories: [],
      },
    ],
  };
  const md = renderSummaryMarkdown(gate);
  assert.match(md, /FAIL \(too few runs\)/);
});

test('a warm-up that threw is named as failed, and one with no LCP is named as empty', () => {
  const gate = (warmup) => ({
    runsPerUrl: 5,
    warmupRuns: 1,
    stallRatio: STALL_RATIO,
    minRunsAfterDiscard: MIN_RUNS_AFTER_DISCARD,
    failed: false,
    urls: [
      {
        url: '/ar',
        warmup,
        metrics: [record([1440, 1441, 1439])],
        categories: [],
      },
    ],
  });
  const threw = renderSummaryMarkdown(gate({ lcp: null, error: 'Chrome DevTools port timeout' }));
  assert.match(threw, /`\/ar`: warm-up pass FAILED \(Chrome DevTools port timeout\)/);
  const empty = renderSummaryMarkdown(gate({ lcp: null, error: null }));
  assert.match(empty, /`\/ar`: no LCP value, excluded/);
  const measured = renderSummaryMarkdown(gate({ lcp: 2610.4, error: null }));
  assert.match(measured, /`\/ar`: LCP 2610\.4 ms, excluded/);
});

test('a record carries every reading, so the summary file can be checked without the log', () => {
  const values = [1440.1, 9000, null, 1441.2, 1440.9];
  const stalled = stalledIndices([values]);
  const r = buildRecord({ id: LCP, values, limit: 2500, stalled });
  // The fields the artifact and the summary are built from, and the total that
  // every reading is accounted against.
  assert.deepEqual(Object.keys(r).sort(), [
    'direction',
    'discarded',
    'id',
    'kept',
    'limit',
    'median',
    'missing',
    'pass',
    'sufficient',
    'totalRuns',
  ]);
  assert.equal(r.totalRuns, 5);
  assert.equal(r.kept.length + r.discarded.length + r.missing.length, r.totalRuns);
  assert.deepEqual(
    r.discarded.map((d) => [d.run, d.value]),
    [[2, 9000]],
  );
  assert.deepEqual(
    r.missing.map((m) => m.run),
    [3],
  );
  assert.deepEqual(
    r.kept.map((k) => [k.run, k.value]),
    [
      [1, 1440.1],
      [4, 1441.2],
      [5, 1440.9],
    ],
  );
});

test('a spuriously fast reading discards the honest ones, and the gate fails instead of reporting', () => {
  // The rule compares against the fastest reading, so a reading that is too good
  // to be true lowers the cutoff under every honest run. That is the mirror of the
  // stall case and the same rule: the gate refuses a median rather than choosing
  // between them. The fastest reading itself is never discarded, by construction.
  const values = [1400, 1410, 1420, 1430, 200];
  const stalled = stalledIndices([values]);
  assert.deepEqual(stalled, [0, 1, 2, 3]);
  const r = record(values, { stalled });
  assert.deepEqual(
    r.kept.map((k) => k.value),
    [200],
  );
  assert.equal(r.sufficient, false);
  assert.equal(r.pass, false);
  assert.equal(r.median, 200);
});
