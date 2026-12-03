#!/usr/bin/env node
/**
 * Stage 03 (J6): LOD budget gate. Parses the shipped GLBs and fails CI when a
 * budget regresses beyond the stated tolerance.
 *
 * Budgets = the Stage 02 spike table in docs/3d-spike.md (triangle counts and
 * file sizes), tolerance +10% on both. Also checks meshopt compression is
 * present and reports texture payloads.
 */
import { readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const modelsDir = join(root, 'apps', 'web', 'public', 'models');

const TOLERANCE = 1.1; // +10% over the spike table is a CI failure
const BUDGETS = {
  'coupe.high.glb': { tris: 36178, bytes: 2.05 * 1024 * 1024 },
  'coupe.medium.glb': { tris: 13237, bytes: 0.79 * 1024 * 1024 },
  'coupe.low.glb': { tris: 5450, bytes: 0.36 * 1024 * 1024 },
  'suv.high.glb': { tris: 7951, bytes: 0.56 * 1024 * 1024 },
  'suv.medium.glb': { tris: 2922, bytes: 0.37 * 1024 * 1024 },
  'suv.low.glb': { tris: 2086, bytes: 0.18 * 1024 * 1024 },
};

function parseGlb(path) {
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path}: not a GLB`);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  let tris = 0;
  for (const mesh of json.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      const mode = prim.mode ?? 4; // 4 = TRIANGLES
      if (mode !== 4) continue;
      if (prim.indices !== undefined) {
        tris += json.accessors[prim.indices].count / 3;
      } else if (prim.attributes?.POSITION !== undefined) {
        tris += json.accessors[prim.attributes.POSITION].count / 3;
      }
    }
  }
  const meshopt = (json.extensionsRequired ?? []).includes('EXT_meshopt_compression');
  const texBytes = (json.images ?? []).reduce((sum, img) => {
    if (img.bufferView === undefined) return sum;
    return sum + (json.bufferViews[img.bufferView].byteLength ?? 0);
  }, 0);
  return { tris: Math.round(tris), meshopt, texBytes, images: (json.images ?? []).length };
}

let failed = false;
const mb = (n) => (n / 1024 / 1024).toFixed(2) + ' MB';
for (const [file, budget] of Object.entries(BUDGETS)) {
  const path = join(modelsDir, file);
  const size = statSync(path).size;
  const { tris, meshopt, texBytes, images } = parseGlb(path);
  const triLimit = Math.ceil(budget.tris * TOLERANCE);
  const byteLimit = Math.ceil(budget.bytes * TOLERANCE);
  const triOk = tris <= triLimit;
  const sizeOk = size <= byteLimit;
  if (!triOk || !sizeOk || !meshopt) failed = true;
  console.log(
    `${triOk && sizeOk && meshopt ? 'PASS' : 'FAIL'} ${file}: ${tris} tris (budget ${budget.tris}, limit ${triLimit}), ${mb(size)} (budget ${mb(budget.bytes)}, limit ${mb(byteLimit)}), meshopt=${meshopt}, textures=${images} (${mb(texBytes)})`,
  );
}
if (failed) {
  console.error('LOD budget regression beyond +10% tolerance (or meshopt missing).');
  process.exit(1);
}
console.log('All LOD budgets within tolerance.');
