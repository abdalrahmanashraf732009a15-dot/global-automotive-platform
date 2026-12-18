// The "not found" list: every car that produced no accepted model, why, and how many candidate
// models were examined. Written as JSON and as a readable markdown list.
import fs from 'node:fs';
const ROOT = '/home/sandbox/work/3d';
const s = JSON.parse(fs.readFileSync(`${ROOT}/state.json`, 'utf8'));
const cars = JSON.parse(fs.readFileSync(`${ROOT}/cars.json`, 'utf8'));
const byId = new Map(cars.map((c) => [c.id, c]));
const searchUrl = (car) =>
  `https://sketchfab.com/search?type=models&q=${encodeURIComponent(car)}&downloadable=true&sort_by=-likeCount`;

const bucket = (r) => {
  if (/generation ambiguous/i.test(r)) return 'no model year or generation code on the source page';
  if (/generation mismatch/i.test(r)) return 'source is a different generation than the row';
  if (/duplicate generation/i.test(r)) return 'same generation already accepted for this car';
  if (/long-wheelbase|LWB/i.test(r)) return 'long-wheelbase body, not sold in Egypt';
  if (/geometry only|textures/i.test(r)) return 'geometry only, no textures';
  if (/60 MB|cap/i.test(r)) return 'over the raw size cap';
  if (/8 MB|compressed cap/i.test(r)) return 'over the shipped size cap after compression';
  if (/low-poly|triangles/i.test(r)) return 'too low-poly to look real';
  if (/livery|sponsor|decal/i.test(r)) return 'livery, sponsor marks or race car';
  if (/race|dtm/i.test(r)) return 'race car, not the stock car';
  if (/modified|variant|performance/i.test(r))
    return 'modified or performance variant, not the stock car';
  if (/download|rate|no glb/i.test(r)) return 'download failed or no glb archive';
  if (/photogrammetr|scan|rusty/i.test(r)) return 'scan or non-stock subject';
  return 'other';
};

const rows = [];
for (const c of Object.values(s.cars)) {
  const models = Object.values(s.models).filter((m) => m.carId === c.id);
  const accepted = models.filter((m) => m.status === 'accepted');
  const pending = models.filter((m) => m.status === 'pending');
  if (pending.length || accepted.length) continue;
  const cands = c.candidates || [];
  const breakdown = {};
  let examined = 0;
  const sample = [];
  for (const m of models) {
    for (const r of m.rejected || []) {
      examined++;
      const b = bucket(r.reason || '');
      breakdown[b] = (breakdown[b] || 0) + 1;
      if (sample.length < 3) sample.push({ name: r.name, reason: r.reason });
    }
  }
  const car = byId.get(c.id) || {};
  const pool = {
    total: cands.length,
    textured: cands.filter((x) => (x.textures || 0) > 0).length,
    dated: cands.filter((x) => x.year).length,
    underCap: cands.filter((x) => (x.size || 0) > 0 && (x.size || 0) <= 60e6).length,
  };
  let reason;
  if (!cands.length) reason = 'no free, licence-passing, name-matching model on Sketchfab';
  else if (!pool.textured) reason = 'every candidate is geometry only (no textures)';
  else if (!pool.dated) reason = 'every candidate is undated, so its generation cannot be verified';
  else if (!examined)
    reason = `candidate filtered before any download (${pool.textured} textured, ${pool.dated} dated, ${pool.underCap} under the cap)`;
  else reason = 'every candidate failed the four rules';
  rows.push({
    car: c.car,
    id: c.id,
    tier: c.tier,
    rank: car.rank || null,
    egyptRank: car.egyptRank || null,
    status: 'not found',
    reason,
    pool,
    examined,
    breakdown,
    sample,
    search: searchUrl(c.car),
  });
}
rows.sort((a, b) => (a.rank || 9999) - (b.rank || 9999));
fs.writeFileSync(`${ROOT}/not-found.json`, JSON.stringify(rows, null, 1));

const acc = Object.values(s.models).filter((m) => m.status === 'accepted').length;
const carsAcc = new Set(
  Object.values(s.models)
    .filter((m) => m.status === 'accepted')
    .map((m) => m.carId),
).size;
const pendingSlots = Object.values(s.models).filter((m) => m.status === 'pending').length;
let md = `# 3D catalogue: not found\n\n`;
md += `${acc} models accepted across ${carsAcc} cars. ${rows.length} cars are closed with no accepted model (nothing left to try); ${pendingSlots} slots are still open on other cars.\n\n`;
md += `Free-pool ceiling measured over the whole list of ${Object.keys(s.cars).length} cars: `;
md += `${Object.values(s.cars).filter((c) => (c.candidates || []).some((x) => (x.textures || 0) > 0 && (x.size || 0) <= 60e6 && x.year)).length} cars have at least one usable free candidate `;
md += `(textured, under 60 MB, dated); ${Object.values(s.cars).filter((c) => (c.candidates || []).length && !(c.candidates || []).some((x) => (x.textures || 0) > 0 && (x.size || 0) <= 60e6 && x.year)).length} have candidates but none usable; `;
md += `${Object.values(s.cars).filter((c) => !(c.candidates || []).length).length} have none at all.\n\n`;
md += `| # | car | tier | candidates | examined | why |\n|---|---|---|---|---|---|\n`;
rows.forEach((r, i) => {
  md += `| ${i + 1} | ${r.car} | ${r.tier} | ${r.pool.total} (${r.pool.textured} textured, ${r.pool.dated} dated) | ${r.examined} | ${r.reason} |\n`;
});
md += `\nRejection detail per car is in not-found.json (breakdown by reason and the model names reviewed).\n`;
fs.writeFileSync(`${ROOT}/not-found.md`, md);
console.log(JSON.stringify({ rows: rows.length, accepted: acc, pendingSlots }));
