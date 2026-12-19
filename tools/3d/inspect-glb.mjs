#!/usr/bin/env node
/**
 * Reads a GLB and answers one question from its contents: does this file carry an
 * interior, and if the file cannot say, why not.
 *
 * The manifest's `roleOf(name)` classifies a node by its name prefix (`^interior`),
 * which is a claim about how a file was authored, not about what it contains. A model
 * whose cabin is a single mesh called `Object_17` is then "no interior", and a model
 * whose only `interior` node is an empty group is "has interior". This module does not
 * read names at all: it reads the glTF structure - nodes, meshes, primitives, materials,
 * textures, and the POSITION accessor bounds every primitive already carries - and
 * decides from geometry.
 *
 * Three answers, never two:
 *   present      the geometry proves a cabin interior exists
 *   absent       the geometry proves it does not
 *   unverifiable the file cannot answer (merged shell, no bounds, no primitives)
 *
 * `unverifiable` is not a rejection. It is a record that says what is missing.
 *
 * Usage:  node tools/3d/inspect-glb.mjs <file.glb> [more.glb ...] [--json]
 */
import { readFileSync } from 'node:fs';

/* ---------------------------------------------------------------- container */

/** Split a GLB into its JSON and BIN chunks. Throws when the container is malformed. */
export function parseGlb(buf, { partial = false } = {}) {
  if (buf.length < 20) throw new Error('shorter than a GLB header');
  const magic = buf.readUInt32LE(0);
  if (magic !== 0x46546c67) throw new Error(`not a GLB (magic 0x${magic.toString(16)})`);
  const version = buf.readUInt32LE(4);
  if (version !== 2) throw new Error(`glTF version ${version}, only 2 is read`);
  const total = buf.readUInt32LE(8);
  if (total > buf.length && !partial)
    throw new Error(`header says ${total} bytes, file is ${buf.length}`);
  let off = 12;
  let json = null;
  let bin = null;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32LE(off);
    const type = buf.readUInt32LE(off + 4);
    const start = off + 8;
    const end = start + len;
    if (end > buf.length) {
      // A partial read legitimately stops mid-chunk; everything after the JSON chunk is
      // binary we do not need.
      if (partial) break;
      throw new Error('a chunk runs past the end of the file');
    }
    if (type === 0x4e4f534a) {
      if (end > buf.length) throw new Error('the JSON chunk is not in the bytes fetched');
      json = JSON.parse(buf.slice(start, end).toString('utf8'));
    } else if (type === 0x004e4942) bin = end <= buf.length ? buf.slice(start, end) : null;
    off = end + ((4 - (len % 4)) % 4);
  }
  if (!json) throw new Error('no JSON chunk');
  return { json, bin };
}

/* ------------------------------------------------------------------- maths */

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** Column-major 4x4 multiply, the order glTF stores matrices in. */
export function mul(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c += 1)
    for (let r = 0; r < 4; r += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) sum += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = sum;
    }
  return out;
}

/** A node's local matrix: an explicit matrix if it has one, otherwise its TRS. */
export function localMatrix(node) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) return node.matrix.slice();
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const x2 = qx + qx,
    y2 = qy + qy,
    z2 = qz + qz;
  const xx = qx * x2,
    xy = qx * y2,
    xz = qx * z2;
  const yy = qy * y2,
    yz = qy * z2,
    zz = qz * z2;
  const wx = qw * x2,
    wy = qw * y2,
    wz = qw * z2;
  return [
    (1 - (yy + zz)) * sx,
    (xy + wz) * sx,
    (xz - wy) * sx,
    0,
    (xy - wz) * sy,
    (1 - (xx + zz)) * sy,
    (yz + wx) * sy,
    0,
    (xz + wy) * sz,
    (yz - wx) * sz,
    (1 - (xx + yy)) * sz,
    0,
    tx,
    ty,
    tz,
    1,
  ];
}

/** The eight corners of a box, transformed, folded back into one axis-aligned box. */
export function transformAabb(m, min, max) {
  const corners = [];
  for (const x of [min[0], max[0]])
    for (const y of [min[1], max[1]])
      for (const z of [min[2], max[2]])
        corners.push([
          m[0] * x + m[4] * y + m[8] * z + m[12],
          m[1] * x + m[5] * y + m[9] * z + m[13],
          m[2] * x + m[6] * y + m[10] * z + m[14],
        ]);
  const outMin = [Infinity, Infinity, Infinity];
  const outMax = [-Infinity, -Infinity, -Infinity];
  for (const c of corners)
    for (let i = 0; i < 3; i += 1) {
      outMin[i] = Math.min(outMin[i], c[i]);
      outMax[i] = Math.max(outMax[i], c[i]);
    }
  return { min: outMin, max: outMax };
}

/** True when two boxes share any volume. */
const overlaps = (a, b, eps = 1e-6) =>
  a.min.every((v, i) => v < b.max[i] - eps) && a.max.every((v, i) => v > b.min[i] + eps);

