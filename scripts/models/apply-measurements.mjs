#!/usr/bin/env node
/**
 * Write what the files actually contain back into the records that describe them.
 *
 *   node scripts/models/measure-glb.mjs --manifest data/3d-sourcing/catalogue-manifest.json \
 *     --dir /path/to/models --out /tmp/measurements.json
 *   node scripts/models/apply-measurements.mjs --measurements /tmp/measurements.json [--write]
 *
 * The measurement pass reads the published GLB files; this pass carries its numbers into
 * the three records that claimed numbers of their own:
 *
 *   data/3d-sourcing/catalogue-manifest.json   textureShare, textured, materials, bytes
 *   data/3d-sourcing/gate-rows.json            inspection.imageCount / materialCount /
 *                                              textureShare / hasInterior, and the drop list
 *   data/3d-sourcing/texture-share.json        the whole file, regenerated
 *
 * Without --write it prints what it would change and writes nothing. It refuses to apply a
 * measurement whose file did not hash to the record's sha256: a measurement of the wrong
 * bytes is not a correction.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name, fallback = null) => {
  const i = args.indexOf(name);
  return i === -1 ? fallback : args[i + 1];
};

const measurementsPath = value('--measurements');
if (!measurementsPath) {
  console.error(
    'usage: node scripts/models/apply-measurements.mjs --measurements <file> [--write]',
  );
  process.exit(2);
}
const write = flag('--write');

const ROOT = new URL('../../', import.meta.url).pathname;
const MANIFEST = `${ROOT}data/3d-sourcing/catalogue-manifest.json`;
const ROWS = `${ROOT}data/3d-sourcing/gate-rows.json`;
const SHARES = `${ROOT}data/3d-sourcing/texture-share.json`;

const measured = JSON.parse(readFileSync(measurementsPath, 'utf8'));
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const gate = JSON.parse(readFileSync(ROWS, 'utf8'));

/** Flat body: the share of materials that paint their base colour from a texture, at or
 *  below the order-084 threshold. The same rule the drop list applies, applied to the
 *  measurement instead of to a recorded number. */
const FLAT_AT_OR_BELOW = 0.24;

const byIdLevel = new Map();
for (const f of measured.files) byIdLevel.set(`${f.id}@${f.level}`, f);

const problems = [];
const changed = { manifest: 0, rows: 0, shares: 0 };

/* ---------------------------------------------------------------- catalogue manifest */
const awaiting = [];
for (const asset of manifest.assets ?? []) {
  const high = byIdLevel.get(`${asset.id}@0`);
  if (!high) {
    problems.push(`${asset.id}: no high LOD in the measurement`);
    continue;
  }
  if (high.hashMatches === false) {
    problems.push(`${asset.id}: the measured file does not match the recorded sha256`);
    continue;
  }
  const before = {
    textureShare: asset.textureShare,
    textured: asset.textured,
    materials: asset.materials,
    texturedMaterials: asset.texturedMaterials,
  };
  asset.textureShare = high.textureShare;
  asset.textured = high.textureShare !== null && high.textureShare >= 0.25;
  asset.materials = high.materialCount;
  asset.texturedMaterials = high.texturedMaterials;
  asset.textureShareMeasuredFrom = { file: high.file, sha256: high.sha256 };
  if (asset.textureShare !== before.textureShare || asset.textured !== before.textured) {
    changed.manifest += 1;
  }
  if (asset.textured === false) awaiting.push(asset.id);

  /* A recorded byte count that disagrees with the bytes whose hash it also records is a
     typo, not a different file: the hash is the identity, so the count follows the file. */
  for (const lod of asset.lods ?? []) {
    const m = byIdLevel.get(`${asset.id}@${lod.level}`);
    if (!m || m.hashMatches !== true) continue;
    if (lod.bytes !== m.bytes) {
      lod.bytes = m.bytes;
      changed.manifest += 1;
    }
    if (lod.sha256 && lod.sha256 !== m.sha256) {
      problems.push(`${asset.id} LOD${lod.level}: sha256 disagrees with the measured file`);
    }
  }
}
manifest.awaitingReplacement = awaiting;
manifest.textureShareMethod =
  'measured from the published high GLB: materials whose base colour comes from a texture ' +
  '(pbrMetallicRoughness.baseColorTexture or KHR_materials_pbrSpecularGlossiness.diffuseTexture) ' +
  'over all materials in the file. Counted from the file, never from a listing.';

