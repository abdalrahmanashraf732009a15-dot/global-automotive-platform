// Builds the two original, non-branded placeholder vehicles used by the studio:
//   test_sport_001  (coupe)
//   test_suv_001    (SUV)
//
// Everything here is parametric geometry written by this script. No mesh, texture
// or profile is taken from a real car or from a downloaded model, so there is no
// trade-dress or licence question attached to the output.
//
// Each vehicle is exported as three LOD files under apps/web/public/models, with
// meshopt compression, and carries four named wheel anchors (wheel_anchor_fl, fr,
// rl, rr) so per-corner fitment previews have something real to attach to.
//
// Usage: node tools/3d/build-test-vehicles.mjs [--check]
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT_DIR = fileURLToPath(new URL('../../apps/web/public/models/', import.meta.url));

/* ---------- geometry helpers ---------- */

// A rounded-rectangle cross-section, sampled at `steps` points. n controls how
// square the corners read: n = 2 is an ellipse, n = 6 is nearly a box.
function ring(halfWidth, yBottom, yTop, steps, n = 4) {
  const mid = (yBottom + yTop) / 2;
  const halfHeight = (yTop - yBottom) / 2;
  const pts = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = halfWidth * Math.sign(c) * Math.abs(c) ** (2 / n);
    const y = mid + halfHeight * Math.sign(s) * Math.abs(s) ** (2 / n);
    pts.push([x, y]);
  }
  return pts;
}

// Lofts a list of stations into a closed tube with flat caps at both ends.
function loft(stations, steps, n) {
  const positions = [];
  const indices = [];
  const rings = stations.map((st) => ring(st.halfWidth, st.yBottom, st.yTop, steps, n));

  rings.forEach((r, si) => {
    for (const [x, y] of r) positions.push(x, y, stations[si].z);
  });
  for (let si = 0; si < rings.length - 1; si++) {
    const a = si * steps;
    const b = (si + 1) * steps;
    for (let i = 0; i < steps; i++) {
      const i2 = (i + 1) % steps;
      indices.push(a + i, b + i, b + i2, a + i, b + i2, a + i2);
    }
  }
  // caps
  const firstCentre = positions.length / 3;
  positions.push(0, (stations[0].yBottom + stations[0].yTop) / 2, stations[0].z);
  const lastCentre = positions.length / 3;
  const last = stations[stations.length - 1];
  positions.push(0, (last.yBottom + last.yTop) / 2, last.z);
  for (let i = 0; i < steps; i++) {
    const i2 = (i + 1) % steps;
    indices.push(firstCentre, i2, i);
    const base = (rings.length - 1) * steps;
    indices.push(lastCentre, base + i, base + i2);
  }
  return { positions, indices };
}

/**
 * More stations along the length, so the shell carries the panel curvature a catalogue card
 * shows instead of reading as a slab between eight rings. Linear between the authored
 * stations: the profile the spec describes is not changed, it is only sampled finer.
 */
function resample(stations, count) {
  const out = [];
  const last = stations.length - 1;
  for (let i = 0; i < count; i++) {
    const t = (i / (count - 1)) * last;
    const i0 = Math.min(Math.floor(t), last);
    const i1 = Math.min(i0 + 1, last);
    const f = t - i0;
    const a = stations[i0];
    const b = stations[i1];
    out.push({
      z: a.z + (b.z - a.z) * f,
      halfWidth: a.halfWidth + (b.halfWidth - a.halfWidth) * f,
      yBottom: a.yBottom + (b.yBottom - a.yBottom) * f,
      yTop: a.yTop + (b.yTop - a.yTop) * f,
    });
  }
  return out;
}

function cylinder(radius, halfLength, segments, axis = 'x') {
  const positions = [];
  const indices = [];
  for (let s = -1; s <= 1; s += 2) {
    for (let i = 0; i < segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      const a = Math.cos(t) * radius;
      const b = Math.sin(t) * radius;
      const h = halfLength * s;
      if (axis === 'x') positions.push(h, a, b);
      else positions.push(a, h, b);
    }
  }
  for (let i = 0; i < segments; i++) {
    const i2 = (i + 1) % segments;
    indices.push(i, i2, segments + i, i2, segments + i2, segments + i);
  }
  // disc caps
  const cA = positions.length / 3;
  positions.push(axis === 'x' ? -halfLength : 0, axis === 'x' ? 0 : -halfLength, 0);
  const cB = positions.length / 3;
  positions.push(axis === 'x' ? halfLength : 0, axis === 'x' ? 0 : halfLength, 0);
  for (let i = 0; i < segments; i++) {
    const i2 = (i + 1) % segments;
    indices.push(cA, i2, i);
    indices.push(cB, segments + i, segments + i2);
  }
  return { positions, indices };
}

