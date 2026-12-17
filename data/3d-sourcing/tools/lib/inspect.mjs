// Read a GLB's JSON chunk without a renderer: textures, materials, node names, triangles.
import fs from 'node:fs';

const INTERIOR = /seat|dashboard|steering|interior|cabin|console|wheel_?steer/i;
const LIVERY = /livery|sponsor|decal|sticker|rally|police|taxi|ambulance/i;

export function inspectGlb(file) {
  const fd = fs.openSync(file, 'r');
  const head = Buffer.alloc(20);
  fs.readSync(fd, head, 0, 20, 0);
  const magic = head.toString('ascii', 0, 4);
  if (magic !== 'glTF') { fs.closeSync(fd); return { error: 'not a glb' }; }
  const jsonLen = head.readUInt32LE(12);
  const chunkType = head.toString('ascii', 16, 20);
  if (chunkType !== 'JSON') { fs.closeSync(fd); return { error: 'first chunk not JSON' }; }
  const buf = Buffer.alloc(jsonLen);
  fs.readSync(fd, buf, 0, jsonLen, 20);
  fs.closeSync(fd);
  let j;
  try { j = JSON.parse(buf.toString('utf8').trim()); } catch (e) { return { error: 'bad json chunk' }; }

  const images = j.images || [];
  const materials = j.materials || [];
  let texMaterials = 0;
  for (const m of materials) {
    const p = m.pbrMetallicRoughness || {};
    if (p.baseColorTexture || p.metallicRoughnessTexture || m.normalTexture || m.emissiveTexture) texMaterials++;
  }
  let tris = 0;
  const acc = j.accessors || [];
  for (const mesh of j.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const n = prim.indices != null ? acc[prim.indices]?.count : acc[prim.attributes?.POSITION]?.count;
      if (n) tris += n / 3;
    }
  }
  const names = [];
  for (const n of j.nodes || []) if (n.name) names.push(n.name);
  for (const m of j.meshes || []) if (m.name) names.push(m.name);
  for (const m of materials) if (m.name) names.push(m.name);
  for (const i of images) if (i.name) names.push(i.name);
  const joined = names.join(' | ');
  return {
    images: images.length,
    materials: materials.length,
    texMaterials,
    tris: Math.round(tris),
    meshes: (j.meshes || []).length,
    nodes: (j.nodes || []).length,
    interiorNames: INTERIOR.test(joined),
    liveryNames: LIVERY.test(joined),
    sample: names.slice(0, 6).join(' | ').slice(0, 160),
  };
}
