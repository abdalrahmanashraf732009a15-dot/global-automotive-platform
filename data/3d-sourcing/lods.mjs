// Build the three LODs for every accepted model, deadline-capped and resumable.
//   node lods.mjs --deadline 90 [--only <modelId>]
// Writes models/<id>.lod0.glb ... lod2.glb and records sizes/triangles in state.json.
import fs from 'node:fs';
import path from 'node:path';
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
} from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT = '/home/sandbox/work/3d';
const STATE_PATH = path.join(ROOT, 'state.json');
const state = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
const save = () => {
  const t = STATE_PATH + '.tmp';
  fs.writeFileSync(t, JSON.stringify(state));
  fs.renameSync(t, STATE_PATH);
};
const args = process.argv.slice(2);
const arg = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
const DEADLINE = Number(arg('--deadline', '90')) * 1000;
const ONLY = arg('--only', null);
const t0 = Date.now();
const left = () => DEADLINE - (Date.now() - t0);

fs.mkdirSync(path.join(ROOT, 'models'), { recursive: true });
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;

// LOD plan under order 064's weight caps: every shipped file is at most 8 MB compressed.
const PLAN = {
  0: [
    { ratio: 0.5, tex: 1024, error: 0.02 },
    { ratio: 0.28, tex: 512, error: 0.06 },
    { ratio: 0.14, tex: 512, error: 0.2 },
    { ratio: 0.2, tex: 256, error: 0.3, q: 62 },
    { ratio: 0.1, tex: 256, error: 0.5, q: 52 },
  ],
  1: [
    { ratio: 0.3, tex: 512, error: 0.06 },
    { ratio: 0.14, tex: 512, error: 0.2 },
  ],
  2: [
    { ratio: 0.1, tex: 256, error: 0.2 },
    { ratio: 0.05, tex: 256, error: 0.4 },
  ],
};
const CAP = { 0: 8e6, 1: 4e6, 2: 1.5e6 };
const NAMES = { 0: 'high', 1: 'medium', 2: 'low' };

const tris = (doc) =>
  doc
    .getRoot()
    .listMeshes()
    .flatMap((m) => m.listPrimitives())
    .reduce(
      (a, p) => a + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3,
      0,
    );

// Uniformly scale the whole model to 4.5 m and turn it to +Z forward.
// Scaling every node translation, node scale and every POSITION accessor by the same factor is
// correct whatever the hierarchy, so nothing depends on flatten() baking transforms.
function worldExtent(doc) {
  let min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  const scene = doc.getRoot().listScenes()[0];
  for (const node of scene.listChildren()) {
    const stack = [node];
    while (stack.length) {
      const n = stack.pop();
      for (const child of n.listChildren()) stack.push(child);
      const mesh = n.getMesh();
      if (!mesh) continue;
      const m = n.getWorldMatrix();
      for (const p of mesh.listPrimitives()) {
        const acc = p.getAttribute('POSITION');
        if (!acc) continue;
        const a = acc.getMin([]),
          b = acc.getMax([]);
        for (let i = 0; i < 8; i++) {
          const v = [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2], 1];
          const w = [0, 0, 0, 0];
          for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) w[r] += m[c * 4 + r] * v[c];
          for (let k = 0; k < 3; k++) {
            min[k] = Math.min(min[k], w[k]);
            max[k] = Math.max(max[k], w[k]);
          }
        }
      }
    }
  }
  return [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
}

function applyNodeScale(doc, f) {
  for (const n of doc.getRoot().listNodes()) {
    const t = n.getTranslation();
    if (t) n.setTranslation([t[0] * f, t[1] * f, t[2] * f]);
    const sc = n.getScale();
    if (sc) n.setScale([sc[0] * f, sc[1] * f, sc[2] * f]);
  }
}