function box(w, h, d, centre = [0, 0, 0]) {
  const [cx, cy, cz] = centre;
  const x = w / 2;
  const y = h / 2;
  const z = d / 2;
  const positions = [
    -x,
    -y,
    -z,
    x,
    -y,
    -z,
    x,
    y,
    -z,
    -x,
    y,
    -z,
    -x,
    -y,
    z,
    x,
    -y,
    z,
    x,
    y,
    z,
    -x,
    y,
    z,
  ].flatMap((v, i) => (i % 3 === 0 ? v + cx : i % 3 === 1 ? v + cy : v + cz));
  const indices = [
    0,
    1,
    2,
    0,
    2,
    3, // back
    4,
    6,
    5,
    4,
    7,
    6, // front
    0,
    4,
    5,
    0,
    5,
    1, // bottom
    3,
    2,
    6,
    3,
    6,
    7, // top
    0,
    3,
    7,
    0,
    7,
    4, // left
    1,
    5,
    6,
    1,
    6,
    2, // right
  ];
  return { positions, indices };
}

function merge(parts) {
  const positions = [];
  const indices = [];
  for (const p of parts) {
    const offset = positions.length / 3;
    positions.push(...p.positions);
    for (const i of p.indices) indices.push(i + offset);
  }
  return { positions, indices };
}

function withNormals({ positions, indices }) {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    const p = (k) => [positions[k * 3], positions[k * 3 + 1], positions[k * 3 + 2]];
    const [ax, ay, az] = p(a);
    const [bx, by, bz] = p(b);
    const [cx, cy, cz] = p(c);
    const u = [bx - ax, by - ay, bz - az];
    const v = [cx - ax, cy - ay, cz - az];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const k of [a, b, c]) {
      normals[k * 3] += n[0];
      normals[k * 3 + 1] += n[1];
      normals[k * 3 + 2] += n[2];
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }
  return { positions, indices, normals };
}

/* ---------- the two vehicles ---------- */

