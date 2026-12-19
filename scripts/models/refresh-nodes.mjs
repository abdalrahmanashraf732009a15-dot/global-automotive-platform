#!/usr/bin/env node
/**
 * Rewrite every LOD's node list from the file it describes (order 097 review, item 18).
 *
 *   node scripts/models/refresh-nodes.mjs --dir /path/to/models [--write]
 *
 * The manifest carried a `nodes` array per LOD, and the array did not describe the file:
 * roles were written by the prefix-only `roleOf` (so `INT DOOR FL`, `Int Airbag Driver Seat`
 * and `COCKPIT_HR_mesh` read as `other`), and some LOD entries listed the names of a
 * different level. Ten of the fifteen published models were wrong, and the one that showed
 * it plainly was `volkswagen-passat--new`: 227 nodes in the file, dozens of them interior,
 * and a manifest that said it had none.
 *
 * The names come from the GLB's own JSON chunk, in file order, and the role from the one
 * dictionary the gate and the manifest share. Nothing else in the entry is touched.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { roleOf } from '../../apps/web/scripts/asset-manifest-lib.mjs';

const args = process.argv.slice(2);
const write = args.includes('--write');
const dirAt = args.indexOf('--dir');
const dir = dirAt === -1 ? null : args[dirAt + 1];
if (!dir) {
  console.error('usage: node scripts/models/refresh-nodes.mjs --dir <models dir> [--write]');
  process.exit(2);
}

const ROOT = new URL('../../', import.meta.url).pathname;
const MANIFEST = `${ROOT}data/3d-sourcing/catalogue-manifest.json`;
const ROWS = `${ROOT}data/3d-sourcing/gate-rows.json`;

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const gate = JSON.parse(readFileSync(ROWS, 'utf8'));

/** Node names from a GLB, in the order the file lists them. */
function nodeNamesOf(path) {
  const buffer = readFileSync(path);
  let offset = 12;
  let json = null;
  while (offset + 8 <= buffer.byteLength) {
    const chunkLength = buffer.readUInt32LE(offset);
    const chunkType = buffer.readUInt32LE(offset + 4);
    offset += 8;
    if (chunkType === 0x4e4f534a)
      json = JSON.parse(buffer.subarray(offset, offset + chunkLength).toString('utf8'));
    offset += chunkLength;
  }
  if (!json) throw new Error(`${path}: no JSON chunk`);
  return (json.nodes ?? []).map((n) => n.name ?? '').filter(Boolean);
}

const changes = [];
const problems = [];

for (const asset of manifest.assets ?? []) {
  for (const lod of asset.lods ?? []) {
    const path = join(dir, lod.file);
    let names;
    try {
      names = nodeNamesOf(path);
    } catch (error) {
      problems.push(`${asset.id} LOD${lod.level}: ${error.message}`);
      continue;
    }
    const nodes = names.map((name) => ({ name, role: roleOf(name) }));
    const before = {
      count: (lod.nodes ?? []).length,
      interior: (lod.nodes ?? []).filter((n) => n.role === 'interior').length,
    };
    const after = {
      count: nodes.length,
      interior: nodes.filter((n) => n.role === 'interior').length,
    };
    if (JSON.stringify(lod.nodes) !== JSON.stringify(nodes)) {
      changes.push({ id: asset.id, level: lod.level, before, after });
      lod.nodes = nodes;
    }
  }

  /* The gate row's interior count is the high LOD's, measured from the file. */
  const high = (asset.lods ?? []).find((l) => l.level === 0);
  const row = gate.rows?.[asset.id];
  if (row && high) {
    const interiorNodes = high.nodes.filter((n) => n.role === 'interior').map((n) => n.name);
    row.inspection = row.inspection ?? {};
    row.inspection.interiorNodes = interiorNodes;
    row.inspection.hasInterior = interiorNodes.length > 0;
    row.studioTier = interiorNodes.length > 0 ? 'full' : 'exterior';
    row.studioTierEvidence = `interior meshes in the published high GLB: ${interiorNodes.length} named by roleOf()`;
  }
}

const assetsChanged = new Set(changes.map((c) => c.id));
const summary = {
  wrote: write,
  assetsChanged: assetsChanged.size,
  lodsChanged: changes.length,
  ids: [...assetsChanged].sort(),
};
if (problems.length > 0) {
  console.error('refusing: some files could not be read');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
if (!write) {
  console.log(JSON.stringify({ ...summary, plan: changes }, null, 2));
  process.exit(0);
}
writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(ROWS, `${JSON.stringify(gate, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
