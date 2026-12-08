// The measurement loop of the gate, kept out of the CLI so the full path can be
// tested without Chrome.
//
// It runs the five Lighthouse passes for one URL, writes one report per pass and
// returns the reports in run order. There is no warm-up pass, no second attempt
// and no pass whose result is thrown away: run 1 is the first visit to the page
// and it is one of the five readings the verdict is taken from.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

/** The file-safe name of a URL path, used for its report files. */
export function slugFor(path) {
  return path.replaceAll('/', '_').replace(/^_/, '') || 'root';
}

/** The report file of one pass, numbered from 1 in the order the passes ran. */
export function reportName(path, run) {
  return `lh_${slugFor(path)}-run${run}.json`;
}

/** The raw input of one pass: the Chrome trace every render-timing number in the
 *  report is derived from, or the DevTools log of its network activity.
 *
 *  The report alone can say a reading was slow; only the trace can say what the
 *  main thread and the renderer were doing while it was slow. Both are gzipped
 *  because a trace is several megabytes of JSON and all five passes of every URL
 *  are kept, not a sample.
 */
export function assetName(path, run, kind) {
  return `traces/${slugFor(path)}-run${run}.${kind}.json.gz`;
}

/** Write one artifact as gzipped JSON. */
export function writeGzip(file, body) {
  writeFileSync(file, gzipSync(Buffer.from(JSON.stringify(body))));
}

/**
 * Run `runs` Lighthouse passes of `url` and write each report.
 *
 * `lighthouse` is the Lighthouse function, injected so a test can drive this
 * without a browser. `write` is the file writer, for the same reason. Every pass
 * that runs is written and returned; a pass that fails throws, because a failed
 * cycle is a failure to report, not a reading to replace.
 *
 * `writeAsset` writes the trace and the DevTools log of a pass when Lighthouse
 * returned them. Nothing about the verdict depends on it: the reports are read
 * and judged exactly as before, and a pass whose artifacts are missing is still a
 * reading. The artifacts exist so a reading that looks wrong can be examined
 * instead of argued about.
 */
export async function measureUrl({
  path,
  url,
  runs,
  lighthouse,
  options,
  reportDir,
  write = writeFileSync,
  writeAsset = writeGzip,
}) {
  const lhrs = [];
  const files = [];
  const assets = [];
  mkdirSync(join(reportDir, 'traces'), { recursive: true });
  for (let run = 1; run <= runs; run++) {
    const result = await lighthouse(url, options);
    if (!result || !result.lhr) {
      throw new Error(`Lighthouse returned no report for ${url} (run ${run} of ${runs})`);
    }
    lhrs.push(result.lhr);
    const file = reportName(path, run);
    write(join(reportDir, file), JSON.stringify(result.lhr, null, 2));
    files.push(file);
    const artifacts = result.artifacts ?? {};
    for (const [kind, artifact] of [
      ['trace', artifacts.Trace],
      ['devtoolslog', artifacts.DevtoolsLog],
    ]) {
      if (!artifact) continue;
      const name = assetName(path, run, kind);
      writeAsset(join(reportDir, name), artifact);
      assets.push(name);
    }
  }
  return { lhrs, files, assets };
}
