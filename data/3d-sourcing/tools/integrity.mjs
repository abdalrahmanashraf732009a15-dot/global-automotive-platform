import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

export async function metrics(file) {
  const doc = await io.read(file);
  const root = doc.getRoot();
  // gather world-space triangles
  const tris = []; // flat array of vertex triples
  const triOwner = []; // node/mesh name per triangle
  const verts = []; // for bbox
  let degenerate = 0,
    total = 0;
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const world = node.getWorldMatrix();
    const owner = node.getName() || mesh.getName() || '?';
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const idx = prim.getIndices();
      const n = pos.getCount();
      const p = new Float32Array(n * 3);
      const v = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        pos.getElement(i, v);
        const x = world[0] * v[0] + world[4] * v[1] + world[8] * v[2] + world[12];
        const y = world[1] * v[0] + world[5] * v[1] + world[9] * v[2] + world[13];
        const z = world[2] * v[0] + world[6] * v[1] + world[10] * v[2] + world[14];
        p[i * 3] = x;
        p[i * 3 + 1] = y;
        p[i * 3 + 2] = z;
        verts.push(x, y, z);
      }
      const triCount = idx ? idx.getCount() / 3 : n / 3;
      for (let t = 0; t < triCount; t++) {
        const a = idx ? idx.getScalar(t * 3) : t * 3;
        const b = idx ? idx.getScalar(t * 3 + 1) : t * 3 + 1;
        const c = idx ? idx.getScalar(t * 3 + 2) : t * 3 + 2;
        const ax = p[a * 3],
          ay = p[a * 3 + 1],
          az = p[a * 3 + 2];
        const bx = p[b * 3],
          by = p[b * 3 + 1],
          bz = p[b * 3 + 2];
        const cx = p[c * 3],
          cy = p[c * 3 + 1],
          cz = p[c * 3 + 2];
        const ux = bx - ax,
          uy = by - ay,
          uz = bz - az,
          vx2 = cx - ax,
          vy2 = cy - ay,
          vz2 = cz - az;
        const nx = uy * vz2 - uz * vy2,
          ny = uz * vx2 - ux * vz2,
          nz = ux * vy2 - uy * vx2;
        const area = 0.5 * Math.hypot(nx, ny, nz);
        total++;
        if (!(area > 1e-12)) degenerate++;
        triOwner.push(owner);
        tris.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      }
    }
  }
  // weld by rounded position
  const key = (x, y, z) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
  const idOf = new Map();
  const parent = [];
  const find = (i) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a, b) => {
    a = find(a);
    b = find(b);
    if (a !== b) parent[b] = a;
  };
  const triIds = new Int32Array(total * 3);
  for (let t = 0; t < total; t++) {
    for (let k = 0; k < 3; k++) {
      const o = t * 9 + k * 3;
      const kk = key(tris[o], tris[o + 1], tris[o + 2]);
      let id = idOf.get(kk);
      if (id === undefined) {
        id = parent.length;
        idOf.set(kk, id);
        parent.push(id);
      }
      triIds[t * 3 + k] = id;
    }
    union(triIds[t * 3], triIds[t * 3 + 1]);
    union(triIds[t * 3], triIds[t * 3 + 2]);
  }
  /* Connected-component volume. A crude block-out hull welded into the scene (the
     Accent and Rio case) is a component that encloses a big share of the car with
     almost no triangles, and it renders as slabs sticking out of the bodywork. */
  const compStats = new Map();
  for (let t = 0; t < total; t++) {
    const r = find(triIds[t * 3]);
    let c = compStats.get(r);
    if (!c) {
      c = {
        vol: 0,
        tris: 0,
        axisTris: 0,
        min: [1e9, 1e9, 1e9],
        max: [-1e9, -1e9, -1e9],
        names: new Set(),
      };
      compStats.set(r, c);
    }
    const o = t * 9;
    const ax = tris[o],
      ay = tris[o + 1],
      az = tris[o + 2];
    const bx = tris[o + 3],
      by = tris[o + 4],
      bz = tris[o + 5];
    const cx2 = tris[o + 6],
      cy2 = tris[o + 7],
      cz2 = tris[o + 8];
    c.vol +=
      (ax * (by * cz2 - bz * cy2) - ay * (bx * cz2 - bz * cx2) + az * (bx * cy2 - by * cx2)) / 6;
    c.tris++;
    /* an axis-aligned face: a box panel, not a curved body surface */
    const ux = bx - ax,
      uy = by - ay,
      uz = bz - az,
      vx2 = cx2 - ax,
      vy2 = cy2 - ay,
      vz2 = cz2 - az;
    const nx = uy * vz2 - uz * vy2,
      ny = uz * vx2 - ux * vz2,
      nz = ux * vy2 - uy * vx2;
    const nl = Math.hypot(nx, ny, nz);
    if (nl > 1e-12 && Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz)) / nl > 0.99) c.axisTris++;
    for (const [x, y, z] of [
      [ax, ay, az],
      [bx, by, bz],
      [cx2, cy2, cz2],
    ]) {
      if (x < c.min[0]) c.min[0] = x;
      if (x > c.max[0]) c.max[0] = x;
      if (y < c.min[1]) c.min[1] = y;
      if (y > c.max[1]) c.max[1] = y;
      if (z < c.min[2]) c.min[2] = z;
      if (z > c.max[2]) c.max[2] = z;
    }
    c.names.add(triOwner[t]);
  }
  const compSize = new Map();
  for (let t = 0; t < total; t++) {
    const r = find(triIds[t * 3]);
    compSize.set(r, (compSize.get(r) ?? 0) + 1);
  }
  const sizes = [...compSize.values()].sort((a, b) => b - a);
  const components = sizes.length;
  const largestShare = total ? sizes[0] / total : 0;
  // bbox + robust outliers
  let minX = 1e9,
    minY = 1e9,
    minZ = 1e9,
    maxX = -1e9,
    maxY = -1e9,
    maxZ = -1e9;
  for (let i = 0; i < verts.length; i += 3) {
    const x = verts[i],
      y = verts[i + 1],
      z = verts[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const sx = maxX - minX,
    sy = maxY - minY,
    sz = maxZ - minZ;
  const diag = Math.hypot(sx, sy, sz);
  // outliers: triangles whose centroid lies outside the box expanded from the
  // median centroid by 1.6x (shards flying away from the body)
  const cx = [],
    cy = [],
    cz = [];
  for (let t = 0; t < total; t++) {
    cx.push((tris[t * 9] + tris[t * 9 + 3] + tris[t * 9 + 6]) / 3);
    cy.push((tris[t * 9 + 1] + tris[t * 9 + 4] + tris[t * 9 + 7]) / 3);
    cz.push((tris[t * 9 + 2] + tris[t * 9 + 5] + tris[t * 9 + 8]) / 3);
  }
  const med = (arr) => {
    const a = Float64Array.from(arr).sort();
    return a[Math.floor(a.length / 2)];
  };
  const mx = med(cx),
    my = med(cy),
    mz = med(cz);
  const dev = (arr, m) => {
    const d = arr.map((v) => Math.abs(v - m));
    d.sort((a, b) => a - b);
    return d[Math.floor(d.length * 0.98)] || 1e-6;
  };
  const dx = dev(cx, mx),
    dy = dev(cy, my),
    dz = dev(cz, mz);
  let outliers = 0;
  for (let t = 0; t < total; t++) {
    if (
      Math.abs(cx[t] - mx) > dx * 1.6 ||
      Math.abs(cy[t] - my) > dy * 1.6 ||
      Math.abs(cz[t] - mz) > dz * 1.6
    )
      outliers++;
  }
  // long, thin triangles: a shattered mesh is mostly spikes
  const edgeLimit = diag * 0.25;
  let longEdges = 0,
    edges = 0,
    area = 0;
  for (let t = 0; t < total; t++) {
    const o = t * 9;
    const ax = tris[o],
      ay = tris[o + 1],
      az = tris[o + 2];
    const bx = tris[o + 3],
      by = tris[o + 4],
      bz = tris[o + 5];
    const cx2 = tris[o + 6],
      cy2 = tris[o + 7],
      cz2 = tris[o + 8];
    const e1 = Math.hypot(bx - ax, by - ay, bz - az),
      e2 = Math.hypot(cx2 - bx, cy2 - by, cz2 - bz),
      e3 = Math.hypot(ax - cx2, ay - cy2, az - cz2);
    edges += 3;
    if (e1 > edgeLimit) longEdges++;
    if (e2 > edgeLimit) longEdges++;
    if (e3 > edgeLimit) longEdges++;
    const ux = bx - ax,
      uy = by - ay,
      uz = bz - az,
      vx2 = cx2 - ax,
      vy2 = cy2 - ay,
      vz2 = cz2 - az;
    const nx = uy * vz2 - uz * vy2,
      ny = uz * vx2 - ux * vz2,
      nz = ux * vy2 - uy * vx2;
    area += 0.5 * Math.hypot(nx, ny, nz);
  }
  /* A block-out hull welded into the scene (the Accent and Rio case) is a component
     that spans the WHOLE car in every dimension while carrying almost no triangles,
     and it is not the detailed body itself. A real part that happens to be boxy (a
     roof panel, a chassis rail) is thin or short in at least one dimension, and the
     body shell carries the model's triangle detail. */
  /* A block-out hull welded into the scene (the Accent and Rio case) is a closed
     axis-aligned box: every face is flat along x, y or z, and it encloses a big share
     of the car with a handful of triangles. Real bodywork is curved, so its faces are
     not axis-aligned; a genuine boxy part (a roof panel, a chassis rail) is far
     smaller than 8% of the car. */
  const carVol = Math.max(1e-9, sx * sy * sz);
  const boxHulls = [];
  for (const c of compStats.values()) {
    const vol = Math.abs(c.vol);
    const share = vol / carVol;
    const axisRatio = c.tris ? c.axisTris / c.tris : 0;
    if (share > 0.08 && c.tris < 500 && axisRatio > 0.95) {
      boxHulls.push({
        names: [...c.names].slice(0, 4),
        share: +share.toFixed(3),
        tris: c.tris,
        axis: +axisRatio.toFixed(2),
      });
    }
  }
  boxHulls.sort((a, b) => b.share - a.share);
  return {
    file: file.split('/').pop(),
    boxHulls,
    longEdges: +(longEdges / Math.max(1, edges)).toFixed(4),
    proportions: [sx / Math.max(sz, 1e-6), sy / Math.max(sz, 1e-6), sz / Math.max(sz, 1e-6)].map(
      (v) => +v.toFixed(2),
    ),
    areaPerDiag2: +(area / (diag * diag)).toFixed(2),
    triangles: total,
    degenerate: +(degenerate / Math.max(1, total)).toFixed(4),
    components,
    largestShare: +largestShare.toFixed(3),
    outliers: +(outliers / Math.max(1, total)).toFixed(4),
    bbox: [sx, sy, sz].map((v) => +v.toFixed(3)),
    diag: +diag.toFixed(3),
  };
}

if (process.argv[2]) {
  const out = [];
  for (const f of process.argv[2].split(',')) {
    try {
      out.push(await metrics(f));
    } catch (e) {
      out.push({ file: f.split('/').pop(), error: String(e).slice(0, 120) });
    }
  }
  console.log(JSON.stringify(out));
}
