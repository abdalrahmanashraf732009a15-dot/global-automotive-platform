// The measurement loop of the gate, kept out of the CLI so the full path can be
// tested without Chrome.
//
// It runs the five Lighthouse passes for one URL, writes one report per pass and
// returns the reports in run order. There is no warm-up pass, no second attempt
// and no pass whose result is thrown away: run 1 is the first visit to the page
// and it is one of the five readings the verdict is taken from.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** The file-safe name of a URL path, used for its report files. */
export function slugFor(path) {
  return path.replaceAll('/', '_').replace(/^_/, '') || 'root';
}

/** The report file of one pass, numbered from 1 in the order the passes ran. */
export function reportName(path, run) {
  return `lh_${slugFor(path)}-run${run}.json`;
}

/**
 * Run `runs` Lighthouse passes of `url` and write each report.
 *
 * `lighthouse` is the Lighthouse function, injected so a test can drive this
 * without a browser. `write` is the file writer, for the same reason. Every pass
 * that runs is written and returned; a pass that fails throws, because a failed
 * cycle is a failure to report, not a reading to replace.
 */
export async function measureUrl({
  path,
  url,
  runs,
  lighthouse,
  options,
  reportDir,
  write = writeFileSync,
}) {
  const lhrs = [];
  const files = [];
  for (let run = 1; run <= runs; run++) {
    const result = await lighthouse(url, options);
    if (!result || !result.lhr) {
      throw new Error(`Lighthouse returned no report for ${url} (run ${run} of ${runs})`);
    }
    lhrs.push(result.lhr);
    const file = reportName(path, run);
    write(join(reportDir, file), JSON.stringify(result.lhr, null, 2));
    files.push(file);
  }
  return { lhrs, files };
}
