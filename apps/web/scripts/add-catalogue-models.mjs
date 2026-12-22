/**
 * Add real catalogue cars to the studio's asset manifest, pointed at the published GLBs in
 * the Hugging Face dataset. Nothing is copied into the repo and nothing is regenerated: the
 * entry carries absolute urls, which the manifest already supports.
 *
 * Reads the three LODs' headers for triangle counts and node names, so the viewer knows what
 * it is loading before it loads it.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const MANIFEST = 'apps/web/public/models/asset_manifest.json';
const BASE = 'https://huggingface.co/datasets/Abdalrahman73/vision-3d-catalogue/resolve/main/models/';
const SLUGS = process.argv.slice(2);

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));

function idFor(slug) {
  return slug.replace(/--/g, '_').replace(/-/g, '_');
}

async function head(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  let triangles = 0;
  for (const m of json.meshes ?? []) {
    for (const p of m.primitives ?? []) {
      const acc = json.accessors[p.indices !== undefined ? p.indices : p.attributes.POSITION];
      triangles += Math.floor(acc.count / 3);
    }
  }
  const nodes = (json.nodes ?? []).filter((n) => n.mesh !== undefined).map((n) => n.name ?? '');
  /* Bounds in world space. The accessor min/max are in the mesh's own space and these
     models carry a node scale (the Audi A3's is 2.36), so reading them raw gives a box
     less than half the car's real size and the camera ends up inside the model. */
  const mins = [Infinity, Infinity, Infinity];
  const maxs = [-Infinity, -Infinity, -Infinity];
  const applyNode = (n, parent) => {
    const m = parent.slice();
    const t = n.translation ?? [0, 0, 0];
    const sc = n.scale ?? [1, 1, 1];
    // translation + uniform-ish scale is all these files use; rotation is ignored and
    // reported rather than silently folded in
    if (n.rotation) rotationSeen = true;
    for (let i = 0; i < 3; i += 1) {
      m[i] = parent[i] * sc[i];
      m[3 + i] = parent[3 + i] + t[i] * parent[i];
    }
    return m;
  };
  let rotationSeen = false;
  const walk = (idx, parent) => {
    const n = json.nodes[idx];
    const m = applyNode(n, parent);
    if (n.mesh !== undefined) {
      for (const p of json.meshes[n.mesh].primitives ?? []) {
        const a = json.accessors[p.attributes.POSITION];
        if (!a?.min || !a?.max) continue;
        for (let c = 0; c < 8; c += 1) {
          for (let i = 0; i < 3; i += 1) {
            const v = ((c >> i) & 1 ? a.max[i] : a.min[i]) * m[i] + m[3 + i];
            mins[i] = Math.min(mins[i], v);
            maxs[i] = Math.max(maxs[i], v);
          }
        }
      }
    }
    for (const ch of n.children ?? []) walk(ch, m);
  };
  for (const root of json.scenes?.[0]?.nodes ?? []) walk(root, [1, 1, 1, 0, 0, 0]);
  if (rotationSeen) console.warn('  note: node rotation present, bounds ignore it:', url);
  const size = [maxs[0] - mins[0], maxs[1] - mins[1], maxs[2] - mins[2]].map((v) =>
    Number.isFinite(v) ? Number(v.toFixed(3)) : 0,
  );
  return { triangles, nodes, bounds: { min: mins.map((v) => Number(v.toFixed(3))), max: maxs.map((v) => Number(v.toFixed(3))), size }, bytes: buf.length };
}

const assets = manifest.assets;
for (const slug of SLUGS) {
  const id = idFor(slug);
  if (assets.some((a) => a.id === id)) {
    console.log('skip, already present:', id);
    continue;
  }
  const lods = [];
  for (const [level, name] of [[0, 'high'], [1, 'medium'], [2, 'low']]) {
    const url = `${BASE}${slug}.${name}.glb`;
    const info = await head(url);
    lods.push({
      level,
      file: `${slug}.${name}.glb`,
      url,
      bytes: info.bytes,
      triangles: info.triangles,
      primitives: info.nodes.length || 1,
      nodes: info.nodes.slice(0, 24).map((n) => ({ name: n, role: 'other' })),
      bounds: info.bounds,
      anchors: {},
    });
    console.log(`${slug} L${level}: ${info.triangles} tris, ${info.nodes.length} nodes, ${(info.bytes / 1e6).toFixed(1)} MB`);
  }
  assets.push({ id, kind: 'vehicle', lods });
}

writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
console.log('assets now:', assets.length, '->', assets.map((a) => a.id).join(', '));
