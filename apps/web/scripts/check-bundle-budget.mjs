// First-load JS budget: fails when a route's first-load JS, or the chunk shared by every route,
// grows past its baseline plus the allowance in bundle-budget.json.
//
// The numbers come from the `next build` route table, which CI already captures to
// /tmp/web-build.log for the job summary. Parsing that table rather than .next/manifest.json keeps
// the gate on the same numbers a reviewer sees in the summary.
//
// Usage: node apps/web/scripts/check-bundle-budget.mjs [build-log] [budget-json]
import { readFileSync } from 'node:fs';

const logPath = process.argv[2] ?? '/tmp/web-build.log';
const budgetPath = process.argv[3] ?? new URL('../bundle-budget.json', import.meta.url).pathname;

const budget = JSON.parse(readFileSync(budgetPath, 'utf8'));
const allowance = budget.allowanceKb ?? 0;
const log = readFileSync(logPath, 'utf8');

/** "1.53 kB" -> 1.53, "993 B" -> 0.97 (kB, one decimal). */
function toKb(text) {
  const match = /^([\d.]+)\s*(kB|B)$/.exec(text.trim());
  if (!match) return null;
  const value = Number(match[1]);
  return match[2] === 'kB' ? value : Math.round((value / 1024) * 10) / 10;
}

const routes = new Map();
let shared = null;

for (const raw of log.split('\n')) {
  const line = raw.replace(/\x1b\[[0-9;]*m/g, '').replace(/^\S+Z\s/, '');
  const sharedMatch = /First Load JS shared by all\s+([\d.]+ (?:kB|B))/.exec(line);
  if (sharedMatch) {
    shared = toKb(sharedMatch[1]);
    continue;
  }
  // ├ ● /[locale]/cars    1.53 kB    120 kB    1m    1y
  const routeMatch = /[├└┌│ ]*[●ƒ○]\s+(\/\S*)\s+([\d.]+ (?:kB|B))\s+([\d.]+ (?:kB|B))/.exec(line);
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
  const baseline = known[route];
  if (typeof baseline !== 'number') {
    failures.push(
      `${route} (${kb} kB) has no baseline in bundle-budget.json; add one deliberately`,
    );
    rows.push([route, kb, 'none', false]);
    continue;
  }
  const limit = baseline + allowance;
  const ok = kb <= limit;
  if (!ok) failures.push(`${route} ${kb} kB > ${limit} kB (baseline ${baseline} + ${allowance})`);
  rows.push([route, kb, limit, ok]);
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
