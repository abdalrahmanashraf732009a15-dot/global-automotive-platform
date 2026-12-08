// The measurement loop of the gate, kept out of the CLI so the full path can be
// tested without Chrome.
//
// It runs the five readings of one URL, writes one report per reading and returns
// them in run order. Each reading starts its own Chrome process with its own empty
// profile and closes it before the next reading starts (chrome-session.mjs), so
// every reading measures a browser that has just started instead of the second and
// later passes sharing one browser that has been up for minutes.
//
// There is no warm-up pass, no second attempt and no reading whose result is
// thrown away. A reading that fails (the browser did not start, Lighthouse threw,
// or it returned no report) is recorded as failed with its error: it is not
// retried, it is not replaced by another pass, and the missing reading makes the
// measurement incomplete so the gate fails on it.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { closeChrome, launchChrome } from './chrome-session.mjs';

/** The file-safe name of a URL path, used for its report files. */
export function slugFor(path) {
  return path.replaceAll('/', '_').replace(/^_/, '') || 'root';
}

/** The report file of one reading, numbered from 1 in the order the readings ran. */
export function reportName(path, run) {
  return `lh_${slugFor(path)}-run${run}.json`;
}

/** The default browser: a new Chrome process per reading, from chrome-session.mjs. */
export const defaultBrowser = {
  launch: (options) => launchChrome(options),
  close: (session, options) => closeChrome(session, options),
};

/** What one reading's browser is, as it goes into the record. */
function browserRecord(session, index) {
  return {
    index,
    pid: session.pid ?? null,
    profileDir: session.profileDir ?? null,
    port: session.port ?? null,
    profileAttached: session.profileAttached ?? null,
    launchedAt: session.launchedAt ?? null,
    args: session.args ?? null,
  };
}

/**
 * Run `runs` readings of `url`, one fresh browser each, and write each report.
 *
 * `lighthouse` is the Lighthouse function and `browser` is the launcher pair, both
 * injected so a test can drive this without a real browser. `write` is the file
 * writer, for the same reason. `browserOffset` is how many readings ran before this
 * URL, so the browser number in the record counts across the whole gate.
 *
 * Every reading is returned, including the failed ones, and `lhrs` keeps one slot
 * per reading in run order with null where the reading produced no report. A
 * failed reading is never retried and never replaced.
 */
export async function measureUrl({
  path,
  url,
  runs,
  lighthouse,
  options,
  reportDir,
  write = writeFileSync,
  browser = defaultBrowser,
  chrome = {},
  browserOffset = 0,
  sha = null,
  log = () => {},
}) {
  const lhrs = [];
  const files = [];
  const readings = [];
  for (let run = 1; run <= runs; run++) {
    const startedAt = new Date().toISOString();
    const startedMs = Date.now();
    const reading = {
      run,
      url,
      path,
      browser: null,
      reportFile: null,
      ok: false,
      error: null,
      sha,
      startedAt,
      durationMs: 0,
    };
    let session = null;
    let lhr = null;
    try {
      session = await browser.launch({ ...chrome, run, path, url });
      reading.browser = browserRecord(session, browserOffset + run);
      const result = await lighthouse(url, { ...options, port: session.port });
      if (!result || !result.lhr) {
        throw new Error(`Lighthouse returned no report for ${url} (run ${run} of ${runs})`);
      }
      lhr = result.lhr;
    } catch (err) {
      reading.error = err instanceof Error ? err.message : String(err);
    } finally {
      if (session) {
        try {
          Object.assign(reading.browser, await browser.close(session));
        } catch (err) {
          reading.browser.closeError = err instanceof Error ? err.message : String(err);
        }
      }
    }
    if (lhr) {
      reading.ok = true;
      reading.reportFile = reportName(path, run);
      write(join(reportDir, reading.reportFile), JSON.stringify(lhr, null, 2));
      files.push(reading.reportFile);
    }
    reading.durationMs = Date.now() - startedMs;
    lhrs.push(lhr);
    readings.push(reading);
    log(reading);
  }
  return { lhrs, files, readings };
}
