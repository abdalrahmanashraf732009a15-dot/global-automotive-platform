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

// A browser stand-in and a Lighthouse stand-in, both recording what happened and
// when, so the measurement path can be driven without Chrome. The event list is
// what proves the order: a browser is launched, driven, closed, and only then is
// the next one launched.
function scenario({ lcps, failLaunchAt = null }) {
  const events = [];
  const written = new Map();
  const launches = [];
  const closes = [];
  const browser = {
    launch: async ({ run }) => {
      events.push(`launch ${run}`);
      if (failLaunchAt === run) {
        throw new Error('Chrome could not be started at /usr/bin/google-chrome: spawn ENOENT');
      }
      const session = {
        pid: 4000 + run,
        profileDir: `/tmp/lh-profile-${run}`,
        port: 6000 + run,
        launchedAt: '2026-12-07T15:00:00.000Z',
        args: [`--user-data-dir=/tmp/lh-profile-${run}`],
        profileAttached: true,
      };
      launches.push(session);
      return session;
    },
    close: async (session) => {
      events.push(`close ${session.pid - 4000}`);
      closes.push(session);
      return {
        closedAt: '2026-12-07T15:00:05.000Z',
        exited: true,
        exitCode: null,
        profileRemoved: true,
      };
    },
  };
  const lighthouse = async (url, options) => {
    const n = events.filter((e) => e.startsWith('lighthouse')).length + 1;
    events.push(`lighthouse ${n}`);
    const value = lcps[n - 1];
    if (value instanceof Error) throw value;
    if (value === 'no-report') return {};
    return { lhr: lhr(value), port: options.port };
  };
  const write = (file, body) => written.set(file, body);
  return { events, written, launches, closes, browser, lighthouse, write };
}

const run = (s, extra = {}) =>
  measureUrl({
    path: '/ar',
    url: 'http://localhost:3000/ar',
    runs: 5,
    lighthouse: s.lighthouse,
    options: { formFactor: 'mobile' },
    reportDir: '/tmp/lh',
    write: s.write,
    browser: s.browser,
    ...extra,
  });

test('every reading gets its own browser, closed before the next reading starts', async () => {
  const s = scenario({ lcps: [2720, 1445, 1436, 1441, 1442] });
  const out = await run(s);
  assert.deepEqual(s.events, [
    'launch 1',
    'lighthouse 1',
    'close 1',
    'launch 2',
    'lighthouse 2',
    'close 2',
    'launch 3',
    'lighthouse 3',
    'close 3',
    'launch 4',
    'lighthouse 4',
    'close 4',
    'launch 5',
    'lighthouse 5',
    'close 5',
  ]);
  assert.equal(s.launches.length, 5, 'five readings, five browsers');
  assert.equal(s.closes.length, 5, 'every browser was closed');
  assert.equal(new Set(s.launches.map((l) => l.pid)).size, 5, 'five distinct processes');
  assert.equal(new Set(s.launches.map((l) => l.profileDir)).size, 5, 'five distinct profiles');
  assert.deepEqual(
    out.readings.map((r) => r.browser.pid),
    [4001, 4002, 4003, 4004, 4005],
    'each reading records the process that produced it',
  );
  assert.deepEqual(
    out.readings.map((r) => r.browser.profileDir),
    [
      '/tmp/lh-profile-1',
      '/tmp/lh-profile-2',
      '/tmp/lh-profile-3',
      '/tmp/lh-profile-4',
      '/tmp/lh-profile-5',
    ],
  );
  assert.deepEqual(
    out.readings.map((r) => r.browser.profileRemoved),
    [true, true, true, true, true],
  );
  assert.deepEqual(
    out.readings.map((r) => r.ok),
    [true, true, true, true, true],
  );
});

test('the first reading is a measured reading, and all five reports are written', async () => {
  const s = scenario({ lcps: [2720, 1445, 1436, 1441, 1442] });
  const out = await run(s);
  assert.equal(s.events[0], 'launch 1', 'nothing runs before reading 1');
  assert.deepEqual(out.files, [
    'lh_ar-run1.json',
    'lh_ar-run2.json',
    'lh_ar-run3.json',
    'lh_ar-run4.json',
    'lh_ar-run5.json',
  ]);
  assert.equal(s.written.size, 5, 'one report per reading');
  const first = JSON.parse(s.written.get('/tmp/lh/lh_ar-run1.json'));
  assert.equal(
    first.audits['largest-contentful-paint'].numericValue,
    2720,
    'run 1 holds the first reading, not a warmed-up pass',
  );
  const values = out.lhrs.map((l) => l.audits['largest-contentful-paint'].numericValue);
  assert.deepEqual(values, [2720, 1445, 1436, 1441, 1442]);
  const rec = buildRecord({ id: 'largest-contentful-paint', values, limit: 2500 });
  assert.equal(rec.passing, 4, 'the slow first reading is a reading, not a discarded one');
  assert.equal(rec.pass, true);
});

