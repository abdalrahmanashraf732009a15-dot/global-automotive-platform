#!/usr/bin/env node
/**
 * Wait until an HTTP endpoint answers 200, or fail with the evidence.
 *
 * The workflow wait loops this replaces polled with `curl -sf` for 60s and
 * printed only the service log on timeout. A readiness endpoint answering
 * 503 with a machine-readable reason (the API's MIGRATIONS_MISMATCH body)
 * was indistinguishable from a process that never started, so the reason
 * sat in the response body nobody printed while the log filled with
 * level-50 error lines. This waiter polls the real endpoint, prints every
 * status change with a snippet of the body, and on timeout prints the last
 * status/body plus the tail of the service log before exiting 1. It never
 * accepts a non-200: the gate is the same, only the diagnosis is better and
 * the budget (default 180s) matches a cold CI runner starting Nest/Next
 * after a full build instead of assuming 60s is always enough.
 *
 * Usage: node tools/ci/wait-for-http.mjs <label> <url> [timeoutSeconds] [logFile]
 */
import { readFileSync } from 'node:fs';

const [label, url, timeoutRaw, logFile] = process.argv.slice(2);
if (!label || !url) {
  console.error('usage: wait-for-http.mjs <label> <url> [timeoutSeconds] [logFile]');
  process.exit(2);
}
const timeoutMs = Math.max(1, Number(timeoutRaw ?? 180)) * 1000;
const started = Date.now();
let lastStatus = 'no answer yet';
let lastBody = '';

async function probe() {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'manual' });
    const body = (await res.text()).slice(0, 500).replace(/\s+/g, ' ').trim();
    return { status: res.status, body };
  } catch (error) {
    return { status: null, body: error instanceof Error ? error.message : String(error) };
  }
}

for (;;) {
  const { status, body } = await probe();
  const shown =
    status === null ? `unreachable (${body})` : `HTTP ${status}${body ? ` ${body}` : ''}`;
  if (shown !== lastStatus) {
    console.log(`${label}: ${shown} [${Math.round((Date.now() - started) / 1000)}s]`);
    lastStatus = shown;
    lastBody = body;
  }
  if (status === 200) {
    console.log(`${label}: ready after ${Math.round((Date.now() - started) / 1000)}s`);
    process.exit(0);
  }
  if (Date.now() - started >= timeoutMs) break;
  await new Promise((r) => setTimeout(r, 2000));
}

console.error(
  `${label}: not ready within ${Math.round(timeoutMs / 1000)}s; last answer: ${lastStatus}`,
);
if (logFile) {
  try {
    const lines = readFileSync(logFile, 'utf8').trimEnd().split('\n');
    console.error(`--- last 80 lines of ${logFile} ---`);
    console.error(lines.slice(-80).join('\n'));
  } catch {
    console.error(`(no log file at ${logFile})`);
  }
}
process.exit(1);
