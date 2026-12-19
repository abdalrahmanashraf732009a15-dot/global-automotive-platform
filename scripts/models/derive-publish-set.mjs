#!/usr/bin/env node
/**
 * Derive the publish list from the gate's verdicts (order 097, section 8).
 *
 *   node scripts/models/derive-publish-set.mjs            # what would change
 *   node scripts/models/derive-publish-set.mjs --write    # write publish-set.json
 *
 * The publish list is the one place that decides what the catalogue ships, and it is
 * derived, never hand-edited:
 *
 *   flat       measured base-colour texture share at or below 0.24 (order 084)
 *   published  a gate verdict of `accepted`, and not flat
 *   excluded   a gate verdict of `rejected` or `blocked`, with the reasons it gave
 *   pending    no verdict yet — the row was measured after the last gate run
 *
 * It refuses to write a list with nothing published: a gate that accepts nothing is a gate
 * that has not been fixed yet, not a catalogue with no models.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const write = process.argv.includes('--write');
const ROOT = new URL('../../', import.meta.url).pathname;
const MANIFEST = `${ROOT}data/3d-sourcing/catalogue-manifest.json`;
const ROWS = `${ROOT}data/3d-sourcing/gate-rows.json`;
const PUBLISH = `${ROOT}data/3d-sourcing/publish-set.json`;

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const gate = JSON.parse(readFileSync(ROWS, 'utf8'));
const current = JSON.parse(readFileSync(PUBLISH, 'utf8'));

const published = [];
const excluded = [];
const flat = [];
const pending = [];
const problems = [];

for (const asset of manifest.assets) {
  const row = gate.rows?.[asset.id];
  const share = asset.textureShare;
  if (asset.textured === false || (typeof share === 'number' && share <= 0.24)) {
    flat.push({
      id: asset.id,
      textureShare: share ?? null,
      reason: 'measured base-colour texture share at or below 0.24 — flat body (order 084)',
    });
    continue;
  }
  if (!row) {
    pending.push({
      id: asset.id,
      textureShare: share ?? null,
      reason: 'measured, and no gate verdict has been recorded for it yet',
    });
    continue;
  }
  const verdict = row.gate ?? {};
  if (verdict.status === 'accepted') {
    published.push(asset.id);
    continue;
  }
  if (verdict.status === 'rejected' || verdict.status === 'blocked') {
    excluded.push({
      id: asset.id,
      gateStatus: verdict.status,
      gateScore: verdict.score ?? null,
      gateReasons: verdict.reasons ?? [],
      reason: 'the gate verdict refuses this row',
    });
    continue;
  }
  problems.push(`${asset.id}: a gate status of ${JSON.stringify(verdict.status)} is not a verdict`);
}

if (published.length === 0) {
  problems.push(
    'no row carries an accepted verdict: the gate has not been re-run since its rules were ' +
      'fixed, so there is nothing to publish and nothing to write',
  );
}

/* Keep the manifest's order: it is the order the catalogue was built in. */
const order = manifest.assets.map((a) => a.id);
const byOrder = (a, b) => order.indexOf(a.id) - order.indexOf(b.id);
published.sort((a, b) => order.indexOf(a) - order.indexOf(b));
excluded.sort(byOrder);
flat.sort(byOrder);
pending.sort(byOrder);

const next = {
  ...current,
  sources: {
    ...current.sources,
    gateVerdictAsOf: gate.generatedAt ?? current.sources?.gateVerdictAsOf ?? null,
  },
  counts: {
    measured: manifest.assets.length,
    published: published.length,
    excluded: excluded.length,
    flat: flat.length,
    readmittedPendingGate: pending.length,
  },
  published,
  excluded,
  flat,
  readmittedPendingGate: pending,
};

if (problems.length > 0) {
  console.error('refusing to derive a publish list:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

const before = {
  published: (current.published ?? []).length,
  excluded: (current.excluded ?? []).length,
  flat: (current.flat ?? []).length,
  pending: (current.readmittedPendingGate ?? []).length,
};
const entered = published.filter((id) => !(current.published ?? []).includes(id));
const left = (current.published ?? []).filter((id) => !published.includes(id));

if (!write) {
  console.log(
    JSON.stringify(
      { wrote: false, before, after: next.counts, entering: entered, leaving: left },
      null,
      2,
    ),
  );
  process.exit(0);
}

writeFileSync(PUBLISH, `${JSON.stringify(next, null, 2)}\n`);
console.log(
  JSON.stringify(
    { wrote: true, before, after: next.counts, entering: entered, leaving: left },
    null,
    2,
  ),
);
