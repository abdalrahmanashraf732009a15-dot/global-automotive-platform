// Build the three LODs for every accepted model, deadline-capped and resumable.
//   node lods.mjs --deadline 90 [--only <modelId>]
// Writes models/<id>.lod0.glb ... lod2.glb and records sizes/triangles in state.json.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, resample, center, flatten, join } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = '/home/sandbox/work/3d';
const STATE_PATH = path.join(ROOT, 'state.json');
const state = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
const save = () => { const t = STATE_PATH + '.tmp'; fs.writeFileSync(t, JSON.stringify(state)); fs.renameSync(t, STATE_PATH); };
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const DEADLINE = Number(arg('--deadline', '90')) * 1000;
const ONLY = arg('--only', null);
const t0 = Date.now();
const left = () => DEADLINE - (Date.now() - t0);

fs.mkdirSync(path.join(ROOT, 'models'), { recursive: true });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const LODS = [
  { lod: 0, name: 'high', ratio: 1, tex: 2048, error: 0.0001 },
  { lod: 1, name: 'medium', ratio: 0.35, tex: 1024, error: 0.01 },
  { lod: 2, name: 'low', ratio: 0.08, tex: 512, error: 0.05 },
];

const tris = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
  .reduce((a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);

async function build(src, outDir, name) {
  const rows = [];
  for (const L of LODS) {
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
    const doc = await io.read(src);
    const before = tris(doc);
    const steps = [dedup(), flatten(), join(), weld(), center({ pivot: 'below' })];
    if (L.ratio < 1) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio: L.ratio, error: L.error }));
    steps.push(resample(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [L.tex, L.tex], quality: 80 }));
    await doc.transform(...steps);
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    const file = path.join(outDir, `${name}.${L.name}.glb`);
    await io.write(file, doc);
    rows.push({ level: L.lod, file: `${name}.${L.name}.glb`, bytes: fs.statSync(file).size, triangles: Math.round(tris(doc)), sourceTriangles: Math.round(before) });
  }
  return rows;
}

const todo = Object.values(state.models).filter((m) => m.status === 'accepted' && !m.lods && (!ONLY || m.id === ONLY));
let done = 0;
for (const m of todo) {
  if (left() < 20000) break;
  const src = path.join(ROOT, 'glb', 'keep', `${m.chosen.uid}.glb`);
  if (!fs.existsSync(src)) { m.lodsError = 'source glb missing'; save(); continue; }
  try {
    m.lods = await build(src, path.join(ROOT, 'models'), m.id);
    save();
    done++;
    console.error(new Date().toISOString().slice(11, 19), m.id, 'lods', m.lods.map((l) => `${(l.bytes / 1e6).toFixed(1)}MB/${l.triangles}`).join(' '));
  } catch (e) {
    m.lodsError = String(e.message || e).slice(0, 200);
    save();
    console.error(m.id, 'lods failed', m.lodsError);
  }
}
save();
console.log(JSON.stringify({ built: done, elapsed: Math.round((Date.now() - t0) / 1000), withLods: Object.values(state.models).filter((m) => m.lods).length }));
