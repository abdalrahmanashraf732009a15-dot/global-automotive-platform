// How a Core Web Vital is printed next to its limit.
//
// The gate compares the raw median, so the numbers were always right; the printed line was not.
// A layout shift of 0.026 printed as "0.0" reads as a perfect page, and 0.06 printed as "0.1"
// next to a limit of 0.1 reads as sitting on the limit. CLS is unitless and small, so it gets
// three decimals; milliseconds keep one, where a tenth of a millisecond is noise.

export function metricDecimals(auditId) {
  return auditId === 'cumulative-layout-shift' ? 3 : 1;
}

export function metricUnit(auditId) {
  return auditId === 'cumulative-layout-shift' ? '' : ' ms';
}

/** The value as the log prints it, or null when there was no value. */
export function formatMetric(auditId, value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return null;
  return value.toFixed(metricDecimals(auditId));
}

/** The gate's own decision: a metric passes when it is at or under its limit. */
export function metricPasses(value, limit) {
  return typeof value === 'number' && !Number.isNaN(value) && value <= limit;
}
