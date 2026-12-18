// Builds catalogue-manifest.json: one entry per accepted model, with licence, attribution,
// tier, renders, LOD files and their sha256. Geometry fields stay compatible with the
// studio's asset manifest (id, kind, lods[].file/bytes/triangles).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = '/home/sandbox/work/3d';
const BASE_URL =
  process.env.CATALOGUE_BASE_URL ||
  'https://huggingface.co/datasets/vision-3d/catalogue/resolve/main/models/';
// renders sit beside models/ in the same dataset repo
const RENDERS_BASE_URL =
  process.env.CATALOGUE_RENDERS_URL || BASE_URL.replace(/models\/$/, 'renders/');
const state = JSON.parse(fs.readFileSync(path.join(ROOT, 'state.json'), 'utf8'));

const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const LICENCE = {
  'CC0 Public Domain': {
    url: 'https://creativecommons.org/publicdomain/zero/1.0/',
    attributionRequired: false,
  },
  'CC Attribution': {
    url: 'https://creativecommons.org/licenses/by/4.0/',
    attributionRequired: true,
  },
  'CC Attribution-ShareAlike': {
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionRequired: true,
  },
};

// geometry (nodes, bounds, anchors, primitives) comes from the studio's own generator so the
// runtime contract is the studio's, not a second one invented here.
const geomPath = path.join(ROOT, 'stage/public/models/asset_manifest.json');
const geom = fs.existsSync(geomPath)
  ? JSON.parse(fs.readFileSync(geomPath, 'utf8'))
  : { assets: [] };
const geomById = new Map(geom.assets.map((a) => [a.id, a]));

const assets = [];
for (const m of Object.values(state.models)) {
  if (m.status !== 'accepted' || !m.lods) continue;
  const c = m.chosen;
  const lic = LICENCE[c.licence] || { url: '', attributionRequired: true };
  const short =
    c.licence === 'CC0 Public Domain'
      ? 'CC0-1.0'
      : c.licence === 'CC Attribution-ShareAlike'
        ? 'CC-BY-SA-4.0'
        : 'CC-BY-4.0';
  const g = geomById.get(m.id);
  const geomLods = g ? g.lods : [];
  const lods = (m.lods || []).map((l) => {
    const f = path.join(ROOT, 'models', l.file);
    const gl = geomLods.find((x) => x.level === l.level) || {};
    return {
      level: l.level,
      file: l.file,
      url: BASE_URL + l.file,
      bytes: l.bytes,
      triangles: l.triangles,
      sourceTriangles: l.sourceTriangles,
      primitives: gl.primitives ?? 0,
      nodes: gl.nodes ?? [],
      bounds: gl.bounds ?? { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0] },
      anchors: gl.anchors ?? {},
      sha256: fs.existsSync(f) ? sha(f) : null,
    };
  });
  assets.push({
    id: m.id,
    kind: 'vehicle',
    car: m.car,
    make: m.make,
    model: m.model,
    tier: m.tier,
    // generation comes from the source page (m.gen), never from the demand-list row
    generation: (m.gen && m.gen.code) || m.generation,
    years: (m.gen && m.gen.years) || m.years,
    generationSource: (m.gen && m.gen.evidence) || null,
    render: `${RENDERS_BASE_URL}${m.id}_hero.jpg`,
    interiorRender: `${RENDERS_BASE_URL}${m.id}_inside.jpg`,
    license_type: c.licenceType || short.toLowerCase(),
    license_url: lic.url || 'https://creativecommons.org/licenses/by/4.0/',
    license_label: c.licence,
    license_commercial_use: true,
    license_attribution_required: lic.attributionRequired,
    license_share_alike: !!c.shareAlike,
    source_url: c.url,
    sha256: c.sha256,
    full: m.full || null,
    attribution: `"${c.name}" (${c.url}) by ${c.author || 'unknown'}, licensed ${c.licence} (${lic.url}). Modified: re-exported to glTF binary, geometry welded and simplified, textures resized and converted to WebP, meshopt compression (three LOD levels).`,
    source: {
      provider: 'Sketchfab',
      uid: c.uid,
      url: c.url,
      author: c.author,
      name: c.name,
      bytes: c.size,
      triangles: c.tris,
      retrievedAt: new Date().toISOString().slice(0, 10),
    },
    lods,
  });
}

const manifest = {
  schemaVersion: 1,
  units: 'metres',
  coordinateSystem: 'glTF right-handed, Y up, +Z forward',
  baseUrl: BASE_URL,
  notes: [
    'Catalogue manifest for the VISION studio. Geometry fields (id, kind, lods[].file/bytes/triangles) match the studio asset manifest; the extra fields are catalogue metadata.',
    'file is relative to baseUrl when baseUrl is set, otherwise to the studio public/models directory. Every uploaded file carries a sha256 so a mismatch can be detected.',
    'tier: main = model years 2010-2027; enthusiast = pre-2010 Egyptian youth cars, single generation.',
    'Licences are CC0, CC BY or CC BY-SA only, so commercial use and modification are allowed; attribution text is per asset.',
  ],
  count: assets.length,
  assets,
};
fs.writeFileSync(path.join(ROOT, 'catalogue-manifest.json'), JSON.stringify(manifest, null, 1));
console.log(
  JSON.stringify({
    assets: assets.length,
    withLods: assets.filter((a) => a.lods.length === 3).length,
  }),
);