const SPECS = {
  test_sport_001: {
    label: 'Test Sport 001 (coupe)',
    /* The shell's top edge is the beltline: it rises from the nose to the doors and falls
       again over the boot, so the silhouette reads as a car rather than a slab. */
    body: [
      { z: -2.05, halfWidth: 0.78, yBottom: 0.36, yTop: 0.9 },
      { z: -1.75, halfWidth: 0.9, yBottom: 0.3, yTop: 0.97 },
      { z: -1.3, halfWidth: 0.94, yBottom: 0.26, yTop: 1.01 },
      { z: -0.6, halfWidth: 0.95, yBottom: 0.24, yTop: 1.03 },
      { z: 0.1, halfWidth: 0.95, yBottom: 0.24, yTop: 1.02 },
      { z: 0.7, halfWidth: 0.93, yBottom: 0.26, yTop: 0.99 },
      { z: 1.3, halfWidth: 0.9, yBottom: 0.28, yTop: 0.95 },
      { z: 1.75, halfWidth: 0.84, yBottom: 0.32, yTop: 0.9 },
      { z: 2.05, halfWidth: 0.74, yBottom: 0.36, yTop: 0.84 },
    ],
    /* The greenhouse starts 15 cm BELOW the beltline, so its lower rings sit inside the
       shell and the cabin grows out of the body instead of resting on it. The roof falls
       toward the boot in a fastback line. */
    cabin: [
      { z: -1.25, halfWidth: 0.7, yBottom: 0.86, yTop: 1.0 },
      { z: -0.95, halfWidth: 0.78, yBottom: 0.86, yTop: 1.14 },
      { z: -0.3, halfWidth: 0.8, yBottom: 0.86, yTop: 1.27 },
      { z: 0.3, halfWidth: 0.78, yBottom: 0.86, yTop: 1.25 },
      { z: 0.75, halfWidth: 0.7, yBottom: 0.86, yTop: 1.06 },
    ],
    wheel: { radius: 0.34, halfLength: 0.12, x: 0.9, z: 1.3, y: 0.34 },
    seats: [
      [-0.33, 0.74, 0.1],
      [0.33, 0.74, 0.1],
      [-0.33, 0.72, -0.75],
      [0.33, 0.72, -0.75],
    ],
    dash: [0, 0.95, 0.5, 1.45, 0.2, 0.26],
    lamps: { front: [0, 0.62, 2.0, 1.15, 0.12, 0.1], rear: [0, 0.72, -2.0, 1.25, 0.1, 0.08] },
  },
  test_suv_001: {
    label: 'Test SUV 001 (SUV)',
    body: [
      { z: -2.3, halfWidth: 0.86, yBottom: 0.46, yTop: 1.22 },
      { z: -1.95, halfWidth: 0.96, yBottom: 0.4, yTop: 1.3 },
      { z: -1.1, halfWidth: 1.0, yBottom: 0.36, yTop: 1.33 },
      { z: -0.2, halfWidth: 1.0, yBottom: 0.35, yTop: 1.34 },
      { z: 0.7, halfWidth: 0.98, yBottom: 0.36, yTop: 1.31 },
      { z: 1.6, halfWidth: 0.92, yBottom: 0.39, yTop: 1.24 },
      { z: 2.05, halfWidth: 0.84, yBottom: 0.43, yTop: 1.12 },
      { z: 2.3, halfWidth: 0.74, yBottom: 0.47, yTop: 1.02 },
    ],
    cabin: [
      { z: -1.75, halfWidth: 0.82, yBottom: 1.16, yTop: 1.44 },
      { z: -1.35, halfWidth: 0.88, yBottom: 1.16, yTop: 1.62 },
      { z: -0.4, halfWidth: 0.88, yBottom: 1.16, yTop: 1.66 },
      { z: 0.45, halfWidth: 0.86, yBottom: 1.16, yTop: 1.62 },
      { z: 1.05, halfWidth: 0.74, yBottom: 1.16, yTop: 1.36 },
    ],
    wheel: { radius: 0.42, halfLength: 0.15, x: 0.96, z: 1.4, y: 0.42 },
    seats: [
      [-0.37, 0.98, 0.1],
      [0.37, 0.98, 0.1],
      [-0.37, 0.96, -0.85],
      [0.37, 0.96, -0.85],
    ],
    dash: [0, 1.26, 0.62, 1.55, 0.24, 0.28],
    lamps: { front: [0, 0.88, 2.24, 1.25, 0.14, 0.1], rear: [0, 1.0, -2.24, 1.35, 0.12, 0.08] },
  },
};

const DETAIL = {
  high: { ringSteps: 160, n: 4, wheelSegments: 72, stations: 40, cabinStations: 24 },
  medium: { ringSteps: 48, n: 4, wheelSegments: 28, stations: 16, cabinStations: 10 },
  low: { ringSteps: 28, n: 4, wheelSegments: 20, stations: 14, cabinStations: 8 },
};

function mesh(doc, buffer, name, geometry, material) {
  const g = withNormals(geometry);
  const pos = doc
    .createAccessor()
    .setType('VEC3')
    .setArray(new Float32Array(g.positions))
    .setBuffer(buffer);
  const nrm = doc
    .createAccessor()
    .setType('VEC3')
    .setArray(new Float32Array(g.normals))
    .setBuffer(buffer);
  const idx = doc
    .createAccessor()
    .setType('SCALAR')
    .setArray(new Uint32Array(g.indices))
    .setBuffer(buffer);
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', pos)
    .setAttribute('NORMAL', nrm)
    .setIndices(idx)
    .setMaterial(material);
  return doc.createMesh(name).addPrimitive(prim);
}

