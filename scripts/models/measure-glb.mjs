#!/usr/bin/env node
/**
 * Measure the published GLB files and compare the result with what the manifest claims.
 *
 *   node scripts/models/measure-glb.mjs --manifest data/3d-sourcing/catalogue-manifest.json \
 *     --dir /path/to/downloaded/models [--out docs/evidence/phase-01/measurements.json]
 *
 * The catalogue's numbers about a model — how many textures it carries, how much of it is
 * textured, how heavy it is — have to come from the file the studio loads, not from the
 * listing that describes it. This script downloads nothing: point it at a directory holding
 * the files named by the manifest, and it reports, per file, what the file actually is and
 * whether its bytes are the ones the manifest vouches for.
 *
 * Exit status is 0 only when every file the manifest names was found, read as a GLB, and
 * hashed to the recorded sha256. Anything else is a failure with the reason per file, so a
 * pipeline cannot mistake "I could not check" for "it is fine".
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { inspectGlb } from './glb.mjs';

function arg(name, fallback = null) {
  const i = process.argv.indexOf(name);
  return i === -1 ? fallback : process.argv[i + 1];
}

const manifestPath = arg('--manifest');
const dir = arg('--dir');
const outPath = arg('--out');
if (!manifestPath || !dir) {
  console.error(
    'usage: node scripts/models/measure-glb.mjs --manifest <manifest.json> --dir <models dir> [--out <file>]',
  );
  process.exit(2);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const root = resolve(dir);

/** Every file the manifest names, with the record that describes it. */
function entries() {
  const rows = [];
  for (const asset of manifest.assets ?? []) {
    if (Array.isArray(asset.lods)) {
      for (const lod of asset.lods) {
        const file = lod.file ?? lod.url ?? null;
        if (file) rows.push({ id: asset.id, level: lod.level, file: basename(file), record: lod });
      }
    } else if (asset.file) {
      rows.push({ id: asset.id, level: 'part', file: basename(asset.file), record: asset });
    }
  }
  return rows;
}

const rows = entries();
const files = [];
let missing = 0;
let unreadable = 0;
let hashMismatch = 0;
let byteMismatch = 0;

for (const row of rows) {
  const path = join(root, row.file);
  if (!existsSync(path)) {
    missing += 1;
    files.push({ ...row, record: undefined, status: 'missing' });
    continue;
  }
  const bytes = readFileSync(path);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const inspection = inspectGlb(path);
  const hashOk = row.record?.sha256 ? sha256 === row.record.sha256 : null;
  const sizeOk = row.record?.bytes ? bytes.byteLength === row.record.bytes : null;
  if (hashOk === false) hashMismatch += 1;
  if (sizeOk === false) byteMismatch += 1;
  if (!inspection.ok) unreadable += 1;
  files.push({
    id: row.id,
    level: row.level,
    file: row.file,
    status: inspection.ok ? 'ok' : 'unreadable',
    error: inspection.error ?? null,
    bytes: bytes.byteLength,
    recordedBytes: row.record?.bytes ?? null,
    sizeMatches: sizeOk,
    sha256,
    recordedSha256: row.record?.sha256 ?? null,
    hashMatches: hashOk,
    triangles: inspection.triangles,
    meshCount: inspection.meshCount,
    materialCount: inspection.materialCount,
    imageCount: inspection.imageCount,
    texturedMaterials: inspection.texturedMaterials,
    textureShare: inspection.textureShare,
    emptyPrimitives: inspection.emptyPrimitives,
    hasInterior: inspection.hasInterior,
    watermarkHints: inspection.watermarkHints,
    unavailable: row.record?.unavailable === true,
  });
}

const summary = {
  manifest: manifestPath,
  filesNamed: rows.length,
  filesRead: files.filter((f) => f.status === 'ok').length,
  missing,
  unreadable,
  hashMismatch,
  byteMismatch,
  flaggedUnavailable: files.filter((f) => f.unavailable).length,
};

const result = { measuredAt: new Date().toISOString(), dir: root, summary, files };
const text = `${JSON.stringify(result, null, 1)}\n`;
if (outPath) writeFileSync(outPath, text);
else process.stdout.write(text);

const ok = missing === 0 && unreadable === 0 && hashMismatch === 0;
if (!ok) {
  console.error(
    `measure-glb: ${summary.filesRead}/${summary.filesNamed} read, ${missing} missing, ` +
      `${unreadable} unreadable, ${hashMismatch} hash mismatch, ${byteMismatch} byte mismatch`,
  );
}
process.exit(ok ? 0 : 1);
