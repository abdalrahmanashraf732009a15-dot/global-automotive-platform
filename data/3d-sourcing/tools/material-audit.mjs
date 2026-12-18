import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

const GLASS_NAME = /glass|windscreen|windshield|window|screen|optic/i;
const LAMP_NAME = /light|lamp|emissive/i;
const NEVER =
  /(?:^|[^a-z])(?:shadow|ground|plane|floor|tyre|tire|rubber|brake|disc|caliper|plate|badge|logo|decal|chrome|interior|seat|leather|dash|stitch|fabric|carpet)/;
const ALWAYS = /body|paint|shell/;

function role(name, base, alphaMode, alpha, emissive, map) {
  const n = (name || '').toLowerCase();
  if (LAMP_NAME.test(n)) return 'lamp';
  if (GLASS_NAME.test(n)) return 'glass';
  if (NEVER.test(n)) return 'trim';
  if (alphaMode !== 'OPAQUE' || alpha < 0.99) return 'glass';
  const esum = emissive[0] + emissive[1] + emissive[2];
  if (esum > 0.02) {
    const same =
      Math.abs(emissive[0] - base[0]) < 0.08 &&
      Math.abs(emissive[1] - base[1]) < 0.08 &&
      Math.abs(emissive[2] - base[2]) < 0.08;
    if (!same) return 'trim';
  }
  if (ALWAYS.test(n)) return 'body';
  if (map) return 'body';
  const luma = 0.2126 * base[0] + 0.7152 * base[1] + 0.0722 * base[2];
  return luma >= 0.02 ? 'body' : 'dark';
}

const ids = fs.readFileSync('/tmp/kept.txt', 'utf8').split('\n').filter(Boolean);
const rows = [];
for (const id of ids) {
  const file = `models/${id}.low.glb`;
  try {
    const doc = await io.read(file);
    const mats = doc.getRoot().listMaterials();
    const counts = { body: 0, glass: 0, lamp: 0, trim: 0, dark: 0 };
    const names = [];
    for (const m of mats) {
      const base = m.getBaseColorFactor();
      const r = role(
        m.getName(),
        [base[0], base[1], base[2]],
        m.getAlphaMode(),
        m.getAlpha(),
        m.getEmissiveFactor(),
        Boolean(m.getBaseColorTexture()),
      );
      counts[r]++;
      names.push(`${m.getName() || '(unnamed)'}:${r}`);
    }
    rows.push({ id, materials: mats.length, ...counts, detail: names.join(',') });
  } catch (e) {
    rows.push({ id, materials: -1, error: String(e).slice(0, 60) });
  }
}
fs.writeFileSync('/tmp/material-audit.json', JSON.stringify(rows, null, 1));
const header = ['model', 'materials', 'body', 'glass', 'lamp', 'trim', 'dark'];
const tsv = [
  header.join('\t'),
  ...rows.map((r) =>
    [
      r.id,
      r.materials,
      r.body ?? '-',
      r.glass ?? '-',
      r.lamp ?? '-',
      r.trim ?? '-',
      r.dark ?? '-',
    ].join('\t'),
  ),
];
fs.writeFileSync('/tmp/material-audit.tsv', tsv.join('\n') + '\n');
const single = rows.filter((r) => r.materials === 1);
const noBody = rows.filter((r) => r.materials > 0 && (r.body ?? 0) === 0);
console.log(
  JSON.stringify({
    models: rows.length,
    singleMaterial: single.map((r) => r.id),
    noBodyMaterial: noBody.map((r) => r.id),
    avgMaterials: +(rows.reduce((s, r) => s + Math.max(0, r.materials), 0) / rows.length).toFixed(
      1,
    ),
  }),
);
