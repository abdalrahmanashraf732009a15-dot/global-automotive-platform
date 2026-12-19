#!/usr/bin/env node
/**
 * Give every accepted catalogue row a display copy it can actually be shown from, and keep
 * the inspected original beside it (phase 01).
 *
 * The batch commits the file it judged, which is the right thing for the gate and the wrong
 * thing for a page: a 2020 Ferrari Roma GLB is 16 MB and a phone on a mobile connection will
 * not wait for it. So each accepted row gets:
 *
 *   apps/web/public/models/catalogue/<uid>.glb          the file the gate inspected (kept)
 *   apps/web/public/models/catalogue/<uid>.high.glb     LOD0, meshopt + textures resized
 *   apps/web/public/models/catalogue/<uid>.medium.glb   LOD1
 *   apps/web/public/models/catalogue/<uid>.low.glb      LOD2
 *
 * The row's `file` becomes the LOD0 copy — that is what the catalogue serves — and
 * `file.original_*` records the inspected file, its size and its hash, so nothing about the
 * judgement is lost and the gate can still check both.
 *
 * Usage: node scripts/models/optimise-catalogue.mjs [--dir data/models]
 */
import { readFileSync, writeFileSync, statSync, existsSync, renameSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { inspectGlb } from './glb.mjs';

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i > -1 ? argv[i + 1] : fallback;
};

const dir = arg('dir', 'data/models');
const publicDir = arg('public-dir', 'apps/web/public/models/catalogue');
const cataloguePath = join(dir, 'catalogue.json');
const catalogue = JSON.parse(readFileSync(cataloguePath, 'utf8'));

const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

for (const row of catalogue.models ?? []) {
  if (row.status !== 'accepted') continue;
  const original = row.file?.path;
  if (!original || !existsSync(original)) {
    console.warn(`${row.id}: no file at ${original ?? '(none)'}, skipped`);
    continue;
  }

  const sourceBytes = statSync(original).size;
  const sourceTriangles = row.file.triangles;
  const sourceSha = row.file.sha256;

  /* Build the LODs from the inspected file. */
  execFileSync(
    process.execPath,
    [
      'tools/3d/build-lods.mjs',
      original,
      publicDir,
      original.replace(/^.*\//, '').replace(/\.glb$/, ''),
    ],
    { stdio: 'inherit' },
  );

  const base = original.replace(/^.*\//, '').replace(/\.glb$/, '');
  const levels = ['lod0', 'lod1', 'lod2'];
  const names = ['high', 'medium', 'low'];
  const display = {};
  levels.forEach((lod, i) => {
    const from = join(publicDir, `${base}.${lod}.glb`);
    const to = join(publicDir, `${base}.${names[i]}.glb`);
    if (existsSync(from)) renameSync(from, to);
    const inspection = inspectGlb(to);
    display[names[i]] = {
      path: to,
      url: `/models/catalogue/${base}.${names[i]}.glb`,
      bytes: statSync(to).size,
      triangles: inspection.triangles,
      sha256: inspection.sha256,
    };
  });

  /* What the catalogue serves is the LOD0 copy; what was judged stays recorded. */
  row.file = {
    ...row.file,
    path: display.high.path,
    url: display.high.url,
    bytes: display.high.bytes,
    sha256: display.high.sha256,
    triangles: display.high.triangles,
    meshes: inspectGlb(display.high.path).meshCount,
    materials: inspectGlb(display.high.path).materialCount,
    has_interior: inspectGlb(display.high.path).hasInterior,
    original_path: original,
    original_url: row.file.url,
    original_bytes: sourceBytes,
    original_sha256: sourceSha,
    original_triangles: sourceTriangles,
    lods: display,
  };

  console.log(
    `${row.title}: ${(sourceBytes / 1048576).toFixed(1)} MB / ${sourceTriangles} tris → ` +
      `high ${(display.high.bytes / 1048576).toFixed(1)} MB / ${display.high.triangles} tris, ` +
      `medium ${display.medium.triangles}, low ${display.low.triangles}`,
  );
}

writeFileSync(cataloguePath, `${JSON.stringify(catalogue, null, 2)}\n`);
console.log('catalogue.json updated');
