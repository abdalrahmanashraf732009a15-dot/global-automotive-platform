import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import * as THREE from 'three';
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const id of process.argv.slice(2)) {
  const doc = await io.read(`models/${id}.high.glb`);
  const root = doc.getRoot();
  const tight = new THREE.Box3(),
    loose = new THREE.Box3();
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const w = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    const local = new THREE.Box3();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      for (let i = 0; i < pos.getCount(); i++) {
        const v = new THREE.Vector3().fromArray(pos.getElement(i, []));
        local.expandByPoint(v);
        tight.expandByPoint(v.clone().applyMatrix4(w));
      }
    }
    loose.union(local.clone().applyMatrix4(w)); // AABB of the rotated AABB, what Box3.setFromObject does
  }
  const t = tight.getSize(new THREE.Vector3()),
    l = loose.getSize(new THREE.Vector3());
  console.log(
    id,
    'tight',
    [t.x, t.y, t.z].map((v) => +v.toFixed(2)).join('x'),
    ' cornerBox',
    [l.x, l.y, l.z].map((v) => +v.toFixed(2)).join('x'),
  );
}
