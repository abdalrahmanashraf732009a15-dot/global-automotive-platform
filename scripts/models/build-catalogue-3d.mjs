#!/usr/bin/env node
/**
 * Build the two published catalogue files from the measurement, through the publish list.
 *
 *   node scripts/models/build-catalogue-3d.mjs [--check]
 *
 *   data/3d-sourcing/catalogue-manifest.json   what was measured and sourced (the source of truth)
 *   data/3d-sourcing/gate-rows.json            what the gate said about each row
 *   data/3d-sourcing/publish-set.json          which rows are published, and why the others are not
 *        |
 *        +-> apps/web/src/data/catalogue-3d.json        the catalogue page reads this
 *        +-> apps/web/public/models/asset_manifest.json the studio loads this
 *
 * The publish list is a file a reviewer can read in one screen: every measured row appears
 * there exactly once, as published or with the reason it is not. That is the whole point.
 * The previous way of changing the count was `apply-scenario.mjs 72|81`, which recomputed
 * acceptance inside itself — a second gate, deciding the interior question the real gate had
 * already answered — so the number on the site could move without the gate being consulted.
 *
 * --check writes nothing and exits 1 when the committed files differ from what this would
 * build, so CI can hold the published files to their sources.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { roleOf } from '../../apps/web/scripts/asset-manifest-lib.mjs';

const check = process.argv.includes('--check');
const ROOT = new URL('../../', import.meta.url).pathname;
const MANIFEST = `${ROOT}data/3d-sourcing/catalogue-manifest.json`;
const ROWS = `${ROOT}data/3d-sourcing/gate-rows.json`;
const PUBLISH = `${ROOT}data/3d-sourcing/publish-set.json`;
const CATALOGUE = `${ROOT}apps/web/src/data/catalogue-3d.json`;

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const gate = JSON.parse(readFileSync(ROWS, 'utf8'));
const publish = JSON.parse(readFileSync(PUBLISH, 'utf8'));
const committed = JSON.parse(readFileSync(CATALOGUE, 'utf8'));

const problems = [];
const byId = new Map(manifest.assets.map((a) => [a.id, a]));
/* `published` is a list of ids; the other three carry the reason beside the id. */
const idOf = (entry) => (typeof entry === 'string' ? entry : entry?.id);
const published = (publish.published ?? []).map(idOf);
const excluded = (publish.excluded ?? []).map(idOf);
const flat = (publish.flat ?? []).map(idOf);
const pending = (publish.readmittedPendingGate ?? []).map(idOf);

if (published.length === 0) {
  problems.push('the publish list is empty: a catalogue with no models is not a publication');
}

/* Every measured row is accounted for exactly once. This is the reconciliation the review
   asked for, enforced instead of described. */
const seen = new Map();
for (const [list, ids] of [
  ['published', published],
  ['excluded', excluded],
  ['flat', flat],
  ['readmittedPendingGate', pending],
]) {
  for (const id of ids) {
    if (!byId.has(id)) problems.push(`${list}: ${id} is not in the catalogue manifest`);
    if (seen.has(id)) problems.push(`${id} appears twice: ${seen.get(id)} and ${list}`);
    seen.set(id, list);
  }
}
for (const asset of manifest.assets) {
  if (!seen.has(asset.id)) problems.push(`${asset.id} is measured but no publish list mentions it`);
}
if (seen.size !== manifest.assets.length && problems.length === 0) {
  problems.push(`${seen.size} ids listed against ${manifest.assets.length} measured`);
}

/* A flat body is not published, whatever else says otherwise (order 084). */
for (const id of published) {
  const asset = byId.get(id);
  if (asset && asset.textured === false) {
    problems.push(
      `${id} is published but its measured base-colour texture share is below the flat threshold`,
    );
  }
}

/* ------------------------------------------------------------------ catalogue-3d.json */
/* The node roles are recomputed from the names with the one dictionary the gate and the
   studio share (order 083). The committed manifest carried roles from the prefix-only
   version, so eight models listed their interior meshes as `other` while the file plainly
   had them: the studio then offered no interior camera on a car with an interior. */
const withRoles = (lods) =>
  lods.map((lod) => ({
    ...lod,
    nodes: (lod.nodes ?? []).map((node) => ({ name: node.name, role: roleOf(node.name) })),
  }));

const assets = published.map((id) => {
  const source = byId.get(id);
  const row = gate.rows?.[id];
  const asset = { ...source, lods: withRoles(source.lods ?? []) };
  const hasInterior = asset.lods.some((lod) => lod.nodes.some((n) => n.role === 'interior'));
  asset.studioTier = hasInterior ? 'full' : 'exterior';
  if (row?.studioTier && row.studioTier !== asset.studioTier) {
    problems.push(
      `${id}: the gate recorded studioTier ${row.studioTier} but its own node names say ${asset.studioTier}`,
    );
  }
  if (source.rotationFix) asset.rotationFix = source.rotationFix;
  return asset;
});

const catalogue = {
  schemaVersion: committed.schemaVersion ?? 1,
  units: committed.units ?? 'metres',
  coordinateSystem: committed.coordinateSystem,
  baseUrl: committed.baseUrl ?? manifest.baseUrl,
  notes: committed.notes,
  count: assets.length,
  publishSet: {
    source: 'data/3d-sourcing/publish-set.json',
    rule: publish.rule,
    measured: manifest.assets.length,
    published: assets.length,
    excluded: excluded.length,
    flat: flat.length,
    readmittedPendingGate: pending.length,
  },
  assets,
};

/* ------------------------------------------------------------------ asset_manifest.json */
/* This builder does not write the studio manifest. `apps/web/scripts/gen-asset-manifest.mjs`
   owns that file: it derives the catalogue entries from this one, recomputes the local demo
   assets from the GLB files in public/models, and its `--check` is what CI runs. Two writers
   for one generated file is how the committed copy drifted from its generator once already
   (the rotationFix key landed after studioTier instead of before lods), so there is one. */
const STUDIO_MANIFEST_NEXT = 'node apps/web/scripts/gen-asset-manifest.mjs';

/* Every problem is collected before this point: the list checks, the flat check, and the
   studioTier disagreement found while the assets are built. This used to sit above the build,
   so a conflict discovered during it was pushed to a list nobody read afterwards: the build
   succeeded and `--check` said "in sync" while `volkswagen-passat--new` shipped with a tier
   its own gate record contradicted. */
if (problems.length > 0) {
  console.error('refusing to build the catalogue:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

const format = (value) => `${JSON.stringify(value, null, 2)}\n`;
const catalogueText = format(catalogue);

if (check) {
  /* Compared as data, not as text: the committed files are formatted by prettier, and a
     formatting difference is not a content difference. `prettier --check` owns that one.
     The studio manifest has its own check, `gen-asset-manifest.mjs --check`. */
  const same =
    JSON.stringify(JSON.parse(readFileSync(CATALOGUE, 'utf8'))) === JSON.stringify(catalogue);
  if (!same) {
    console.error(`catalogue-3d.json is not what its sources produce: ${CATALOGUE}`);
    process.exit(1);
  }
  console.log(`in sync: ${assets.length} published models`);
  process.exit(0);
}

writeFileSync(CATALOGUE, catalogueText);
console.log(
  JSON.stringify(
    {
      measured: manifest.assets.length,
      published: assets.length,
      excluded: excluded.length,
      flat: flat.length,
      readmittedPendingGate: pending.length,
      next: `npx prettier --write apps/web/src/data/catalogue-3d.json && ${STUDIO_MANIFEST_NEXT}`,
    },
    null,
    2,
  ),
);
