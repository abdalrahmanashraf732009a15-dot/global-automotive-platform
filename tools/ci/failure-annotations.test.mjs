import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jestFailures, lighthouseFailures, playwrightFailures } from './failure-annotations.mjs';

test('jest: names failed tests and suites that never ran, nothing else', () => {
  const out = jestFailures({
    numFailedTests: 1,
    numFailedTestSuites: 2,
    testResults: [
      {
        name: '/home/runner/work/global-automotive-platform/apps/api/test/a.spec.ts',
        status: 'failed',
        assertionResults: [
          { fullName: 'a works', status: 'passed' },
          {
            fullName: 'a breaks',
            status: 'failed',
            failureMessages: ['expected 200 "OK", got 500 "Internal Server Error"\nsecret detail'],
          },
        ],
      },
      {
        name: '/home/runner/work/global-automotive-platform/apps/api/test/b.spec.ts',
        status: 'failed',
        assertionResults: [],
      },
    ],
  });
  assert.deepEqual(out, [
    'apps/api/test/a.spec.ts :: a breaks [expected HTTP 200, got 500]',
    'suite failed to run: apps/api/test/b.spec.ts',
  ]);
  assert.ok(!out.join(' ').includes('secret'));
});

test('jest: a green run that still failed the step points at coverage or teardown', () => {
  const out = jestFailures({
    numFailedTests: 0,
    numFailedTestSuites: 0,
    numPassedTests: 10,
    testResults: [],
  });
  assert.match(out[0], /coverage threshold or teardown/);
});

test('lighthouse: names only the failing measurements with median and limit', () => {
  const out = lighthouseFailures({
    failed: true,
    urls: [
      {
        url: '/ar',
        metrics: [
          {
            id: 'total-blocking-time',
            median: 900,
            limit: 300,
            passing: 0,
            totalRuns: 5,
            pass: false,
          },
          {
            id: 'cumulative-layout-shift',
            median: 0,
            limit: 0.1,
            passing: 5,
            totalRuns: 5,
            pass: true,
          },
        ],
        categories: [
          { id: 'performance', median: 0.8, limit: 0.9, passing: 1, totalRuns: 5, pass: false },
        ],
      },
    ],
  });
  assert.deepEqual(out, [
    '/ar total-blocking-time: median 900 (limit 300); 0/5 readings meet the threshold',
    '/ar performance: median 0.8 (limit 0.9); 1/5 readings meet the threshold',
  ]);
});

test('lighthouse: gate failed with measurements passing means indexability', () => {
  const out = lighthouseFailures({
    failed: true,
    urls: [{ url: '/ar', metrics: [], categories: [] }],
  });
  assert.match(out[0], /indexability/);
});

test('playwright: names failed specs by file, line and title only', () => {
  const out = playwrightFailures({
    suites: [
      {
        specs: [
          {
            file: 'e2e/admin.spec.ts',
            line: 74,
            title: 'admin flow',
            ok: false,
            tests: [{ results: [{ status: 'timedOut', error: { message: 'cookie=secret' } }] }],
          },
          {
            file: 'e2e/public.spec.ts',
            line: 10,
            title: 'home renders',
            ok: true,
            tests: [{ results: [{ status: 'passed' }] }],
          },
        ],
        suites: [],
      },
    ],
  });
  assert.deepEqual(out, ['e2e/admin.spec.ts:74 :: admin flow']);
  assert.ok(!out.join(' ').includes('secret'));
});
