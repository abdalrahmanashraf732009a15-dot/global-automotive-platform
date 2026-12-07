// Which measurement runs are stalled, the median of the rest, and the record of
// every reading that led to it.
//
// A machine stalls: a swapped page, a contended CPU, a Chrome tab that lost its
// WebGL context. The run that comes out of it is a real number and a bad
// measurement, and with five runs one of them moves the median. A run is stalled
// when its LCP is more than half again the fastest LCP in its own URL's set. The
// median is taken over the runs that are left, and the gate refuses to report a
// median at all when too few are left for one to mean anything.
//
// The rule is a measurement-conditioning step, not a fix for a slow page. A page
// that is genuinely slow in every run cannot be discarded: the fastest reading of
// a uniformly slow set is itself slow, and the ratio is measured against it.

import { formatMetric, metricUnit } from './lighthouse-format.mjs';

export const STALL_RATIO = 1.5;
export const MIN_RUNS_AFTER_DISCARD = 3;

/** A reading that can be used: a real, finite number. */
export function isMeasured(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/** The median of the numbers given, or null when there are none. */
export function median(nums) {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}

/**
 * The indices of the runs that stalled, judged on the series given.
 *
 * `series` holds one array per judged metric, each with one value per run, or
 * null where Lighthouse gave no value. A run is stalled when a value of it
 * exceeds the ratio times the fastest value of that same series, so one wild
 * metric is enough to drop the run it came from. Values exactly at the ratio are
 * kept: the rule is "exceeds", and a run that is only half again as slow is a
 * slow run, not a stall.
 *
 * Only values from the same series are ever compared, so two URLs cannot
 * influence each other: the caller passes one URL's runs at a time. A series
 * with fewer than two readings, or whose fastest reading is zero or negative,
 * cannot show a stall and is skipped rather than flagging everything.
 */
export function stalledIndices(series, ratio = STALL_RATIO) {
  const stalled = new Set();
  for (const values of series) {
    const known = values.filter(isMeasured);
    if (known.length < 2) continue;
    const fastest = Math.min(...known);
    if (!(fastest > 0)) continue;
    const cutoff = fastest * ratio;
    values.forEach((v, i) => {
      if (isMeasured(v) && v > cutoff) stalled.add(i);
    });
  }
  return [...stalled].sort((a, b) => a - b);
}

/** Whether enough runs are left for a median to mean anything. */
export function enoughRuns(keptCount, min = MIN_RUNS_AFTER_DISCARD) {
  return keptCount >= min;
}

/**
 * One gated measurement for one URL, with every reading accounted for.
 *
 * `values` holds one entry per measured run, in run order, or null where
 * Lighthouse produced no value. `stalled` holds the run indices that stalled for
 * this URL, decided once from LCP and then applied to every metric, so a stalled
 * run never counts toward one metric while sitting out another.
 *
 * The three ways a reading can be absent are kept apart, because they mean
 * different things: `discarded` (a value that exists and was dropped as a stall,
 * with its value kept in the record), `missing` (Lighthouse returned no value),
 * and the kept readings that entered the median. `direction` says which way the
 * budget runs: 'atMost' for a time, 'atLeast' for a category score.
 */
export function buildRecord({
  id,
  values,
  limit,
  direction = 'atMost',
  stalled = [],
  minRuns = MIN_RUNS_AFTER_DISCARD,
  ratio = STALL_RATIO,
}) {
  const kept = [];
  const discarded = [];
  const missing = [];
  values.forEach((v, i) => {
    const run = i + 1;
    if (stalled.includes(i)) {
      discarded.push({
        run,
        value: isMeasured(v) ? v : null,
        reason: `stalled run: LCP above ${ratio}x the fastest run in this URL's set`,
      });
      return;
    }
    if (!isMeasured(v)) {
      missing.push({ run, reason: 'Lighthouse returned no value for this metric' });
      return;
    }
    kept.push({ run, value: v });
  });
  const med = kept.length ? median(kept.map((k) => k.value)) : null;
  const sufficient = enoughRuns(kept.length, minRuns);
  const pass = sufficient && med !== null && (direction === 'atMost' ? med <= limit : med >= limit);
  return {
    id,
    direction,
    limit,
    totalRuns: values.length,
    kept,
    discarded,
    missing,
    median: med,
    sufficient,
    pass,
  };
}

const show = (id, value) => `${formatMetric(id, value)}${metricUnit(id)}`;

/**
 * The report a reviewer reads: per URL, per gated measurement, the runs that were
 * measured, the runs that were thrown away with their values and the reason, the
 * runs Lighthouse gave no value for, the readings that entered the median, and
 * the median against its budget. It is written to the job summary and the same
 * data goes to the artifact, so the two cannot disagree.
 */
export function renderSummaryMarkdown(gate) {
  const lines = [
    '### Lighthouse runs',
    '',
    `Runs per URL: ${gate.runsPerUrl} measured plus ${gate.warmupRuns} unmeasured warm-up pass. A run is stalled when its LCP exceeds ${gate.stallRatio}x the fastest LCP in that URL's own set; a stalled run is discarded before the median, from every metric of that URL. At least ${gate.minRunsAfterDiscard} measured runs must remain or the gate fails rather than report a median.`,
    '',
    '| URL | measurement | runs | kept | discarded | missing | median | budget | result |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  // A category score is a 0 to 1 number with no unit; a Core Web Vital is a time
  // in milliseconds or a unitless shift. The formatter is chosen by the direction
  // the budget runs, so a score is never printed with "ms" after it.
  const fmt = (rec, value) =>
    rec.direction === 'atLeast' ? value.toFixed(2) : show(rec.id, value);
  for (const url of gate.urls) {
    for (const rec of [...url.metrics, ...url.categories]) {
      const med = rec.median === null ? 'no median' : fmt(rec, rec.median);
      const budget =
        rec.direction === 'atMost' ? `<= ${fmt(rec, rec.limit)}` : `>= ${rec.limit.toFixed(2)}`;
      const result = rec.sufficient ? (rec.pass ? 'PASS' : 'FAIL') : 'FAIL (too few runs)';
      lines.push(
        `| \`${url.url}\` | ${rec.id} | ${rec.totalRuns} | ${rec.kept.length} | ${rec.discarded.length} | ${rec.missing.length} | ${med} | ${budget} | ${result} |`,
      );
    }
  }
  const withDiscards = gate.urls.filter((u) => u.metrics.some((m) => m.discarded.length));
  lines.push('', '#### Discarded readings', '');
  if (!withDiscards.length) {
    lines.push('None: no run was discarded in this run.');
  } else {
    for (const url of withDiscards) {
      const lcp = url.metrics.find((m) => m.discarded.length) ?? url.metrics[0];
      for (const d of lcp.discarded) {
        lines.push(
          `- \`${url.url}\` run ${d.run}: LCP ${show('largest-contentful-paint', d.value)}, discarded (${d.reason}). Kept LCP readings: ${lcp.kept.map((k) => show('largest-contentful-paint', k.value)).join(', ')}.`,
        );
      }
    }
  }
  lines.push('', '#### Warm-up passes, not measured', '');
  for (const url of gate.urls) {
    const warmup = url.warmup ?? {};
    // A warm-up that threw produced no value at all. That is different from one
    // that ran and gave no LCP, and it is the case a reader needs to see, because
    // it means the first pass of that URL never completed.
    const note = warmup.error
      ? `warm-up pass FAILED (${warmup.error})`
      : warmup.lcp === null || warmup.lcp === undefined
        ? 'no LCP value'
        : `LCP ${show('largest-contentful-paint', warmup.lcp)}`;
    lines.push(`- \`${url.url}\`: ${note}, excluded from every count and median above.`);
  }
  lines.push('');
  return lines.join('\n');
}
