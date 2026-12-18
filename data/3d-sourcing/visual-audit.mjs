import fs from 'node:fs';
const state = JSON.parse(fs.readFileSync('state.json', 'utf8'));
// Rejections from the visual audit of all 59 accepted renders (contact sheets).
const REJ = [
  ['mg-zs--single', 'wrong subject: the model is an EV battery pack, not a vehicle'],
  ['nissan-sunny--single', 'broken geometry: mesh renders exploded/tangled'],
  ['kia-sorento--old', 'wrong subject: seat/interior component, not a vehicle'],
  ['kia-rio--old', 'wrong subject: seat/interior component, not a vehicle'],
  ['ford-focus--single', 'toy diecast on a display plinth, low detail'],
  ['audi-a3--single', 'model includes a large ground plane; not a clean vehicle asset'],
  ['volkswagen-jetta--single', 'cutaway model with internals exposed'],
  ['renault-duster--single', 'multi-vehicle scene with open doors'],
  ['seat-ibiza--single', 'modified: body kit, blacked hood, aftermarket wheels'],
  ['mazda-323--single', 'modified: oversized aftermarket wheels'],
  ['seat-leon--single', 'modified: large rear wing and aftermarket wheels'],
];
fs.mkdirSync('glb/reject', { recursive: true });
const done = [];
for (const [id, reason] of REJ) {
  const m = state.models[id];
  if (!m || m.status !== 'accepted') {
    done.push([id, 'skip']);
    continue;
  }
  const uid = m.chosen.uid;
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
  done.push([id, 'rejected->pending']);
}
fs.writeFileSync('state.json', JSON.stringify(state, null, 1));
const acc = Object.values(state.models).filter((m) => m.status === 'accepted').length;
console.log(
  JSON.stringify({
    done,
    accepted: acc,
    pending: Object.values(state.models).filter((m) => m.status === 'pending').length,
  }),
);
