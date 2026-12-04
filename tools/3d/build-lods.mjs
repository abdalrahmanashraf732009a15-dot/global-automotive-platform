// Builds 3 LODs from a source glTF/GLB. Usage: node build-lods.mjs in.(gltf|glb) outDir name
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  weld,
  simplify,
  textureCompress,
  resample,
  center,
  flatten,
  join,
  getBounds,
} from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { statSync, mkdirSync } from 'node:fs';
const [inp, outDir, name] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const LODS = [
  { lod: 0, ratio: 1, tex: 2048, error: 0.0001 },
  { lod: 1, ratio: 0.35, tex: 1024, error: 0.01 },
  { lod: 2, ratio: 0.08, tex: 512, error: 0.05 },
];
const rows = [];
for (const L of LODS) {
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const doc = await io.read(inp);
  const tris = () =>
    doc
      .getRoot()
      .listMeshes()
      .flatMap((m) => m.listPrimitives())
      .reduce(
        (a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3,
        0,
      );
  const before = tris();
  const steps = [dedup(), flatten(), join(), weld(), center({ pivot: 'below' })];
  if (L.ratio < 1)
    steps.push(simplify({ simplifier: MeshoptSimplifier, ratio: L.ratio, error: L.error }));
  steps.push(
    resample(),
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [L.tex, L.tex], quality: 80 }),
  );
  await doc.transform(...steps);
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const file = `${outDir}/${name}.lod${L.lod}.glb`;
  await io.write(file, doc);
  const b = getBounds(doc.getRoot().listScenes()[0]);
  rows.push({
    lod: L.lod,
    trianglesBefore: Math.round(before),
    triangles: Math.round(tris()),
    textureMax: L.tex,
    bytes: statSync(file).size,
    size_m: b.max.map((x, i) => +(x - b.min[i]).toFixed(2)),
  });
}
console.log(JSON.stringify({ name, rows }));