function scaleModel(doc, targetLen = 4.5) {
  const first = worldExtent(doc);
  for (let pass = 0; pass < 3; pass++) {
    const ext = worldExtent(doc);
    const len = Math.max(...ext);
    if (!Number.isFinite(len) || len <= 0) return null;
    if (Math.abs(len - targetLen) / targetLen <= 0.02) break;
    applyNodeScale(doc, targetLen / len);
  }
  const ext = worldExtent(doc);
  if (ext[0] > ext[2]) {
    const a = -Math.PI / 2,
      qy = [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
    const scene = doc.getRoot().listScenes()[0];
    for (const n of scene.listChildren()) {
      const r = n.getRotation() || [0, 0, 0, 1];
      n.setRotation([
        qy[3] * r[0] + qy[1] * r[2] - qy[2] * r[1],
        qy[3] * r[1] - qy[1] * r[0] + qy[2] * r[3],
        qy[3] * r[2] + qy[1] * r[3] + qy[2] * r[0],
        qy[3] * r[3] - qy[1] * r[1] - qy[2] * r[2],
      ]);
    }
  }
  return { sourceExtent: first };
}

async function build(src, outDir, name) {
  const rows = [];
  let input = src;
  for (const level of [0, 1, 2]) {
    let best = null;
    const srcBytes = fs.statSync(input).size;
    // start at the quality that usually lands under the cap, so big models skip a wasted pass
    const startIdx = level === 0 ? (srcBytes > 45e6 ? 1 : 0) : 0;
    for (const cfg of PLAN[level].slice(startIdx)) {
      const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
        'meshopt.encoder': MeshoptEncoder,
        'meshopt.decoder': MeshoptDecoder,
      });
      const doc = await io.read(input);
      const before = tris(doc);
      // the simplifier only handles triangle lists: drop point/line primitives first
      for (const mesh of doc.getRoot().listMeshes()) {
        for (const prim of mesh.listPrimitives()) {
          if (prim.getMode() !== 4) mesh.removePrimitive(prim);
        }
      }
      await doc.transform(dedup(), flatten(), join(), weld());
      if (level === 0) scaleModel(doc); // lower levels are built from an already-scaled LOD
      await doc.transform(
        center({ pivot: 'below' }),
        simplify({ simplifier: MeshoptSimplifier, ratio: cfg.ratio, error: cfg.error }),
        resample(),
        prune(),
        textureCompress({
          encoder: sharp,
          targetFormat: 'webp',
          resize: [cfg.tex, cfg.tex],
          quality: cfg.q ?? 78,
        }),
      );
      doc
        .createExtension(EXTMeshoptCompression)
        .setRequired(true)
        .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
      const file = path.join(outDir, `${name}.${NAMES[level]}.glb`);
      await io.write(file, doc);
      best = {
        level,
        file: `${name}.${NAMES[level]}.glb`,
        bytes: fs.statSync(file).size,
        triangles: Math.round(tris(doc)),
        sourceTriangles: Math.round(before),
        cfg,
      };
      if (best.bytes <= CAP[level]) break;
    }
    rows.push(best);
    input = path.join(outDir, best.file); // cascade: the next level is built from this one
  }
  return rows;
}

const todo = Object.values(state.models).filter(
  (m) => m.status === 'accepted' && !m.lods && (!ONLY || m.id === ONLY),
);
let done = 0;
for (const m of todo) {
  if (left() < 20000) break;
  const src = path.join(ROOT, 'glb', 'keep', `${m.chosen.uid}.glb`);
  if (!fs.existsSync(src)) {
    m.lodsError = 'source glb missing';
    save();
    continue;
  }
  try {
    const rows = await build(src, path.join(ROOT, 'models'), m.id);
    if (rows[0].bytes > CAP[0]) {
      for (const r of rows) fs.rmSync(path.join(ROOT, 'models', r.file), { force: true });
      m.status = 'rejected';
      m.reason = `over the 8 MB compressed cap even at the lowest quality (${(rows[0].bytes / 1e6).toFixed(1)} MB)`;
      m.rejected = m.rejected || [];
      m.rejected.push({ uid: m.chosen.uid, name: m.chosen.name, reason: m.reason, weight: true });
      delete m.lods;
      save();
      console.error(m.id, 'weight rejection', m.reason);
      continue;
    }
    m.lods = rows;
    const full = path.join(ROOT, 'models', `${m.id}.full.glb`);
    try {
      if (fs.existsSync(full)) fs.rmSync(full);
      fs.linkSync(src, full);
    } catch {
      fs.copyFileSync(src, full);
    }
    m.full = { file: `${m.id}.full.glb`, bytes: fs.statSync(full).size, sha256: m.chosen.sha256 };
    const t = rows.map((l) => l.triangles);
    if (t[2] > t[0] * 0.4)
      m.lodsWarn = `LOD2 is ${Math.round((t[2] / t[0]) * 100)}% of LOD0: the mesh resisted simplification`;
    save();
    done++;
    console.error(
      new Date().toISOString().slice(11, 19),
      m.id,
      'lods',
      m.lods.map((l) => `${(l.bytes / 1e6).toFixed(1)}MB/${l.triangles}`).join(' '),
    );
  } catch (e) {
    m.lodsError = String(e.message || e).slice(0, 200);
    save();
    console.error(m.id, 'lods failed', m.lodsError);
  }
}
save();
console.log(
  JSON.stringify({
    built: done,
    elapsed: Math.round((Date.now() - t0) / 1000),
    withLods: Object.values(state.models).filter((m) => m.lods).length,
  }),
);
