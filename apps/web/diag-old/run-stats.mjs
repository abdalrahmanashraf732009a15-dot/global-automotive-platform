// The Performance Gate's verdict, and the record of every reading behind it.
//
// The policy this file implements:
//
// 1. Five real readings per URL, and all five enter the result. A reading is
//    never removed to improve the outcome: there is no stall rule, no outlier
//    trim, no best-of selection, and no retry that looks for a better set.
// 2. The median of the five readings is compared with the approved threshold,
//    exactly as before.
// 3. Separately, and independently of the median, at least four of the five
//    readings must meet the threshold. Three of five is a failure even when the
//    median passes.
// 4. A reading Lighthouse did not produce cannot pass and cannot be skipped: the
//    measurement is incomplete, the gate fails, and the missing runs are named.
// 5. A failed cycle is reported as a failure with its data. Nothing here retries
//    it.
//
// The gate runs no warm-up pass, so reading 1 is the first visit to the page: the
// first-visit experience is measured, not conditioned away.

import { formatMetric, metricUnit } from './lighthouse-format.mjs';

export const RUNS_PER_URL = 5;
export const REQUIRED_PASSING = 4;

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

/** Whether one reading meets its budget. 'atMost' for a time, 'atLeast' for a score. */
export function meetsThreshold(value, limit, direction = 'atMost') {
  if (!isMeasured(value)) return false;
  return direction === 'atMost' ? value <= limit : value >= limit;
}

/**
 * One gated measurement for one URL, with every reading accounted for.
 *
 * `values` holds one entry per measured run, in run order, or null where
 * Lighthouse produced no value. Nothing is dropped: `readings` keeps all of them
 * with their run number, their value and whether that value met the threshold, so
 * the verdict can be recomputed from the record alone.
 *
 * The verdict has two independent halves: the median must meet the threshold, and
 * at least `required` of the readings must meet it. `complete` says whether every
 * run produced a value; an incomplete set cannot pass, because a reading that does
 * not exist is not a reading that passed.
 */
export function buildRecord({
  id,
  values,
  limit,
  direction = 'atMost',
  runs = RUNS_PER_URL,
  required = REQUIRED_PASSING,
}) {
  const readings = values.map((value, i) => ({
    run: i + 1,
    value: isMeasured(value) ? value : null,
    pass: meetsThreshold(value, limit, direction),
  }));
  const missing = readings
    .filter((r) => r.value === null)
    .map((r) => ({ run: r.run, reason: 'Lighthouse returned no value for this metric' }));
  const complete = missing.length === 0;
  const med = complete && readings.length ? median(readings.map((r) => r.value)) : null;
  const passing = readings.filter((r) => r.pass).length;
  const medianPass = med !== null && meetsThreshold(med, limit, direction);
  const enoughPassing = passing >= required;
  return {
    id,
    direction,
    limit,
    totalRuns: values.length,
    expectedRuns: runs,
    required,
    readings,
    missing,
    median: med,
    passing,
    medianPass,
    enoughPassing,
    complete,
    pass: complete && medianPass && enoughPassing,
  };
}

const show = (record, value) =>
  record.direction === 'atLeast'
    ? value.toFixed(2)
    : `${formatMetric(record.id, value)}${metricUnit(record.id)}`;

/**
 * The report a reviewer reads: the policy in one paragraph, the verdict for every
 * gated measurement of every URL, and then the five readings behind each of them.
 * The same records are written to gate-summary.json, so the summary and the
 * artifact cannot disagree, and a reader can recompute every median and every
 * count from the numbers printed here.
 */
export function renderSummaryMarkdown(gate) {
  const lines = [
    '### Performance gate: five readings per URL, four of five must pass',
    '',
    `Every URL is measured ${gate.runsPerUrl} times and all ${gate.runsPerUrl} readings count. The median is compared with the approved threshold, and separately at least ${gate.requiredPassing} of the ${gate.runsPerUrl} readings must meet it. No reading is discarded and no warm-up pass is run, so reading 1 is a first visit. A failed cycle is reported with its data; it is not retried.`,
    '',
    '| URL | measurement | readings | meet threshold | median | budget | result |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const url of gate.urls) {
    for (const rec of [...url.metrics, ...url.categories]) {
      const med = rec.median === null ? 'incomplete' : show(rec, rec.median);
      const budget =
        rec.direction === 'atMost' ? `<= ${show(rec, rec.limit)}` : `>= ${rec.limit.toFixed(2)}`;
      const result = rec.pass ? 'PASS' : 'FAIL';
      lines.push(
        `| \`${url.url}\` | ${rec.id} | ${rec.totalRuns} | ${rec.passing} of ${rec.totalRuns} | ${med} | ${budget} | ${result} |`,
      );
    }
  }
  lines.push('', '#### The five readings behind each number', '');
  for (const url of gate.urls) {
    lines.push(`\`${url.url}\``);
    for (const rec of [...url.metrics, ...url.categories]) {
      const values = rec.readings
        .map((r) => (r.value === null ? `run ${r.run} no value` : show(rec, r.value)))
        .join(', ');
      const med = rec.median === null ? 'no median (incomplete)' : show(rec, rec.median);
      const why = rec.pass
        ? 'PASS'
        : !rec.complete
          ? 'FAIL (a reading is missing)'
          : !rec.medianPass
            ? 'FAIL (median over budget)'
            : 'FAIL (fewer than ' + rec.required + ' readings meet the threshold)';
      lines.push(
        `- ${rec.id}: ${values}; median ${med} against ${rec.direction === 'atMost' ? 'at most' : 'at least'} ${show(rec, rec.limit)}; ${rec.passing} of ${rec.totalRuns} meet it; ${why}`,
      );
    }
    lines.push('');
  }
  return lines.join('\n');
}
