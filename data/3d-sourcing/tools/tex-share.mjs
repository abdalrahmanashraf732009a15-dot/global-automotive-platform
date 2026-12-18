import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const ids = fs
  .readFileSync(process.argv[2], 'utf8')
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean);
const out = [];
for (const id of ids) {
  const doc = await io.read(`models/${id}.low.glb`);
  const mats = doc.getRoot().listMaterials();
  const tex = mats.filter((m) => m.getBaseColorTexture()).length;
  out.push({
    id,
    materials: mats.length,
    textured: tex,
    share: mats.length ? +(tex / mats.length).toFixed(2) : 0,
  });
}
out.sort((a, b) => a.share - b.share || a.materials - b.materials);
console.log(JSON.stringify(out));
fs.writeFileSync('/tmp/tex-share.json', JSON.stringify(out, null, 1));
