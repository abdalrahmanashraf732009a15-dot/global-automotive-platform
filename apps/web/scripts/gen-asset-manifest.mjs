// Generates apps/web/public/models/asset_manifest.json from the GLB files that
// actually ship in public/models.
//
// The manifest is a runtime contract about geometry only: which file backs each
// LOD level, the mesh node names inside it, the bounding box, and the anchor
// coordinates (wheel groups, interior point, focus point). It must never carry
// product specs, prices or fitment rules. Those live in PostgreSQL.
//
// Usage:
//   node scripts/gen-asset-manifest.mjs            write the manifest
//   node scripts/gen-asset-manifest.mjs --check    fail if the file on disk has drifted
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { manifestDrift, roleOf } from './asset-manifest-lib.mjs';

const MODELS_DIR = new URL('../public/models/', import.meta.url).pathname;
const OUT = join(MODELS_DIR, 'asset_manifest.json');
const LOD_LEVEL = { low: 2, medium: 1, high: 0 };

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

// World-space AABB of every primitive under one node, with the node's matrix chain.
function nodeWorldBounds(node, parentMatrix) {
  const m = multiply(parentMatrix, node.getMatrix());
  const mesh = node.getMesh();
  const out = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  if (!mesh) return { matrix: m, bounds: out };
  for (const prim of mesh.listPrimitives()) {
    const acc = prim.getAttribute('POSITION');
    if (!acc) continue;
    // Read the real vertex data, not the stored min/max: a quantized accessor holds
    // integers that only become metres after its normalization and the node matrix.
    // getElement already applies an accessor's normalization, so the element values
    // are the quantized position in its own space; the node matrix turns them into metres.
    const element = [];
    const count = acc.getCount();
    for (let i = 0; i < count; i++) {
      acc.getElement(i, element);
      const w = applyMatrix(m, [element[0], element[1], element[2]]);
      for (let k = 0; k < 3; k++) {
        out.min[k] = Math.min(out.min[k], w[k]);
        out.max[k] = Math.max(out.max[k], w[k]);
      }
    }
  }
  return { matrix: m, bounds: out };
}

function multiply(a, b) {
  const o = new Array(16).fill(0);
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++)
      for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function applyMatrix(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}
const round = (n) => Math.round(n * 1000) / 1000;
const centre = (b) => [0, 1, 2].map((k) => round((b.min[k] + b.max[k]) / 2));

async function readAsset(file) {
  const path = join(MODELS_DIR, file);
  const doc = await io.read(path);
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const nodes = [];
  const wheelGroups = new Map();
  let interiorBounds = null;
  const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  let triangles = 0;
  let primitives = 0;

  const walk = (node, parentMatrix) => {
    const { matrix, bounds: nb } = nodeWorldBounds(node, parentMatrix);
    const name = node.getName() || '(unnamed)';
    if (node.getMesh()) {
      const role = roleOf(name);
      nodes.push({ name, role });
      for (const prim of node.getMesh().listPrimitives()) {
        primitives++;
        const idx = prim.getIndices();
        const pos = prim.getAttribute('POSITION');
        triangles += idx ? idx.getCount() / 3 : pos ? pos.getCount() / 3 : 0;
      }
      if (Number.isFinite(nb.min[0])) {
        for (let k = 0; k < 3; k++) {
          bounds.min[k] = Math.min(bounds.min[k], nb.min[k]);
          bounds.max[k] = Math.max(bounds.max[k], nb.max[k]);
        }
      }
      if (role === 'wheel') {
        // A per-corner anchor keeps its own name; older single-group wheels group by prefix.
        const key = /^wheel_anchor_/i.test(name) ? name : name.split('_')[0];
        const g = wheelGroups.get(key) ?? {
          min: [Infinity, Infinity, Infinity],
          max: [-Infinity, -Infinity, -Infinity],
        };
        for (let k = 0; k < 3; k++) {
          g.min[k] = Math.min(g.min[k], nb.min[k]);
          g.max[k] = Math.max(g.max[k], nb.max[k]);
        }
        wheelGroups.set(key, g);
      }
      if (role === 'interior' && Number.isFinite(nb.min[0])) {
        interiorBounds ??= {
          min: [Infinity, Infinity, Infinity],
          max: [-Infinity, -Infinity, -Infinity],
        };
        for (let k = 0; k < 3; k++) {
          interiorBounds.min[k] = Math.min(interiorBounds.min[k], nb.min[k]);
          interiorBounds.max[k] = Math.max(interiorBounds.max[k], nb.max[k]);
        }
      }
    }
    for (const child of node.listChildren()) walk(child, matrix);
  };
  for (const node of scene.listChildren()) walk(node, IDENTITY);

  const size = [0, 1, 2].map((k) => round(bounds.max[k] - bounds.min[k]));
  const anchors = {};
  for (const [key, g] of wheelGroups)
    anchors[/^wheel_anchor_/i.test(key) ? key.toLowerCase() : `wheel_${key.toLowerCase()}`] =
      centre(g);
  if (interiorBounds) anchors.interior = centre(interiorBounds);
  if (Number.isFinite(bounds.min[0])) anchors.focus = centre(bounds);

  return {
    file,
    bytes: statSync(path).size,
    triangles: Math.round(triangles),
    primitives,
    nodes,
    bounds: {
      min: bounds.min.map(round),
      max: bounds.max.map(round),
      size,
    },
    anchors,
  };
}

