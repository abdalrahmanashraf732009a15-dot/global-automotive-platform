// First-load JS budget: fails when a route's first-load JS, or the chunk shared by every route,
// grows past its baseline plus the allowance in bundle-budget.json.
//
// The numbers come from the `next build` route table, which CI already captures to
// /tmp/web-build.log for the job summary. Parsing that table rather than .next/manifest.json keeps
// the gate on the same numbers a reviewer sees in the summary.
//
// Usage: node apps/web/scripts/check-bundle-budget.mjs [build-log] [budget-json]
import { readFileSync } from 'node:fs';
import { judgeRoute, loadBundleBudgetExceptions } from './bundle-budget-exceptions.mjs';

const logPath = process.argv[2] ?? '/tmp/web-build.log';
const budgetPath = process.argv[3] ?? new URL('../bundle-budget.json', import.meta.url).pathname;

const budget = JSON.parse(readFileSync(budgetPath, 'utf8'));
// Routes whose growth has been approved, with the number the approval accepts.
// Read here, never hardcoded: the file is the record, and a route that grows
// without an entry still fails.
const exceptions = loadBundleBudgetExceptions(
  new URL('../../../.gate-config/bundle-budget-exceptions.yaml', import.meta.url),
);
const allowance = budget.allowanceKb ?? 0;
const log = readFileSync(logPath, 'utf8');

/** "1.53 kB" -> 1.53, "993 B" -> 0.97, "1.2 MB" -> 1228.8 (kB). A route
 *  that grows into MB must be measured, never silently dropped. */
function toKb(text) {
  const match = /^([\d.]+)\s*(MB|kB|B)$/.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1]);
  if (match[2] === 'MB') return Math.round(value * 1024 * 10) / 10;
  return match[2] === 'kB' ? value : Math.round((value / 1024) * 10) / 10;
}

const routes = new Map();
let shared = null;

for (const raw of log.split('\n')) {
  const line = raw.replace(/\x1b\[[0-9;]*m/g, '').replace(/^\S+Z\s/, '');
  const sharedMatch = /First Load JS shared by all\s+([\d.]+ (?:MB|kB|B))/.exec(line);
  if (sharedMatch) {
    shared = toKb(sharedMatch[1]);
    continue;
  }
  // ├ ● /[locale]/cars    1.53 kB    120 kB    1m    1y
  const routeMatch = /[├└┌│ ]*[●ƒ○]\s+(\/\S*)\s+([\d.]+ (?:MB|kB|B))\s+([\d.]+ (?:MB|kB|B))/.exec(
    line,
  );
  if (routeMatch) {
    const [, route, , firstLoad] = routeMatch;
    const kb = toKb(firstLoad);
    if (kb !== null && !routes.has(route)) routes.set(route, kb);
  }
}

if (routes.size === 0 || shared === null) {
  console.error(
    `bundle budget: could not read the route table from ${logPath}. ` +
      'Refusing to pass a gate that measured nothing.',
  );
  process.exit(1);
}

const failures = [];
const rows = [];

const sharedLimit = budget.sharedKb;
if (typeof sharedLimit === 'number' && shared > sharedLimit) {
  failures.push(`shared first-load JS ${shared} kB > ${sharedLimit} kB`);
}
rows.push(['(shared by all routes)', shared, sharedLimit ?? '-', failures.length === 0]);

const known = budget.routes ?? {};
for (const [route, kb] of [...routes].sort(([a], [b]) => a.localeCompare(b))) {
  const verdict = judgeRoute({ route, kb, baseline: known[route], allowance, exceptions });
  if (!verdict.pass) failures.push(verdict.message);
  rows.push([route, kb, verdict.limit ?? 'none', verdict.pass]);
}

/* A baseline or approved exception for a route the build no longer emits
   is stale policy: it would silently re-approve a future route of the same
   name at an old size. Fail until it is removed deliberately. */
for (const route of Object.keys(known)) {
  if (!routes.has(route))
    failures.push(
      `${route} has a baseline but no route in the build log; remove the stale baseline`,
    );
}
for (const route of exceptions.keys()) {
  if (!routes.has(route))
    failures.push(
      `${route} has a bundle exception but no route in the build log; remove the stale exception`,
    );
}

const width = Math.max(...rows.map((r) => r[0].length));
for (const [route, kb, limit, ok] of rows) {
  console.log(
    `${ok ? 'PASS' : 'FAIL'} ${route.padEnd(width)} ${String(kb).padStart(6)} kB  limit ${limit}`,
  );
}

if (failures.length > 0) {
  console.error(`\nbundle budget: ${failures.length} breach(es)`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}
console.log(`\nbundle budget: ${routes.size} routes within baseline + ${allowance} kB`);
