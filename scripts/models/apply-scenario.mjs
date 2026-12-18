// Flip the catalogue between the two scenarios the order left open (order 096).
//
//   node scripts/models/apply-scenario.mjs 72    # catalogue = the rows the gate accepts
//   node scripts/models/apply-scenario.mjs 81    # catalogue = every row that survived the
//                                                # texture and render refusals
//
// Both scenarios are computed from the same measurement — `data/3d-sourcing/gate-rows.json`
// and the gate itself — so neither is a hand edit. The difference is one question: does an
// absent interior count against a model, or not?
//
//   72: interior is scored, so a row with none earns 0 of its 20 and 41/69 is 59% — nine rows
//       fail on geometry and the catalogue holds the 72 the gate passes.
//   81: interior is not scored at all, so the same rows measure 41/49 — 84% — and all 81 stay.
//
// Rows removed by an earlier run are recovered from the commit named by --from, so the script
// is idempotent in both directions: 72 -> 81 -> 72 leaves the same files.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { evaluate } from './gate.mjs';

const scenario = process.argv[2];
if (!['72', '81'].includes(scenario)) {
  console.error('usage: node scripts/models/apply-scenario.mjs <72|81> [--from REF]');
  process.exit(1);
}
const fromAt = process.argv.indexOf('--from');
const FROM = fromAt === -1 ? 'bdeb73d8' : process.argv[fromAt + 1];

const ROOT = new URL('../../', import.meta.url).pathname;
const CATALOGUE = `${ROOT}apps/web/src/data/catalogue-3d.json`;
const MANIFEST = `${ROOT}apps/web/public/models/asset_manifest.json`;
const ROWS = `${ROOT}data/3d-sourcing/gate-rows.json`;

const gitShow = (path) =>
  execSync(`git -C ${ROOT} show ${FROM}:${path}`, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });

const gate = JSON.parse(readFileSync(ROWS, 'utf8'));
const fullCatalogue = JSON.parse(gitShow('apps/web/src/data/catalogue-3d.json'));
const fullManifest = JSON.parse(gitShow('apps/web/public/models/asset_manifest.json'));

/** Every row the gate accepts, measured from the raw inputs. */
function acceptedIds() {
  const byId = Object.fromEntries(fullCatalogue.assets.map((a) => [a.id, a]));
  const accepted = [];
  for (const [id, row] of Object.entries(gate.rows)) {
    const asset = byId[id] ?? {};
    const verdict = evaluate({
      metadata: {
        title: asset.car ?? id,
        tags: row.tags,
        description: row.description,
        author: asset.source?.author ?? null,
        modelYear: row.modelYear,
        sourceUrl: row.sourceUrl,
        genericBody: row.brandRiskMeasured?.measured ? row.brandRiskMeasured.value : undefined,
      },
      licence: { slug: row.licence?.slug, label: row.licence?.label, url: row.licence?.url },
      inspection: { ...row.inspection, hasInterior: row.studioTier === 'full', interiorNodes: [] },
      review: row.review,
      targetYear: null,
    });
    if (verdict.status === 'accepted') accepted.push(id);
  }
  return accepted;
}

const targetIds = scenario === '72' ? new Set(acceptedIds()) : new Set(Object.keys(gate.rows));
if (scenario === '81' && targetIds.size !== 81) {
  console.error(`refusing: the measurement holds ${targetIds.size} rows, not 81`);
  process.exit(1);
}

const catalogue = JSON.parse(readFileSync(CATALOGUE, 'utf8'));
const catalogueById = new Map(catalogue.assets.map((a) => [a.id, a]));
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const manifestById = new Map(manifest.assets.map((a) => [a.id, a]));

/* Keep the file's own order: the order the catalogue was built in, not the measurement's. */
const order = fullCatalogue.assets.map((a) => a.id).filter((id) => targetIds.has(id));
const assets = order.map((id) => {
  const asset =
    catalogueById.get(id) ?? structuredClone(fullCatalogue.assets.find((a) => a.id === id));
  asset.studioTier = gate.rows[id].studioTier;
  return asset;
});
catalogue.assets = assets;
catalogue.count = assets.length;
writeFileSync(CATALOGUE, `${JSON.stringify(catalogue, null, 2)}\n`);

const local = manifest.assets.filter(
  (a) =>
    !catalogueById.has(a.id) &&
    !fullManifest.assets.some((f) => f.id === a.id && catalogueById.has(f.id)),
);
const manifestOrder = fullManifest.assets
  .map((a) => a.id)
  .filter((id) => targetIds.has(id) || local.some((l) => l.id === id));
manifest.assets = manifestOrder.map((id) => {
  const entry =
    manifestById.get(id) ?? structuredClone(fullManifest.assets.find((a) => a.id === id));
  return entry;
});
writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);

console.log(
  `scenario ${scenario}: catalogue ${assets.length}, manifest ${manifest.assets.length} ` +
    `(from ${FROM})`,
);
/* Both files are written by JSON.stringify and the repository is formatted by prettier, so
   run prettier on them afterwards or the diff is formatting noise. */
console.log(
  'next: npx prettier --write apps/web/src/data/catalogue-3d.json apps/web/public/models/asset_manifest.json',
);
