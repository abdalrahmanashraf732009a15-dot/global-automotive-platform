// Inventory of every asset file on disk: path, bytes, sha256, and what it belongs to.
// The catalogue is frozen, so this is the record that lets us rebuild the tree if the
// sandbox is lost. Written to disk-manifest.json.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const state = JSON.parse(fs.readFileSync('state.json', 'utf8'));
const byUid = new Map();
const byId = new Map();
for (const m of Object.values(state.models)) {
  byId.set(m.id, m);
  if (m.chosen) byUid.set(m.chosen.uid, m);
}
const rows = [];
const add = (dir, kind, matcher) => {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    if (!matcher(f)) continue;
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (!st.isFile()) continue;
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    rows.push({ kind, path: p, file: f, bytes: st.size, sha256, ...refOf(kind, f) });
  }
};
const refOf = (kind, f) => {
  if (kind === 'source') {
    const m = byUid.get(f.replace(/\.glb$/, ''));
    return m ? { slot: m.id, car: m.car, status: m.status } : {};
  }
  const id = f.replace(/\.(high|medium|low)\.glb$/, '').replace(/_(hero|inside)\.jpg$/, '');
  const m = byId.get(id);
  return m ? { slot: m.id, car: m.car, status: m.status } : {};
};
add('glb/keep', 'source', (f) => f.endsWith('.glb'));
add('models', 'lod', (f) => /\.(high|medium|low)\.glb$/.test(f));
add('out', 'render', (f) => /_(hero|inside)\.jpg$/.test(f));
const totals = {};
for (const r of rows) {
  totals[r.kind] = totals[r.kind] || { files: 0, bytes: 0 };
  totals[r.kind].files++;
  totals[r.kind].bytes += r.bytes;
}
fs.writeFileSync(
  'disk-manifest.json',
  JSON.stringify(
    { generatedAt: new Date().toISOString(), root: process.cwd(), totals, files: rows },
    null,
    1,
  ),
);
console.log(JSON.stringify({ totals, files: rows.length }, null, 1));
