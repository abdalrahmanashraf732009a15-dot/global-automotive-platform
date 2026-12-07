// Which measurement runs are stalled, and the median of the rest.
//
// A machine stalls: a swapped page, a contended CPU, a Chrome tab that lost its
// WebGL context. The run that comes out of it is a real number and a bad
// measurement, and with five runs one of them moves the median. A run is stalled
// when it is more than half again as slow as the fastest run in its own set. The
// median is taken over what is left, and the gate refuses to report a median at
// all when too few runs are left for one to mean anything.

export const STALL_RATIO = 1.5;
export const MIN_RUNS_AFTER_DISCARD = 3;

/** The median of the numbers given, or null when there are none. */
export function median(nums) {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}

/**
 * The indices of the runs that stalled.
 *
 * `series` holds one array per gated metric, each with one value per run, or
 * null where Lighthouse gave no value. A run is stalled when any metric of it
 * exceeds the ratio times the fastest value of that same metric, so one wild
 * metric is enough to drop the run it came from. Values exactly at the ratio are
 * kept: the rule is "exceeds", and a run that is only half again as slow is a
 * slow run, not a stall.
 */
export function stalledIndices(series, ratio = STALL_RATIO) {
  const stalled = new Set();
  for (const values of series) {
    const known = values.filter((v) => typeof v === 'number');
    if (known.length < 2) continue;
    const fastest = Math.min(...known);
    if (!(fastest > 0)) continue;
    const cutoff = fastest * ratio;
    values.forEach((v, i) => {
      if (typeof v === 'number' && v > cutoff) stalled.add(i);
    });
  }
  return [...stalled].sort((a, b) => a - b);
}

/** Whether enough runs are left for a median to mean anything. */
export function enoughRuns(keptCount, min = MIN_RUNS_AFTER_DISCARD) {
  return keptCount >= min;
}