const inside = (box, outer, eps) =>
  box.min.every((v, i) => v >= outer.min[i] - eps) &&
  box.max.every((v, i) => v <= outer.max[i] + eps);

const volume = (b) => (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);

/* ------------------------------------------------------------------- parts */

/** Every primitive in the file, with the world box its POSITION accessor describes. */
export function primitives(json) {
  const out = [];
  const nodes = json.nodes ?? [];
  const meshes = json.meshes ?? [];
  const accessors = json.accessors ?? [];

  const walk = (index, parent) => {
    const node = nodes[index] ?? {};
    const world = mul(parent, localMatrix(node));
    if (typeof node.mesh === 'number') {
      const mesh = meshes[node.mesh] ?? { primitives: [] };
      for (const [pi, prim] of (mesh.primitives ?? []).entries()) {
        const acc = accessors[prim.attributes?.POSITION ?? -1];
        const min = acc?.min;
        const max = acc?.max;
        const hasBounds = Array.isArray(min) && Array.isArray(max) && min.length === 3;
        const box = hasBounds ? transformAabb(world, min, max) : null;
        const indices = accessors[prim.indices ?? -1];
        const vertexCount = acc?.count ?? 0;
        const triangles = indices?.count
          ? Math.floor(indices.count / 3)
          : Math.floor(vertexCount / 3);
        out.push({
          node: index,
          nodeName: node.name ?? '',
          mesh: node.mesh,
          meshName: mesh.name ?? '',
          primitive: pi,
          material: typeof prim.material === 'number' ? prim.material : null,
          hasBounds,
          box,
          triangles,
        });
      }
    }
    for (const child of node.children ?? []) walk(child, world);
  };

  const roots =
    Array.isArray(json.scenes) && json.scenes.length
      ? (json.scenes[json.scene ?? 0]?.nodes ?? [])
      : nodes.map((_, i) => i);
  for (const root of roots) walk(root, IDENTITY);
  return out;
}

/* -------------------------------------------------------------------- rules */

/**
 * The decision, from geometry only.
 *
 * A vehicle's own box is the union of every primitive, so it needs no names. The cabin
 * is the middle of that box: the interior of a car sits between the axles along the
 * length, and above the sill along the height, inboard of the flanks across the width.
 * A primitive is cabin geometry when its whole box falls inside that region AND it is
 * not the shell itself - a primitive that fills the vehicle's box is the body, whatever
 * it is called.
 *
 * `present` needs cabin geometry that is more than a token: at least two primitives, or
 * one carrying at least MIN_INTERIOR_TRIANGLES triangles. One triangle inside the cabin
 * is a stray face, not an interior.
 *
 * `unverifiable` is returned when the file cannot support the question at all: no
 * primitives, primitives with no POSITION bounds, or a single primitive that covers the
 * whole vehicle (a merged shell, where nothing can be attributed to a cabin).
 */
export const CABIN_LENGTH = [0.15, 0.85]; // fraction of the vehicle's length
export const CABIN_HEIGHT = [0.2, 0.92]; // fraction of the vehicle's height
export const CABIN_WIDTH = [0.1, 0.9]; // fraction of the vehicle's width
export const MIN_INTERIOR_TRIANGLES = 400;
export const SHELL_FILL = 0.85; // a primitive filling this much of the vehicle box is the shell

