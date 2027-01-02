// Emit GitHub Actions error annotations for a failing CI step, from the
// machine-readable report that step already produced.
//
// Why: job logs and artifacts need repository admin rights to read, so a
// red job whose only evidence is its log cannot be diagnosed by anyone
// without those rights. Annotations are readable through the public
// check-runs API, so the failing names and numbers travel with the check.
//
// What may leave the runner: test titles, file paths, measured numbers,
// and a narrow failure fingerprint (HTTP status pair, matcher name, and
// the expected/received values truncated) - never a whole assertion
// message, page content, cookies, or traces. The repository is public.
// This script never changes a verdict:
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

/* The shape of a failure without its payload: which status came back, which
   matcher refused, and the two compared values cut short. Enough to tell
   "search returned nothing" from "search returned 500" without publishing
   the response body a message may quote. */
export function fingerprint(messages) {
  const text = (messages ?? []).join('\n').replace(/\[[0-9;]*m/g, '');
  const parts = [];
  const status = text.match(/expected (\d{3})[^,\n]*, got (\d{3})/);
  if (status) parts.push(`expected HTTP ${status[1]}, got ${status[2]}`);
  const matcher = text.match(/expect\(received\)\.(\w+)/);
  if (matcher) parts.push(`matcher ${matcher[1]}`);
  const compared = text.match(/Expected: ([^\n]+)\n\s*Received: ([^\n]+)/);
  if (compared) {
    const cut = (v) => (v.length > 80 ? `${v.slice(0, 80)}…` : v);
    parts.push(`expected ${cut(compared[1].trim())}, received ${cut(compared[2].trim())}`);
  }
  const length = text.match(/Expected length: (\d+)\n\s*Received length: (\d+)/);
  if (length) parts.push(`expected length ${length[1]}, received length ${length[2]}`);
  /* Documented route shapes only (method + path template): names which
     operation a contract failure is about, never a concrete id or body. */
  const routes = [
    ...new Set(
      [...text.matchAll(/\b(GET|POST|PUT|PATCH|DELETE) (\/[A-Za-z0-9/{}_-]+)/g)].map(
        (m) => `${m[1]} ${m[2]}`,
      ),
    ),
  ].slice(0, 6);
  if (routes.length) parts.push(`routes ${routes.join(', ')}`);
  /* A database error's code and constraint name are schema identifiers,
     not data: they name the broken fixture without quoting its rows. */
  const pg = text.match(/\b(23\d{3})\b/);
  if (pg) parts.push(`pg ${pg[1]}`);
  const constraint = text.match(/constraint "([A-Za-z0-9_]+)"/);
  if (constraint) parts.push(`constraint ${constraint[1]}`);
  /* The spec line that threw, from the stack: pinpoints a long aggregate
     test's failing step without quoting its message. */
  const lines = [...text.matchAll(/([A-Za-z0-9_.-]+\.spec\.ts):(\d+):\d+/g)];
  if (lines.length) {
    const seen = [...new Set(lines.map((m) => `${m[1]}:${m[2]}`))].slice(0, 3);
    parts.push(`at ${seen.join(', ')}`);
  }
  /* A schema refusal names the offending property path, not its value. */
  const schema = text.match(/-> \d{3}: ([^\n"]{1,120})/);
  if (schema) parts.push(`schema ${schema[1].trim()}`);
  const answered = text.match(/answered (\d{3}) ([A-Z][A-Z0-9_]{2,60})/);
  if (answered) parts.push(`answered HTTP ${answered[1]} ${answered[2]}`);
  return parts.length ? ` [${parts.join('; ')}]` : '';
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
      if (t.status === 'failed') {
        out.push(`${relative(suite.name)} :: ${t.fullName}${fingerprint(t.failureMessages)}`);
      }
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
        const lcp =
          rec.id === 'largest-contentful-paint'
            ? [
                url.lcpSelectors?.length ? `LCP element ${url.lcpSelectors.join(' | ')}` : '',
                url.lcpBreakdown?.length
                  ? `breakdown ${url.lcpBreakdown.map((b) => JSON.stringify(b)).join(' ')}`
                  : '',
              ]
                .filter(Boolean)
                .map((part) => `; ${part}`)
                .join('')
            : '';
        out.push(
          `${url.url} ${rec.id}: median ${rec.median} (limit ${rec.limit}); ${rec.passing}/${rec.totalRuns} readings meet the threshold${lcp}`,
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
          /* First error line only, addresses stripped: names the refused
             assertion without publishing page text or cookies. */
          const message = (test.results ?? [])
            .flatMap((r) => r.errors ?? [])
            .map((e) => String(e.stack ?? e.message ?? '').replace(/\u001b\[[0-9;]*m/g, ''))
            .find(Boolean);
          const first = message
            ?.split('\n')
            .map((l) => l.trim())
            .find((l) => l.startsWith('Error') || l.startsWith('expect'));
          const received = message
            ?.match(/(?:target-size|target-offset) @ [^"\]]{1,160}/)?.[0]
            ?.replace(/\s+/g, ' ');
          const axeIds = message
            ? [...new Set([...message.matchAll(/"id":\s*"([a-z0-9-]+)"/g)].map((m) => m[1]))]
            : [];
          const clean = [
            first
              ?.replace(/https?:\/\/\S+/g, '<url>')
              .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '<email>')
              .slice(0, 160),
            axeIds.length ? `axe ${axeIds.join(',')}` : '',
            received ? `received ${received}` : '',
            message
              ? [
                  ...new Set(
                    [...message.matchAll(/"target":\s*\[\s*\n?\s*"([^"]{1,80})"/g)].map(
                      (m) => m[1],
                    ),
                  ),
                ]
                  .slice(0, 4)
                  .join(' | ')
              : '',
          ]
            .filter(Boolean)
            .join('; ');
          out.push(
            `${relative(spec.file)}:${spec.line} :: ${spec.title}${clean ? ` [${clean}]` : ''}`,
          );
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
