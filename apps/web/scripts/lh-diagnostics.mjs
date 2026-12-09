// The facts a slow reading has to be explained with, taken from one report.
//
// The gate's verdict is a median and a pass count; it says a URL was slow and
// nothing about why. Two readings of the same URL on the same build can be three
// or four times apart, and the reports already hold the difference: which element
// won Largest Contentful Paint, the four subparts of that paint (time to first
// byte, resource load delay, resource load duration, element render delay), and
// the benchmarkIndex of the machine that ran it. Pulling them into one file per
// run is what turns "the readings disagree" into a table that can be read.
//
// This file reports; it never decides. Nothing here changes a threshold, a
// reading or the gate's exit code.

/** A number from an audit, or null when the audit did not produce one. */
function numeric(lhr, id) {
  const value = lhr?.audits?.[id]?.numericValue;
  return typeof value === 'number' ? value : null;
}

/**
 * The selector of the LCP element.
 *
 * The node item in `lcp-breakdown-insight` carries the selector on the item itself, not under a
 * `node` key: `{type: 'node', lhId, path, selector, boundingRect, snippet}`. An earlier version
 * of this file looked for `item.node.selector`, found nothing, and wrote `null` for every
 * reading in a full CI run. The older `largest-contentful-paint-element` audit keeps the
 * selector under `node`, and is still read as a fallback.
 */
function lcpElement(lhr) {
  const items = lhr?.audits?.['lcp-breakdown-insight']?.details?.items ?? [];
  for (const item of items) {
    if (item?.type !== 'node') continue;
    if (typeof item.selector === 'string' && item.selector) return item.selector;
    if (typeof item.node?.selector === 'string' && item.node.selector) return item.node.selector;
  }
  const legacy = lhr?.audits?.['largest-contentful-paint-element']?.details?.items?.[0]?.items?.[0];
  return typeof legacy?.node?.selector === 'string' ? legacy.node.selector : null;
}

/** The four LCP subparts in milliseconds, rounded. A subpart the report does not
 *  carry is left out rather than written as zero. */
function lcpSubparts(lhr) {
  const items = lhr?.audits?.['lcp-breakdown-insight']?.details?.items ?? [];
  const out = {};
  for (const item of items) {
    if (item?.type !== 'table' || !Array.isArray(item.items)) continue;
    for (const row of item.items) {
      if (typeof row?.duration === 'number' && typeof row.subpart === 'string') {
        out[row.subpart] = Math.round(row.duration);
      }
    }
  }
  return out;
}

/** One reading, described. `run` is the 1-based pass number the report came from. */
export function describeRun(lhr, run) {
  return {
    run,
    lcpMs: numeric(lhr, 'largest-contentful-paint'),
    lcpElement: lcpElement(lhr),
    subpartsMs: lcpSubparts(lhr),
    benchmarkIndex: lhr?.environment?.benchmarkIndex ?? null,
    requestCount: lhr?.audits?.['network-requests']?.details?.items?.length ?? null,
    mainThreadWorkMs: numeric(lhr, 'mainthread-work-breakdown'),
    totalBlockingTimeMs: numeric(lhr, 'total-blocking-time'),
  };
}

/** Every reading of every URL, as one document. */
export function describeUrl(path, lhrs) {
  return { url: path, readings: lhrs.map((lhr, i) => describeRun(lhr, i + 1)) };
}