export function classify(prims) {
  const bounded = prims.filter((p) => p.hasBounds && p.box);
  const reasons = [];
  if (!prims.length)
    return { interior: 'unverifiable', reason: 'the file has no primitives', prims };
  if (bounded.length !== prims.length)
    reasons.push(`${prims.length - bounded.length} primitive(s) carry no POSITION bounds`);
  if (bounded.length < 2)
    return {
      interior: 'unverifiable',
      reason: reasons.length
        ? reasons.join('; ') + ', so nothing can be attributed to a cabin'
        : 'a single primitive: a merged shell, so nothing can be attributed to a cabin',
      prims,
    };

  const whole = bounded.reduce(
    (acc, p) => ({
      min: acc.min.map((v, i) => Math.min(v, p.box.min[i])),
      max: acc.max.map((v, i) => Math.max(v, p.box.max[i])),
    }),
    { min: [...bounded[0].box.min], max: [...bounded[0].box.max] },
  );
  const size = whole.max.map((v, i) => v - whole.min[i]);
  const span = (frac, i) => [whole.min[i] + size[i] * frac[0], whole.min[i] + size[i] * frac[1]];
  const [x0, x1] = span(CABIN_LENGTH, 0);
  const [y0, y1] = span(CABIN_HEIGHT, 1);
  const [z0, z1] = span(CABIN_WIDTH, 2);
  const cabin = { min: [x0, y0, z0], max: [x1, y1, z1] };

  const shell = bounded.filter((p) => volume(p.box) >= volume(whole) * SHELL_FILL);
  const inCabin = bounded.filter((p) => !shell.includes(p) && inside(p.box, cabin, 1e-6));
  const triangles = inCabin.reduce((n, p) => n + p.triangles, 0);

  const evidence = {
    primitives: prims.length,
    bounded: bounded.length,
    shellPrimitives: shell.length,
    cabinPrimitives: inCabin.length,
    cabinTriangles: triangles,
    vehicleBox: whole,
    cabinBox: cabin,
    cabinMeshes: [
      ...new Set(inCabin.map((p) => p.meshName || p.nodeName || `mesh ${p.mesh}`)),
    ].slice(0, 8),
  };

  /* A negative is only a negative when the cabin region is genuinely empty. A primitive
     that reaches into the cabin without sitting wholly inside it may be the interior
     merged with something else - a cabin modelled into the body mesh, or one trim mesh
     spanning the doors - and no rule can separate those from geometry alone. The
     `inside` render of bmw-x3--old shows a dashboard and seats while none of its 20
     primitives is contained by the cabin box: that is why this distinction exists. */
  const reachingIn = bounded.filter((p) => !shell.includes(p) && overlaps(p.box, cabin));
  if (inCabin.length >= 2 || triangles >= MIN_INTERIOR_TRIANGLES)
    return {
      interior: 'present',
      reason: `${inCabin.length} primitive(s) wholly inside the cabin volume, ${triangles} triangles`,
      evidence,
      prims,
    };
  if (reasons.length)
    return {
      interior: 'unverifiable',
      reason: `${reasons.join('; ')}; the bounded part shows no cabin geometry`,
      evidence: { ...evidence, reachingIn: reachingIn.length },
      prims,
    };
  if (inCabin.length)
    return {
      interior: 'unverifiable',
      reason: `${inCabin.length} primitive(s) sit inside the cabin but carry only ${triangles} triangles: too little to call an interior, and enough that the cabin is not empty`,
      evidence: { ...evidence, reachingIn: reachingIn.length },
      prims,
    };
  if (reachingIn.length)
    return {
      interior: 'unverifiable',
      reason: `${reachingIn.length} primitive(s) reach into the cabin volume but none sits wholly inside it, so the geometry cannot separate an interior from the body`,
      evidence: { ...evidence, reachingIn: reachingIn.length },
      prims,
    };
  return {
    interior: 'absent',
    reason: 'no primitive reaches the cabin volume: the cabin region is empty in this file',
    evidence: { ...evidence, reachingIn: 0 },
    prims,
  };
}

/** The whole answer for one file. */
export function inspect(file) {
  const buf = readFileSync(file);
  const { json } = parseGlb(buf);
  const prims = primitives(json);
  const verdict = classify(prims);
  return {
    file,
    bytes: buf.length,
    meshes: (json.meshes ?? []).length,
    materials: (json.materials ?? []).length,
    textures: (json.textures ?? []).length,
    images: (json.images ?? []).length,
    ...verdict,
    prims: undefined,
  };
}

/**
 * The same answer for a file that is not on disk.
 *
 * Only the JSON chunk is needed - node names, transforms, and the POSITION bounds every
 * accessor carries - so the head of the file is fetched with a Range request instead of
 * the whole model. A 1 MB GLB answers in about 64 KB of transfer.
 */
export async function inspectUrl(url, { headBytes = 65536 } = {}) {
  const grab = async (n) => {
    const res = await fetch(url, { headers: { Range: `bytes=0-${n - 1}` } });
    if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  };
  let buf = await grab(headBytes);
  let json;
  try {
    ({ json } = parseGlb(buf, { partial: true }));
  } catch (e) {
    // The JSON chunk is longer than the head we took: ask for exactly it.
    const total = buf.readUInt32LE(8);
    const len = buf.readUInt32LE(12);
    if (String(e.message).includes('JSON chunk') && 20 + len < total) {
      buf = await grab(20 + len + 8);
      ({ json } = parseGlb(buf, { partial: true }));
    } else throw e;
  }
  const prims = primitives(json);
  const verdict = classify(prims);
  return {
    file: url.split('/').pop(),
    meshes: (json.meshes ?? []).length,
    materials: (json.materials ?? []).length,
    textures: (json.textures ?? []).length,
    images: (json.images ?? []).length,
    ...verdict,
    prims: undefined,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const files = args.filter((a) => !a.startsWith('--'));
  const out = files.map((f) => {
    try {
      return inspect(f);
    } catch (e) {
      return { file: f, interior: 'unverifiable', reason: `cannot be read: ${e.message}` };
    }
  });
  if (asJson) {
    console.log(JSON.stringify(out, null, 2));
  } else {
    for (const r of out) {
      const ev = r.evidence
        ? ` [cabin ${r.evidence.cabinPrimitives} prim / ${r.evidence.cabinTriangles} tri of ${r.evidence.primitives}]`
        : '';
      console.log(
        `${r.interior.padEnd(12)} ${r.file.split('/').pop().padEnd(34)} ${r.reason}${ev}`,
      );
    }
  }
  process.exit(0);
}