/* ---------------------------------------------------------------------- gate rows */
for (const [id, row] of Object.entries(gate.rows ?? {})) {
  const high = byIdLevel.get(`${id}@0`);
  if (!high) {
    problems.push(`${id}: no high LOD in the measurement`);
    continue;
  }
  if (high.hashMatches === false) {
    problems.push(`${id}: the measured file does not match the recorded sha256`);
    continue;
  }
  const inspection = row.inspection ?? {};
  const before = JSON.stringify({
    imageCount: inspection.imageCount,
    materialCount: inspection.materialCount,
    hasInterior: inspection.hasInterior,
  });
  inspection.imageCount = high.imageCount;
  inspection.materialCount = high.materialCount;
  inspection.texturedMaterials = high.texturedMaterials;
  inspection.textureShare = high.textureShare;
  /* The field the score reads and the record did not carry: 81 of 81 rows were missing it,
     so the gate scored every row with `hasInterior: undefined` and the catalogue decided
     the interior question a second time, outside the gate. */
  inspection.hasInterior = high.hasInterior;
  /* The names the watermark scan found, so the gate reads the file's own answer instead of
     treating a missing field as a clean one. */
  inspection.watermarkHints = high.watermarkHints ?? [];
  inspection.bytes = high.bytes;
  inspection.triangles = high.triangles;
  inspection.meshCount = high.meshCount;
  inspection.emptyPrimitives = high.emptyPrimitives;
  inspection.measuredAt = measured.measuredAt;
  inspection.measuredFrom = high.file;
  row.inspection = inspection;
  const after = JSON.stringify({
    imageCount: inspection.imageCount,
    materialCount: inspection.materialCount,
    hasInterior: inspection.hasInterior,
  });
  if (before !== after) changed.rows += 1;
}

/* The drop list, re-decided on the measurement rather than on the recorded number. */
const dropped = [];
for (const entry of gate.dropped ?? []) {
  const high = byIdLevel.get(`${entry.id}@0`);
  if (!high) {
    dropped.push({ ...entry, measured: null, decision: 'unmeasured' });
    continue;
  }
  const flat = high.textureShare !== null && high.textureShare <= FLAT_AT_OR_BELOW;
  dropped.push({
    id: entry.id,
    recordedReason: entry.reason,
    recordedTextureShare: entry.textureShare ?? null,
    measuredTextureShare: high.textureShare,
    measuredMaterials: high.materialCount,
    measuredFrom: { file: high.file, sha256: high.sha256 },
    decision: flat ? 'stays-dropped' : 'readmitted-pending-gate',
  });
}
gate.dropped = dropped;
gate.measurement = {
  measuredAt: measured.measuredAt,
  script: 'scripts/models/measure-glb.mjs',
  appliedBy: 'scripts/models/apply-measurements.mjs',
  filesNamed: measured.summary.filesNamed,
  filesRead: measured.summary.filesRead,
  hashMismatch: measured.summary.hashMismatch,
  flatAtOrBelow: FLAT_AT_OR_BELOW,
  note:
    'inspection.* and the drop decisions below are the measurement of the published file. ' +
    'The gate verdicts in rows[].gate are left exactly as they were recorded: re-deciding ' +
    'them is the gate run\u2019s job, not the measurement pass\u2019s.',
};

/* ------------------------------------------------------------------ texture share file */
const shares = (manifest.assets ?? []).map((asset) => {
  const high = byIdLevel.get(`${asset.id}@0`);
  return {
    id: asset.id,
    materials: high?.materialCount ?? null,
    textured: high?.texturedMaterials ?? null,
    share: high?.textureShare ?? null,
    file: high?.file ?? null,
    sha256: high?.sha256 ?? null,
  };
});
changed.shares = shares.length;

if (problems.length > 0) {
  console.error('refusing to apply:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

const report = {
  filesRead: measured.summary.filesRead,
  manifestEntriesUpdated: changed.manifest,
  gateRowsUpdated: changed.rows,
  textureShareEntries: changed.shares,
  awaitingReplacement: awaiting.length,
  dropped: dropped.length,
  readmitted: dropped.filter((d) => d.decision === 'readmitted-pending-gate').length,
};

if (!write) {
  console.log(JSON.stringify({ ...report, wrote: false }, null, 2));
  process.exit(0);
}

writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(ROWS, `${JSON.stringify(gate, null, 2)}\n`);
writeFileSync(SHARES, `${JSON.stringify(shares, null, 2)}\n`);
console.log(JSON.stringify({ ...report, wrote: true }, null, 2));
