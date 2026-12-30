#!/usr/bin/env node
/**
 * Order 084 — the disputed catalogue numbers, recomputed.
 *
 * Five numbers were in circulation for the same catalogue: 113, 111, 101, 81, 78, 72, and now
 * 15. This script recomputes every one of them from the repository itself — historical counts
 * from the commits that held them, current counts from the files on disk — and prints the
 * difference between each step by model id. It exits non-zero when any relationship the
 * reconciliation report claims does not hold, so the report can be re-verified by running it.
 *
 * Usage:  node scripts/audit/084-count-reconciliation.mjs [--repo <path>]
 * Default repo is the current working directory. Read-only: it runs `git show` and `fs.readFile`.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const argRepo = process.argv.indexOf('--repo');
const repo = argRepo === -1 ? process.cwd() : process.argv[argRepo + 1];

const MANIFEST = 'data/3d-sourcing/catalogue-manifest.json';
const GATE_ROWS = 'data/3d-sourcing/gate-rows.json';
const PUBLISH_SET = 'data/3d-sourcing/publish-set.json';
const CATALOGUE_3D = 'apps/web/src/data/catalogue-3d.json';
const ASSET_MANIFEST = 'apps/web/public/models/asset_manifest.json';

const git = (...args) =>
  execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const atCommit = (commit, path) => JSON.parse(git('show', `${commit}:${path}`));
const onDisk = (path) => JSON.parse(readFileSync(join(repo, path), 'utf8'));

const ids = (doc) => {
  const assets = doc.assets ?? [];
  return new Set(Array.isArray(assets) ? assets.map((a) => a.id) : Object.keys(assets));
};

const problems = [];
const check = (label, ok, detail) => {
  if (!ok) problems.push(`${label}: ${detail}`);
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
};

console.log(`repo: ${repo}`);
console.log('\n== historical manifest counts, read from the commits that held them');

const history = [
  ['2c1ad68f', 'the 17 Dec manifest, before the hull and flat-body refusals'],
  ['91d4dc4d', 'the same manifest at the second 17 Dec commit'],
  ['eb1eaf79', 'after the two hull models were refused'],
  ['bc704ad1', 'after the ten texture-rule refusals'],
];
const seen = [];
for (const [commit, what] of history) {
  const doc = atCommit(commit, MANIFEST);
  const set = ids(doc);
  seen.push({ commit, set, count: doc.count ?? set.size });
  console.log(`  ${commit}  count=${doc.count}  ids=${set.size}  (${what})`);
  if (doc.count !== set.size) problems.push(`${commit}: count ${doc.count} != ${set.size} ids`);
}
for (let i = 1; i < seen.length; i += 1) {
  const prev = seen[i - 1];
  const cur = seen[i];
  const removed = [...prev.set].filter((id) => !cur.set.has(id)).sort();
  const added = [...cur.set].filter((id) => !prev.set.has(id)).sort();
  console.log(
    `  ${prev.count} -> ${cur.count}: removed ${removed.length}, added ${added.length}` +
      (removed.length ? `\n    removed: ${removed.join(', ')}` : '') +
      (added.length ? `\n    added: ${added.join(', ')}` : ''),
  );
}

console.log('\n== current files on disk');
const manifest = onDisk(MANIFEST);
const gateRows = onDisk(GATE_ROWS);
const publishSet = onDisk(PUBLISH_SET);
const catalogue = onDisk(CATALOGUE_3D);
const assets = onDisk(ASSET_MANIFEST);

const measured = manifest.count;
const gateCatalogue = gateRows.counts.catalogue;
const dropped = gateRows.counts.dropped;
const published = publishSet.counts.published;
const flat = publishSet.counts.flat;
const excluded = publishSet.counts.excluded;
const readmitted = publishSet.counts.readmittedPendingGate;
const shipped = catalogue.count;
const studioAssets = (assets.assets ?? []).length;

console.log(`  catalogue-manifest.json      measured   = ${measured}`);
console.log(`  gate-rows.json               catalogue  = ${gateCatalogue}  dropped = ${dropped}`);
console.log(
  `  gate verdicts                accepted   = ${gateRows.counts.gate.accepted}  rejected = ${gateRows.counts.gate.rejected}`,
);
console.log(
  `  publish-set.json             published  = ${published}  flat = ${flat}  excluded = ${excluded}  readmitted = ${readmitted}`,
);
console.log(`  catalogue-3d.json            published  = ${shipped}`);
console.log(`  asset_manifest.json          assets     = ${studioAssets}`);

console.log('\n== the relationships the reconciliation report claims');
check(
  'measured = gate catalogue + dropped',
  measured === gateCatalogue + dropped,
  `${measured} = ${gateCatalogue} + ${dropped}`,
);
check(
  'gate catalogue = accepted + rejected',
  gateCatalogue === gateRows.counts.gate.accepted + gateRows.counts.gate.rejected,
  `${gateCatalogue} = ${gateRows.counts.gate.accepted} + ${gateRows.counts.gate.rejected}`,
);
check(
  'publish-set partitions the measured set',
  published + flat + excluded + readmitted === measured,
  `${published} + ${flat} + ${excluded} + ${readmitted} = ${measured}`,
);
check('catalogue-3d publishes the publish-set', shipped === published, `${shipped} = ${published}`);

const publishedIds = new Set(publishSet.published);
const shippedIds = ids(catalogue);
const missing = [...publishedIds].filter((id) => !shippedIds.has(id));
check('every published id is in catalogue-3d', missing.length === 0, missing.join(', '));

const localAssets = new Set(publishSet.localAssets ?? []);
check(
  'asset manifest = published + the local demo assets',
  studioAssets === shipped + localAssets.size,
  `${studioAssets} = ${shipped} + ${localAssets.size}`,
);
check(
  'the studio manifest carries no unavailable flag',
  !JSON.stringify(assets).includes('"unavailable"'),
  'grep -c unavailable',
);

const gateRowsObj = gateRows.rows ?? {};
const gateIds = new Set(
  Array.isArray(gateRowsObj) ? gateRowsObj.map((r) => r.id) : Object.keys(gateRowsObj),
);
const notInGate = [...shippedIds].filter((id) => !gateIds.has(id));
check('every shipped id exists in the gate rows', notInGate.length === 0, notInGate.join(', '));

console.log('\n== 72 (the reviewed head) -> 15 (today)');
const reviewed = atCommit('2c44341e', CATALOGUE_3D);
console.log(`  catalogue-3d.json at 2c44341e = ${reviewed.count}`);
const gone = [...ids(reviewed)].filter((id) => !shippedIds.has(id)).sort();
console.log(`  dropped since: ${gone.length}${gone.length ? `\n    ${gone.join(', ')}` : ''}`);

console.log('\n== result');
if (problems.length) {
  for (const p of problems) console.log(`  FAIL  ${p}`);
  process.exit(1);
}
console.log('  every relationship holds');
