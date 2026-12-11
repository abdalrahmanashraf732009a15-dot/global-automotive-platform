#!/usr/bin/env bash
#
# i18n, RTL and accessibility audit for apps/web.
#
#   Part 1  every `dir=` and `lang=` attribute in apps/web, with path and line.
#           A real grep, no filtering beyond the directories that are not source
#           (node_modules, .next).
#   Part 2  axe-core (WCAG 2.0 / 2.1 / 2.2, A + AA) in headless Chrome against
#           /ar and /en, and against AXE_PATHS when it is set.
#
# Part 2 needs a server. When nothing answers on BASE the script builds the web
# app and starts it on BASE's port, then stops the server it started. If the
# build or the start fails, the script says so and exits 2: an axe run that did
# not happen is reported as not verified, never as a pass.
#
# Usage
#   scripts/audit-i18n-a11y.sh
#   BASE=http://localhost:3100 scripts/audit-i18n-a11y.sh
#   AXE_PATHS=/ar,/en,/ar/cars,/en/cars scripts/audit-i18n-a11y.sh
#   AXE_JSON_OUT=/tmp/axe.json scripts/audit-i18n-a11y.sh   # full axe payload
#   SKIP_AXE=1 scripts/audit-i18n-a11y.sh                   # part 1 only
#
# Exit status
#   0  the grep ran and axe found no serious or critical violation
#   1  axe ran and found at least one serious or critical violation
#   2  axe could not run (reason printed); part 1 still ran

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB="$ROOT/apps/web"
BASE="${BASE:-http://localhost:3000}"
PATHS="${AXE_PATHS:-/ar,/en}"
PORT="${BASE##*:}"
SERVER_LOG="${SERVER_LOG:-/tmp/i18n-a11y-server.log}"
CHROME="${CHROME_PATH:-/usr/bin/google-chrome}"
RUNNER="$WEB/.i18n-a11y-runner.mjs"

server_pid=""

cleanup() {
  rm -f "$RUNNER"
  if [ -n "$server_pid" ]; then
    kill -TERM "-$server_pid" 2>/dev/null || kill -TERM "$server_pid" 2>/dev/null
    sleep 1
    kill -KILL "-$server_pid" 2>/dev/null || true
  fi
}
trap cleanup EXIT

# ---------------------------------------------------------------- part 1: grep
grep_attrs() {
  local attr="$1"
  echo "### ${attr}= in apps/web"
  grep -rn \
    --include='*.ts' --include='*.tsx' --include='*.mjs' --include='*.js' \
    --include='*.json' --include='*.html' \
    --exclude-dir=node_modules --exclude-dir=.next \
    -E "\\b${attr}=" "$WEB" | sed "s|^$WEB/||"
  local n
  n=$(grep -rn \
    --include='*.ts' --include='*.tsx' --include='*.mjs' --include='*.js' \
    --include='*.json' --include='*.html' \
    --exclude-dir=node_modules --exclude-dir=.next \
    -E "\\b${attr}=" "$WEB" | wc -l | tr -d ' ')
  echo "### ${attr}= count: $n"
  echo
}

echo "## Part 1 - dir= and lang= inventory (apps/web)"
echo
grep_attrs dir
grep_attrs lang

# ------------------------------------------------------------- part 2: axe
if [ "${SKIP_AXE:-0}" = "1" ]; then
  echo "## Part 2 - axe skipped (SKIP_AXE=1)"
  exit 0
fi

if ! curl -fsS -o /dev/null "$BASE/ar" 2>/dev/null; then
  echo "## Part 2 - no server on $BASE; building and starting one on port $PORT"
  if ! ( cd "$WEB" && pnpm build ); then
    echo "## Part 2 - axe NOT VERIFIED: the build failed, so no page was audited"
    exit 2
  fi
  setsid pnpm --dir "$WEB" start >"$SERVER_LOG" 2>&1 &
  server_pid=$!
  up=0
  for _ in $(seq 1 60); do
    if curl -fsS -o /dev/null "$BASE/ar" 2>/dev/null; then up=1; break; fi
    sleep 1
  done
  if [ "$up" != "1" ]; then
    echo "## Part 2 - axe NOT VERIFIED: the server did not answer on $BASE within 60s (log: $SERVER_LOG)"
    exit 2
  fi
  echo "## Part 2 - server up on $BASE (pid $server_pid)"
fi

if [ ! -x "$CHROME" ]; then
  echo "## Part 2 - axe NOT VERIFIED: no Chrome at $CHROME (set CHROME_PATH)"
  exit 2
fi

cat >"$RUNNER" <<'NODE'
// axe-core over the requested routes, in headless Chrome.
// Lives inside apps/web while it runs so `axe-core` and `puppeteer-core`
// resolve from the app's own devDependencies; the audit script deletes it.
import puppeteer from 'puppeteer-core';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';

// The payload carries the commit it measured, so a result can be tied to code
// without trusting a filename or a note written afterwards.
function measuredCommit() {
  try {
    return execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

const base = process.env.BASE ?? 'http://localhost:3000';
const paths = (process.env.AXE_PATHS ?? '/ar,/en').split(',').filter(Boolean);
const out = process.env.AXE_JSON_OUT ?? '';
const RUN_ONLY = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const axeSrc = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});

let serious = 0;
const results = [];
for (const path of paths) {
  const page = await browser.newPage();
  try {
    const response = await page.goto(base + path, { waitUntil: 'networkidle0', timeout: 60000 });
    await page.evaluate(axeSrc);
    const r = await page.evaluate(
      async (runOnly) => await globalThis.axe.run(document, { runOnly }),
      RUN_ONLY,
    );
    const bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
    serious += bad.length;
    results.push({
      path,
      status: response?.status() ?? null,
      violations: r.violations,
      incomplete: r.incomplete,
      passedRuleCount: r.passes.length,
    });
    console.log(
      `${path}: HTTP ${response?.status()} - ${r.violations.length} violations (${bad.length} serious/critical), ${r.passes.length} rules passed`,
    );
    for (const v of r.violations) {
      console.log(`  - ${v.impact} ${v.id}: ${v.help} (${v.nodes.length} nodes)`);
      for (const node of v.nodes) {
        console.log(`      ${node.target.join(' ')} ${node.any[0]?.message ?? ''}`.trimEnd());
      }
    }
  } catch (error) {
    console.log(`${path}: ERROR ${String(error).slice(0, 300)}`);
    results.push({ path, error: String(error).slice(0, 300) });
    serious += 1;
  }
  await page.close();
}

if (out) {
  writeFileSync(
    out,
    JSON.stringify({ base, runOnly: RUN_ONLY, measuredAt: new Date().toISOString(), commit: measuredCommit(), results }, null, 2),
  );
  console.log(`raw axe payload: ${out}`);
}

await browser.close();
process.exit(serious ? 1 : 0);
NODE

echo "## Part 2 - axe against $BASE (${PATHS})"
( cd "$WEB" && BASE="$BASE" AXE_PATHS="$PATHS" AXE_JSON_OUT="${AXE_JSON_OUT:-}" \
    CHROME_PATH="$CHROME" node .i18n-a11y-runner.mjs )
axe_status=$?

echo
if [ "$axe_status" = "0" ]; then
  echo "## Part 2 - axe: no serious or critical violation"
  exit 0
fi
echo "## Part 2 - axe: serious or critical violations found (exit $axe_status)"
exit 1
