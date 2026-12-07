import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRecord } from './run-stats.mjs';
import { measureUrl, reportName, slugFor } from './run-measure.mjs';

const lhr = (lcp) => ({
  lighthouseVersion: '12.6.0',
  fetchTime: '2026-12-07T15:00:00.000Z',
  audits: { 'largest-contentful-paint': { numericValue: lcp } },
  categories: {},
});

// A Lighthouse stand-in that records every call and hands back one report per
// call, so the measurement path can be driven without a browser.
function harness(lcps) {
  const calls = [];
  const written = new Map();
  const lighthouse = async (url, options) => {
    calls.push({ url, options });
    const lcp = lcps[calls.length - 1];
    if (lcp instanceof Error) throw lcp;
    return { lhr: lhr(lcp) };
  };
  const write = (file, body) => written.set(file, body);
  return { calls, written, lighthouse, write };
}

const run = (h, path = '/ar', runs = 5) =>
  measureUrl({
    path,
    url: `http://localhost:3000${path}`,
    runs,
    lighthouse: h.lighthouse,
    options: { formFactor: 'mobile' },
    reportDir: '/tmp/lh',
    write: h.write,
  });

test('the first pass is a measured reading, and all five passes are written and returned', async () => {
  const h = harness([2720, 1445, 1436, 1441, 1442]);
  const out = await run(h);
  assert.equal(h.calls.length, 5, 'exactly five passes, nothing run before run 1');
  assert.equal(h.calls[0].url, 'http://localhost:3000/ar');
  assert.deepEqual(out.files, [
    'lh_ar-run1.json',
    'lh_ar-run2.json',
    'lh_ar-run3.json',
    'lh_ar-run4.json',
    'lh_ar-run5.json',
  ]);
  assert.equal(h.written.size, 5, 'one report per pass');
  const first = JSON.parse(h.written.get('/tmp/lh/lh_ar-run1.json'));
  assert.equal(
    first.audits['largest-contentful-paint'].numericValue,
    2720,
    'run 1 holds the first visit, not a warmed-up pass',
  );
  const values = out.lhrs.map((l) => l.audits['largest-contentful-paint'].numericValue);
  assert.deepEqual(values, [2720, 1445, 1436, 1441, 1442]);
  const rec = buildRecord({ id: 'largest-contentful-paint', values, limit: 2500 });
  assert.equal(rec.totalRuns, 5);
  assert.equal(rec.passing, 4, 'the slow first visit is a reading, not a discarded one');
  assert.equal(rec.pass, true);
});

test('a pass that throws stops the cycle instead of being replaced by another pass', async () => {
  const h = harness([1440, 1441, new Error('Chrome DevTools port timeout')]);
  await assert.rejects(run(h), /Chrome DevTools port timeout/);
  assert.equal(h.calls.length, 3, 'no retry, no sixth pass');
  assert.equal(h.written.size, 2, 'the two reports that existed are kept');
});

test('a pass that returns no report is refused rather than counted as a reading', async () => {
  const lighthouse = async () => ({});
  await assert.rejects(
    measureUrl({
      path: '/ar',
      url: 'http://localhost:3000/ar',
      runs: 1,
      lighthouse,
      options: {},
      reportDir: '/tmp/lh',
      write: () => {},
    }),
    /Lighthouse returned no report/,
  );
});

test('report names are sequential, file safe, and keep the URL apart', () => {
  assert.equal(reportName('/ar', 1), 'lh_ar-run1.json');
  assert.equal(reportName('/ar/cars', 5), 'lh_ar_cars-run5.json');
  assert.equal(reportName('/', 2), 'lh_root-run2.json');
  assert.equal(slugFor('/ar/studio/compare'), 'ar_studio_compare');
});
