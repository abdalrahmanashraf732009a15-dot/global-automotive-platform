// The generator is the authority on world bounds. For any LOD whose longest side is not 4.5 m,
// wrap the scene in one node carrying the correction factor and rewrite the file.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
const ROOT = '/home/sandbox/work/3d';
const geo = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'stage/public/models/asset_manifest.json'), 'utf8'),
);
const state = JSON.parse(fs.readFileSync(path.join(ROOT, 'state.json'), 'utf8'));
const byId = new Map(Object.values(state.models).map((m) => [m.id, m]));
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
let fixed = 0;
for (const a of geo.assets) {
  if (!a.lods) continue;
  let touched = 0;
  for (const l of a.lods) {
    const size = (l.bounds && l.bounds.size) || [0, 0, 0];
    const len = Math.max(...size);
    if (!len || Math.abs(len - 4.5) / 4.5 <= 0.02) continue;
    const f = 4.5 / len;
    const file = path.join(ROOT, 'models', l.file);
    if (!fs.existsSync(file)) continue;
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
      'meshopt.encoder': MeshoptEncoder,
      'meshopt.decoder': MeshoptDecoder,
    });
    const doc = await io.read(file);
    const scene = doc.getRoot().listScenes()[0];
    const wrap = doc.createNode('scale_fix').setScale([f, f, f]);
    for (const n of [...scene.listChildren()]) {
      scene.removeChild(n);
      wrap.addChild(n);
    }
    scene.addChild(wrap);
    doc
      .createExtension((await import('@gltf-transform/extensions')).EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: 1 });
    await io.write(file, doc);
    console.error('scaled', a.id, 'lod' + l.level, 'by', f.toFixed(4));
    touched++;
  }
  if (touched) fixed++;
}
console.log(JSON.stringify({ fixed }));
