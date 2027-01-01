// Emit GitHub Actions error annotations for a failing CI step, from the
// machine-readable report that step already produced.
//
// Why: job logs and artifacts need repository admin rights to read, so a
// red job whose only evidence is its log cannot be diagnosed by anyone
// without those rights. Annotations are readable through the public
// check-runs API, so the failing names and numbers travel with the check.
//
// What may leave the runner: test titles, file paths, and measured
// numbers only. No assertion messages, no page content, no cookies, no
// traces - the repository is public. This script never changes a verdict:
// it runs after a failure and always exits 0, so it can neither turn a
// red job green nor a green job red.
//
// Usage: node tools/ci/failure-annotations.mjs <jest|lighthouse|playwright> <report.json>

import { readFileSync } from 'node:fs';

const MAX_ANNOTATIONS = 40;

function escapeData(value) {
  return String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function annotate(title, message) {
  console.log(`::error title=${escapeData(title)}::${escapeData(message)}`);
}

function relative(path) {
  const marker = '/global-automotive-platform/';
  const at = String(path).indexOf(marker);
  return at === -1 ? String(path) : String(path).slice(at + marker.length);
}

export function jestFailures(report) {
  const out = [];
  for (const suite of report.testResults ?? []) {
    if (
      suite.status === 'failed' &&
      !(suite.assertionResults ?? []).some((t) => t.status === 'failed')
    ) {
      out.push(`suite failed to run: ${relative(suite.name)}`);
    }
    for (const t of suite.assertionResults ?? []) {
      if (t.status === 'failed') out.push(`${relative(suite.name)} :: ${t.fullName}`);
    }
  }
  if (
    out.length === 0 &&
    (report.numFailedTests ?? 0) === 0 &&
    (report.numFailedTestSuites ?? 0) === 0
  ) {
    out.push(
      `no test failed (${report.numPassedTests ?? '?'} passed); the step failed outside the tests - coverage threshold or teardown`,
    );
  }
  return out;
}

export function lighthouseFailures(gate) {
  const out = [];
  for (const url of gate.urls ?? []) {
    for (const rec of [...(url.metrics ?? []), ...(url.categories ?? [])]) {
      if (!rec.pass) {
        out.push(
          `${url.url} ${rec.id}: median ${rec.median} (limit ${rec.limit}); ${rec.passing}/${rec.totalRuns} readings meet the threshold`,
        );
      }
    }
  }
  if (out.length === 0) {
    out.push(
      gate.failed
        ? 'gate failed with every measurement passing: an unapproved noindex (indexability) is the remaining cause'
        : 'gate summary records no failing measurement; the step failed before judging',
    );
  }
  return out;
}

export function playwrightFailures(report) {
  const out = [];
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const failed = (test.results ?? []).some(
          (r) => r.status === 'failed' || r.status === 'timedOut',
        );
        if (failed || spec.ok === false) {
          out.push(`${relative(spec.file)}:${spec.line} :: ${spec.title}`);
        }
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of report.suites ?? []) walk(suite);
  if (out.length === 0)
    out.push('playwright report records no failed spec; the step failed outside the tests');
  return out;
}

const MODES = {
  jest: ['API test failure', jestFailures],
  lighthouse: ['Lighthouse gate failure', lighthouseFailures],
  playwright: ['e2e failure', playwrightFailures],
};

function main() {
  const [mode, file] = process.argv.slice(2);
  const entry = MODES[mode];
  if (!entry || !file) {
    console.error('usage: failure-annotations.mjs <jest|lighthouse|playwright> <report.json>');
    return;
  }
  const [title, extract] = entry;
  let failures;
  try {
    failures = extract(JSON.parse(readFileSync(file, 'utf8')));
  } catch (error) {
    failures = [`could not read ${mode} report ${file}: ${error.message}`];
  }
  for (const failure of failures.slice(0, MAX_ANNOTATIONS)) annotate(title, failure);
  if (failures.length > MAX_ANNOTATIONS) {
    annotate(
      title,
      `and ${failures.length - MAX_ANNOTATIONS} more failures (see the job artifact)`,
    );
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