const files = readdirSync(MODELS_DIR)
  .filter((f) => f.endsWith('.glb'))
  .sort();
const vehicles = new Map();
const parts = [];
for (const file of files) {
  const m = /^([a-z0-9_-]+)\.(low|medium|high)\.glb$/.exec(file);
  const a = await readAsset(file);
  if (m) {
    const id = m[1];
    const entry = vehicles.get(id) ?? { id, kind: 'vehicle', lods: [] };
    entry.lods.push({ level: LOD_LEVEL[m[2]], ...a });
    vehicles.set(id, entry);
  } else {
    parts.push({ id: file.replace(/\.glb$/, ''), kind: 'part', ...a });
  }
}

/* Catalogue models ship from the dataset repo, not from public/models. Their entries are
   derived from the catalogue itself (`src/data/catalogue-3d.json`) rather than kept in a
   second copy here: one source of truth means a model that is not in the catalogue, such
   as a rejected candidate, cannot appear in the runtime manifest by any route. */
const CATALOGUE = new URL('../src/data/catalogue-3d.json', import.meta.url);
let catalogueAssets = [];
try {
  const catalogue = JSON.parse(readFileSync(CATALOGUE, 'utf8'));
  catalogueAssets = (catalogue.assets ?? []).map((a) => ({
    id: a.id,
    kind: 'vehicle',
    /* A source file whose own axes do not match glTF's Y-up is corrected here, in the
       manifest, and applied by the studio at load: the imported file is never edited. */
    ...(a.rotationFix ? { rotationFix: a.rotationFix } : {}),
    lods: (a.lods ?? []).map((l) => ({
      level: l.level,
      file: l.url ?? `${catalogue.baseUrl ?? ''}${l.file}`,
      bytes: l.bytes,
      triangles: l.triangles,
      primitives: l.primitives,
      nodes: l.nodes,
      bounds: l.bounds,
      anchors: l.anchors,
      ...(l.unavailable === true ? { unavailable: true } : {}),
    })),
  }));
} catch {
  catalogueAssets = [];
}

/* Order 084, decision 2: an interior classifies a model, it does not qualify it. The tier is
   read from the file's own node roles, so a row cannot claim an interior the geometry lacks. */
const withStudioTier = (asset) => ({
  ...asset,
  studioTier: (asset.lods ?? []).some((lod) =>
    (lod.nodes ?? []).some((node) => node.role === 'interior'),
  )
    ? 'full'
    : 'exterior',
});

const manifest = {
  schemaVersion: 1,
  units: 'metres',
  coordinateSystem: 'glTF right-handed, Y up, +Z forward',
  notes: [
    'Generated by apps/web/scripts/gen-asset-manifest.mjs from the GLB files in public/models.',
    'Geometry contract only: node names, bounding boxes, anchor coordinates. No specs, prices or fitment.',
    'Anchor coordinates are world-space bounding-box centres of the named node groups in the file.',
    'Catalogue models hosted in the dataset repo are merged from scripts/catalogue-lods.json.',
  ],
  assets: [
    ...[...vehicles.values(), ...parts]
      .map((v) => (v.lods ? { ...v, lods: v.lods.sort((x, y) => x.level - y.level) } : v))
      .map(withStudioTier),
    ...catalogueAssets.map(withStudioTier),
  ],
};

const json = JSON.stringify(manifest, null, 2) + '\n';
if (process.argv.includes('--check')) {
  let current = '';
  try {
    current = readFileSync(OUT, 'utf8');
  } catch {
    console.error('asset_manifest.json is missing; run the generator');
    process.exit(1);
  }
  const problems = manifestDrift(manifest.assets, JSON.parse(current).assets);
  if (JSON.stringify(JSON.parse(current)) !== JSON.stringify(JSON.parse(json))) {
    problems.push('asset_manifest.json differs from the generated manifest; regenerate it');
  }
  if (problems.length > 0) {
    for (const problem of problems) console.error(problem);
    console.error('asset_manifest.json has drifted from the GLB files; regenerate it');
    process.exit(1);
  }
  console.log(`asset_manifest.json matches the ${files.length} GLB files`);
} else {
  writeFileSync(OUT, json);
  console.log(`wrote ${OUT} (${files.length} GLB files, ${manifest.assets.length} assets)`);
}
