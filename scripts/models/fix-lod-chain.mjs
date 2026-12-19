#!/usr/bin/env node
/**
 * Make the LOD triangle chain mean what it says (order 097, section 7).
 *
 *   node scripts/models/fix-lod-chain.mjs [--write]
 *
 * `sourceTriangles` is documented as the count the level was simplified from. The pipeline
 * builds each LOD from the level above it (`input = path.join(outDir, best.file)` in
 * lods.mjs), so the chain has to be:
 *
 *   full.sourceTriangles  = the provider file's triangle count
 *   high.sourceTriangles  = full.sourceTriangles
 *   medium.sourceTriangles = high.triangles
 *   low.sourceTriangles    = medium.triangles
 *
 * The low level was written from the *high* count in 62 of 72 rows, so the recorded chain
 * claimed a simplification step that never happened — a low LOD that gained triangles
 * (101,901 from 87,122 on the Silverado). The number is a record of the build, not a
 * measurement of the file, so it is derived here rather than measured.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const write = process.argv.includes('--write');
const ROOT = new URL('../../', import.meta.url).pathname;
const MANIFEST = `${ROOT}data/3d-sourcing/catalogue-manifest.json`;

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const fixes = [];

for (const asset of manifest.assets ?? []) {
  const lods = [...(asset.lods ?? [])].sort((a, b) => a.level - b.level);
  for (let i = 0; i < lods.length; i += 1) {
    const expected =
      i === 0 ? (asset.source?.triangles ?? lods[0].sourceTriangles) : lods[i - 1].triangles;
    if (expected === undefined || expected === null) continue;
    if (lods[i].sourceTriangles === expected) continue;
    fixes.push({
      id: asset.id,
      level: lods[i].level,
      from: lods[i].sourceTriangles ?? null,
      to: expected,
    });
    lods[i].sourceTriangles = expected;
  }
}

const growing = (manifest.assets ?? []).filter((a) => {
  const l = [...(a.lods ?? [])].sort((x, y) => x.level - y.level);
  return l.length > 1 && l[l.length - 1].triangles > l[0].triangles * 0.4;
});

const summary = {
  wrote: write,
  rowsFixed: new Set(fixes.map((f) => f.id)).size,
  fieldsFixed: fixes.length,
  /* Reported, not fixed: a low LOD that keeps more than 40% of the high LOD's triangles is
     a rebuild in the exporter, not a manifest edit. */
  lod2Over40Pct: growing.length,
  lod2Over40PctIds: growing.map((a) => a.id),
};

if (!write) {
  console.log(JSON.stringify({ ...summary, plan: fixes.slice(0, 10) }, null, 2));
  process.exit(0);
}
writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify({ ...summary, plan: undefined }, null, 2));
