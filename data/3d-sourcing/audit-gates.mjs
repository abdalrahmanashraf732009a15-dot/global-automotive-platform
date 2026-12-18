// Run the #242 stock/realism gates over every accepted model.
// metadata comes from the live Sketchfab record (title + tags), inspection from the
// GLB we actually shipped (node names, material names, triangles).
import fs from 'node:fs';
import { stockVerdict, realismVerdict } from '/tmp/gates/scripts/models/gate.mjs';

const TOKEN = fs
  .readFileSync('/home/sandbox/.vault/sketchfab-api-token-8b1d5d/password', 'utf8')
  .trim();
const state = JSON.parse(fs.readFileSync('state.json', 'utf8'));
const acc = Object.values(state.models).filter(
  (m) => m.status === 'accepted' || (m.chosen && m.id === 'lamborghini-countach--old'),
);

function glbFacts(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) return { ok: false, error: 'not a glb' };
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const accessors = json.accessors || [];
  let tris = 0;
  for (const mesh of json.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const pos = prim.attributes && prim.attributes.POSITION;
      const count = prim.indices != null ? accessors[prim.indices]?.count : accessors[pos]?.count;
      if (count) tris += count / 3;
    }
  }
  return {
    ok: true,
    triangles: Math.round(tris),
    nodeNames: (json.nodes || []).map((n) => n.name).filter(Boolean),
    materialNames: (json.materials || []).map((n) => n.name).filter(Boolean),
  };
}

const rows = [];
let i = 0;
const queue = [...acc];
async function worker() {
  while (queue.length) {
    const m = queue.shift();
    i++;
    const uid = m.chosen.uid;
    let meta = { title: m.chosen.name, tags: [] };
    try {
      const r = await fetch(`https://api.sketchfab.com/v3/models/${uid}`, {
        headers: { Authorization: `Token ${TOKEN}` },
      });
      if (r.ok) {
        const j = await r.json();
        meta = {
          title: j.name || m.chosen.name,
          tags: Array.isArray(j.tags) ? j.tags.map((t) => t.name || t) : [],
        };
      }
    } catch (e) {
      /* keep the local title */
    }
    const file = `glb/keep/${uid}.glb`;
    const ins = fs.existsSync(file) ? glbFacts(file) : { ok: false, error: 'file missing' };
    const stock = stockVerdict(meta, ins);
    const real = realismVerdict(meta, ins);
    rows.push({
      slot: m.id,
      car: m.car,
      name: meta.title,
      tags: meta.tags,
      triangles: ins.triangles ?? null,
      stock,
      realism: real,
      pass: stock.ok && real.ok,
    });
    if (i % 20 === 0) process.stderr.write(`${i}/${acc.length}\n`);
  }
}
await Promise.all([worker(), worker(), worker(), worker(), worker()]);
fs.writeFileSync('gates.json', JSON.stringify(rows, null, 1));
const failed = rows.filter((r) => !r.pass);
const L = [
  '# بوابات #242 على الـ113',
  '',
  `| العربية | الموديل | stock | realistic |`,
  '| --- | --- | --- | --- |',
];
for (const r of rows)
  L.push(
    `| ${r.car} (${r.slot}) | ${r.name} | ${r.stock.ok ? '✅' : '❌ ' + r.stock.reason} | ${r.realism.ok ? '✅' : '❌ ' + r.realism.reason} |`,
  );
fs.writeFileSync('gates-table.md', L.join('\n') + '\n');
console.log(
  JSON.stringify(
    {
      total: rows.length,
      pass: rows.length - failed.length,
      failed: failed.map((f) => ({
        slot: f.slot,
        stock: f.stock.reason,
        realism: f.realism.reason,
      })),
    },
    null,
    1,
  ),
);