test('a browser that will not start is a failed reading, not a retry and not a replacement', async () => {
  const s = scenario({ lcps: [1440, 1441, 1436, 1444, 1445], failLaunchAt: 3 });
  const out = await run(s);
  assert.equal(s.launches.length, 4, 'four browsers started; the third launch failed');
  assert.equal(s.closes.length, 4, 'only a browser that started can be closed');
  assert.equal(
    s.events.filter((e) => e.startsWith('lighthouse')).length,
    4,
    'four readings were taken; the failed launch produced none',
  );
  assert.equal(out.readings.length, 5, 'the reading still has its slot in run order');
  const third = out.readings[2];
  assert.equal(third.run, 3);
  assert.equal(third.ok, false);
  assert.equal(third.browser, null, 'no browser is claimed for a reading that had none');
  assert.match(third.error, /could not be started/);
  assert.equal(out.lhrs[2], null, 'the missing reading stays missing');
  assert.equal(out.files.length, 4, 'four reports, and no fifth invented to fill the gap');
  const values = out.lhrs.map((l) => l?.audits['largest-contentful-paint']?.numericValue ?? null);
  const rec = buildRecord({ id: 'largest-contentful-paint', values, limit: 2500 });
  assert.deepEqual(
    rec.missing.map((m) => m.run),
    [3],
  );
  assert.equal(rec.pass, false, 'an incomplete measurement cannot pass');
});

test('a Lighthouse that throws is a failed reading, and the next reading still runs', async () => {
  const s = scenario({ lcps: [1440, new Error('lighthouse crashed'), 1436, 1441, 1442] });
  const out = await run(s);
  assert.equal(out.readings.length, 5);
  assert.equal(out.readings[1].ok, false);
  assert.match(out.readings[1].error, /lighthouse crashed/);
  assert.equal(out.readings[1].browser.exited, true, 'its browser was closed anyway');
  assert.equal(s.launches.length, 5, 'the failed reading was not retried');
  assert.deepEqual(
    out.readings.map((r) => r.ok),
    [true, false, true, true, true],
  );
  assert.equal(out.lhrs[1], null);
});

test('a reading that returns no report is refused rather than counted', async () => {
  const s = scenario({ lcps: ['no-report', 1440, 1441, 1442, 1443] });
  const out = await run(s);
  assert.equal(out.readings[0].ok, false);
  assert.match(out.readings[0].error, /Lighthouse returned no report/);
  assert.equal(out.files.length, 4);
  assert.equal(s.launches.length, 5, 'no sixth attempt');
});

test('the browser number counts across the whole gate, not within one URL', async () => {
  const s = scenario({ lcps: [1440, 1441, 1442, 1443, 1444] });
  const out = await run(s, { browserOffset: 10 });
  assert.deepEqual(
    out.readings.map((r) => r.browser.index),
    [11, 12, 13, 14, 15],
  );
  assert.deepEqual(
    out.readings.map((r) => r.run),
    [1, 2, 3, 4, 5],
    'the reading number stays per URL',
  );
});

test('every reading carries the SHA the reports are tied to', async () => {
  const s = scenario({ lcps: [1440, 1441, 1442, 1443, 1444] });
  const out = await run(s, { sha: 'a'.repeat(40) });
  for (const reading of out.readings) assert.equal(reading.sha, 'a'.repeat(40));
  assert.equal(out.readings[0].url, 'http://localhost:3000/ar');
});

test('report names are sequential, file safe, and keep the URL apart', () => {
  assert.equal(reportName('/ar', 1), 'lh_ar-run1.json');
  assert.equal(reportName('/ar/cars', 5), 'lh_ar_cars-run5.json');
  assert.equal(reportName('/', 2), 'lh_root-run2.json');
  assert.equal(slugFor('/ar/studio/compare'), 'ar_studio_compare');
});