async function buildVehicle(id, spec, detailKey) {
  const detail = DETAIL[detailKey];
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('scene');

  const mat = (name, colour, metal, rough) =>
    doc
      .createMaterial(name)
      .setBaseColorFactor([...colour, 1])
      .setMetallicFactor(metal)
      .setRoughnessFactor(rough);

  const bodyMat = mat('Body', [0.62, 0.05, 0.08], 0.15, 0.45);
  const glassMat = mat('Glass', [0.05, 0.06, 0.08], 0.1, 0.1);
  const trimMat = mat('Trim', [0.08, 0.08, 0.09], 0.0, 0.75);
  const tireMat = mat('Tire', [0.04, 0.04, 0.045], 0.0, 0.9);
  const rimMat = mat('Rim', [0.72, 0.73, 0.75], 0.9, 0.28);
  const lampMat = mat('Light', [0.95, 0.93, 0.8], 0.1, 0.25);

  // body shell
  scene.addChild(
    doc
      .createNode('body')
      .setMesh(
        mesh(
          doc,
          buffer,
          'body',
          loft(resample(spec.body, detail.stations), detail.ringSteps, detail.n),
          bodyMat,
        ),
      ),
  );
  // greenhouse
  scene.addChild(
    doc
      .createNode('glass')
      .setMesh(
        mesh(
          doc,
          buffer,
          'glass',
          loft(resample(spec.cabin, detail.cabinStations), detail.ringSteps, detail.n),
          glassMat,
        ),
      ),
  );
  // lamps
  const lampBox = ([x, y, z, w, h, d]) => box(w, h, d, [x, y, z]);
  const lamps = merge([lampBox(spec.lamps.front), lampBox(spec.lamps.rear)]);
  scene.addChild(doc.createNode('details').setMesh(mesh(doc, buffer, 'details', lamps, lampMat)));

  // interior: seats and dashboard, a separate mesh so a later phase can hide it
  const interiorParts = spec.seats.map(([x, y, z]) => box(0.46, 0.44, 0.5, [x, y, z]));
  interiorParts.push(
    box(spec.dash[3], spec.dash[4], spec.dash[5], [spec.dash[0], spec.dash[1], spec.dash[2]]),
  );
  scene.addChild(
    doc
      .createNode('interior')
      .setMesh(mesh(doc, buffer, 'interior', merge(interiorParts), trimMat)),
  );

  // four named wheel anchors, each with a tire and a rim, so Phase C can attach per corner
  const { radius, halfLength, x, z, y } = spec.wheel;
  const corners = {
    wheel_anchor_fl: [-x, y, z],
    wheel_anchor_fr: [x, y, z],
    wheel_anchor_rl: [-x, y, -z],
    wheel_anchor_rr: [x, y, -z],
  };
  for (const [name, translation] of Object.entries(corners)) {
    const tire = cylinder(radius, halfLength, detail.wheelSegments, 'x');
    const rim = cylinder(radius * 0.62, halfLength * 1.06, detail.wheelSegments, 'x');
    const tirePos = doc
      .createAccessor()
      .setType('VEC3')
      .setArray(new Float32Array(tire.positions))
      .setBuffer(buffer);
    const tireNrmAcc = doc
      .createAccessor()
      .setType('VEC3')
      .setArray(new Float32Array(withNormals(tire).normals))
      .setBuffer(buffer);
    const tireIdx = doc
      .createAccessor()
      .setType('SCALAR')
      .setArray(new Uint32Array(tire.indices))
      .setBuffer(buffer);
    const rimG = withNormals(rim);
    const rimPos = doc
      .createAccessor()
      .setType('VEC3')
      .setArray(new Float32Array(rimG.positions))
      .setBuffer(buffer);
    const rimNrm = doc
      .createAccessor()
      .setType('VEC3')
      .setArray(new Float32Array(rimG.normals))
      .setBuffer(buffer);
    const rimIdx = doc
      .createAccessor()
      .setType('SCALAR')
      .setArray(new Uint32Array(rimG.indices))
      .setBuffer(buffer);
    const m = doc
      .createMesh(name)
      .addPrimitive(
        doc
          .createPrimitive()
          .setAttribute('POSITION', tirePos)
          .setAttribute('NORMAL', tireNrmAcc)
          .setIndices(tireIdx)
          .setMaterial(tireMat),
      )
      .addPrimitive(
        doc
          .createPrimitive()
          .setAttribute('POSITION', rimPos)
          .setAttribute('NORMAL', rimNrm)
          .setIndices(rimIdx)
          .setMaterial(rimMat),
      );
    scene.addChild(doc.createNode(name).setMesh(m).setTranslation(translation));
  }

  doc.getRoot().setDefaultScene(scene);
  await MeshoptEncoder.ready;
  await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const path = `${OUT_DIR}${id}.${detailKey}.glb`;
  await io.write(path, doc);
  const bytes = statSync(path).size;
  const triangles = doc
    .getRoot()
    .listMeshes()
    .reduce(
      (sum, m) => sum + m.listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0),
      0,
    );
  return { path, bytes, triangles: Math.round(triangles) };
}

const results = [];
for (const [id, spec] of Object.entries(SPECS)) {
  for (const detailKey of ['high', 'medium', 'low']) {
    const r = await buildVehicle(id, spec, detailKey);
    results.push({ id, detail: detailKey, ...r });
    console.log(`${id}.${detailKey}.glb  ${r.triangles} tris  ${(r.bytes / 1024).toFixed(0)} KB`);
  }
}
console.log(JSON.stringify(results));
