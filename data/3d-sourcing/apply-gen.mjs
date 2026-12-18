// Apply the generation audit: reject the mismatched models and record each accepted model's real
// generation (read from the source page) so the manifest never carries a demand-list year.
import fs from 'node:fs';
const state = JSON.parse(fs.readFileSync('state.json', 'utf8'));
const fix = JSON.parse(fs.readFileSync('generation-fix.json', 'utf8'));
fs.mkdirSync('glb/reject', { recursive: true });
const rej = [],
  gen = [];
for (const [id, [code, years, why, note]] of Object.entries(fix.reject)) {
  const m = state.models[id];
  if (!m || m.status !== 'accepted') {
    rej.push([id, 'skip']);
    continue;
  }
  const uid = m.chosen.uid;
  const reason = `generation mismatch: source is ${code} (${years}) - ${note}`;
  m.rejected = m.rejected || [];
  m.rejected.push({ uid, name: m.chosen.name, reason, tris: m.chosen.tris });
  m.tried = m.tried || [];
  if (!m.tried.includes(uid)) m.tried.push(uid);
  state.rejectLog = state.rejectLog || [];
  state.rejectLog.push({
    car: m.car,
    slot: m.id,
    name: m.chosen.name,
    reason,
    weight: false,
    at: new Date().toISOString(),
  });
  for (const lod of ['high', 'medium', 'low'])
    fs.rmSync(`models/${id}.${lod}.glb`, { force: true });
  if (fs.existsSync(`glb/keep/${uid}.glb`))
    fs.renameSync(`glb/keep/${uid}.glb`, `glb/reject/${uid}.glb`);
  m.status = 'pending';
  delete m.chosen;
  delete m.full;
  delete m.lods;
  m.renders = false;
  rej.push([id, 'reopened']);
}
for (const [id, [code, years, evidence]] of Object.entries(fix.gen)) {
  const m = state.models[id];
  if (!m || m.status !== 'accepted') {
    gen.push([id, 'skip']);
    continue;
  }
  m.gen = { code, years, evidence, source: 'sketchfab title/description' };
  gen.push([id, `${code} ${years}`]);
}
fs.writeFileSync('state.json', JSON.stringify(state, null, 1));
const a = Object.values(state.models).filter((x) => x.status === 'accepted').length;
console.log(JSON.stringify({ rejected: rej.length, genSet: gen.length, accepted: a }));
