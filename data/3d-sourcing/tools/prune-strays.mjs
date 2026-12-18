/* Remove meshes whose bounding box is more than 25% larger than the body box in any
   dimension. The body box is the box of the mesh that carries the most vertices.
   Usage: node prune-strays.mjs <file.glb> [--write <out.glb>]  (prints what it drops) */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

const [, , file, flag, outFile] = process.argv;
const doc = await io.read(file);
const root = doc.getRoot();
const info = [];
for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const w = new THREE.Matrix4().fromArray(node.getWorldMatrix());
  const bb = new THREE.Box3();
  let verts = 0;
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    if (!pos) continue;
    verts += pos.getCount();
    for (let i = 0; i < pos.getCount(); i++)
      bb.expandByPoint(new THREE.Vector3().fromArray(pos.getElement(i, [])).applyMatrix4(w));
  }
  const size = bb.getSize(new THREE.Vector3());
  info.push({
    node,
    name: node.getName() || mesh.getName(),
    verts,
    size: [size.x, size.y, size.z],
    bb,
  });
}
/* The body is not one mesh: use the union of the meshes that carry the detail
   (at least 2% of the file's vertices and at least 100 vertices). */
const total = info.reduce((a, b) => a + b.verts, 0);
const core = new THREE.Box3();
let coreCount = 0;
for (const it of info)
  if (it.verts >= Math.max(100, total * 0.02)) {
    core.union(it.bb);
    coreCount++;
  }
const coreSize = core.getSize(new THREE.Vector3());
const body = { name: coreCount + ' meshes', size: [coreSize.x, coreSize.y, coreSize.z] };
const dims = ['x', 'y', 'z'];
const dropped = [];
for (const it of info) {
  if (it === body) continue;
  const over = dims.map((d, i) => it.size[i] / Math.max(1e-9, body.size[i]));
  if (over.some((r) => r > 1.25)) dropped.push({ ...it, over });
}
console.log(
  JSON.stringify(
    {
      file: file.split('/').pop(),
      bodyMesh: body.name,
      bodyDims: body.size.map((v) => +v.toFixed(2)),
      dropped: dropped.map((d) => ({
        name: d.name,
        verts: d.verts,
        size: d.size.map((v) => +v.toFixed(2)),
        ratio: d.over.map((r) => +r.toFixed(2)),
      })),
    },
    null,
    1,
  ),
);
if (flag === '--write' && outFile) {
  for (const d of dropped) {
    const parent = d.node.getParent();
    if (parent) parent.removeChild(d.node);
    d.node.dispose();
  }
  await io.write(outFile, doc);
  console.error('wrote ' + outFile + ' dropped ' + dropped.length);
}
