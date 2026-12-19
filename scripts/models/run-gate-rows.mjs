#!/usr/bin/env node
/**
 * Run the catalogue gate over the measured rows and record what it says.
 *
 *   node scripts/models/run-gate-rows.mjs            # what the gate would say
 *   node scripts/models/run-gate-rows.mjs --write     # record the verdicts in gate-rows.json
 *
 * `data/3d-sourcing/gate-rows.json` holds the measurement of each row; the verdict beside it
 * is a record of one gate run, and this is what re-runs it. The row is mapped into the gate's
 * own shape by `gate-input.mjs`, which throws on a hole rather than letting the gate judge an
 * empty field, and the interior comes from the measurement (`inspection.hasInterior`), never
 * from the studio tier: the tier is what the file is, the verdict is whether that is enough.
 *
 * The verdicts it writes are what `derive-publish-set.mjs` reads. Nothing here decides what
 * is published.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { evaluate } from './gate.mjs';
import { toGateInput } from './gate-input.mjs';

const write = process.argv.includes('--write');
const ROOT = new URL('../../', import.meta.url).pathname;
const ROWS = `${ROOT}data/3d-sourcing/gate-rows.json`;
const MANIFEST = `${ROOT}data/3d-sourcing/catalogue-manifest.json`;

const gateRows = JSON.parse(readFileSync(ROWS, 'utf8'));
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const byId = new Map(manifest.assets.map((a) => [a.id, a]));

let head = 'unknown';
try {
  head = execSync(`git -C ${ROOT} rev-parse HEAD`, { encoding: 'utf8' }).trim();
} catch {
  /* not in a git checkout: the run is still worth recording, without the commit */
}

const verdicts = [];
const problems = [];

for (const [id, row] of Object.entries(gateRows.rows)) {
  const asset = byId.get(id);
  if (!asset) {
    problems.push(`${id}: the row has no catalogue manifest entry`);
    continue;
  }
  const candidate = {
    id,
    title: asset.car ?? id,
    tags: row.tags,
    description: row.description,
    author: asset.source?.author ?? null,
    modelYear: row.modelYear,
    sourceUrl: row.sourceUrl,
    licence: row.licence,
    inspection: row.inspection,
    review: row.review,
    genericBody: row.brandRiskMeasured?.measured ? row.brandRiskMeasured.value : undefined,
  };
  let verdict;
  try {
    verdict = evaluate(toGateInput(candidate));
  } catch (error) {
    problems.push(`${id}: ${error.message}`);
    continue;
  }
  verdicts.push({ id, verdict });
}

const counts = { accepted: 0, pending: 0, rejected: 0, blocked: 0 };
for (const { verdict } of verdicts) {
  counts[verdict.status] = (counts[verdict.status] ?? 0) + 1;
}

const summary = {
  wrote: write,
  rows: verdicts.length,
  counts,
  accepted: verdicts.filter((v) => v.verdict.status === 'accepted').map((v) => v.id),
  byReason: {},
};
for (const { verdict } of verdicts) {
  for (const reason of verdict.reasons ?? []) {
    const key = reason.code ?? 'unknown';
    summary.byReason[key] = (summary.byReason[key] ?? 0) + 1;
  }
}

if (problems.length > 0) {
  console.error('refusing to record a gate run over rows it could not judge:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

if (!write) {
  console.log(JSON.stringify(summary, null, 2));
  process.exit(0);
}

const runAt = new Date().toISOString();
for (const { id, verdict } of verdicts) {
  const row = gateRows.rows[id];
  row.gate = {
    status: verdict.status,
    score: verdict.score,
    reasons: (verdict.reasons ?? []).map((r) =>
      r.detail ? `${r.code}: ${r.detail}` : String(r.code ?? r),
    ),
    runAt,
    gateHead: head,
  };
}
gateRows.gateRun = {
  runAt,
  script: 'scripts/models/run-gate-rows.mjs',
  gateHead: head,
  counts,
};
gateRows.counts = { ...gateRows.counts, gate: counts };
writeFileSync(ROWS, `${JSON.stringify(gateRows, null, 2)}\n`);
console.log(JSON.stringify({ ...summary, runAt, gateHead: head }, null, 2));
