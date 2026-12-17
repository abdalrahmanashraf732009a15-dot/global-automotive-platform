// The "not found" list: every car or generation that produced no compliant model, with the reason
// and the model pages that were reviewed. Written as JSON and as a readable markdown list.
import fs from 'node:fs';
const ROOT = '/home/sandbox/work/3d';
const s = JSON.parse(fs.readFileSync(`${ROOT}/state.json`, 'utf8'));
const cars = JSON.parse(fs.readFileSync(`${ROOT}/cars.json`, 'utf8'));
const byId = new Map(cars.map((c) => [c.id, c]));

const rows = [];
const searchUrl = (car) => `https://sketchfab.com/search?type=models&q=${encodeURIComponent(car)}&downloadable=true&sort_by=-likeCount`;

for (const c of Object.values(s.cars)) {
  const models = Object.values(s.models).filter((m) => m.carId === c.id);
  const accepted = models.filter((m) => m.status === 'accepted');
  const pending = models.filter((m) => m.status === 'pending');
  if (pending.length) continue;
  if (accepted.length && models.length && accepted.length === models.length) continue;
  if (c.status === 'no_candidates') {
    rows.push({
      car: c.car, generation: '-', years: '-', status: 'not found',
      reason: c.reason || 'no free, licence-passing, name-matching model on Sketchfab',
      detail: c.prefiltered || null, reviewed: [searchUrl(c.car)], models: [],
    });
    continue;
  }
  for (const m of models) {
    if (m.status !== 'rejected') continue;
    rows.push({
      car: m.car, generation: m.generation, years: m.years, status: 'rejected',
      reason: m.reason || 'no compliant model',
      detail: null,
      reviewed: (m.candidates || []).map((x) => x.url).slice(0, 8),
      models: (m.rejected || []).map((r) => ({ name: r.name, reason: r.reason, weight: !!r.weight })),
    });
  }
}

const out = { generated_at: new Date().toISOString(), count: rows.length, rows };
fs.writeFileSync(`${ROOT}/not-found.json`, JSON.stringify(out, null, 1));

const lines = ['# Not found / rejected', '', `Generated ${out.generated_at}`, '', `${rows.length} rows`, ''];
for (const r of rows.sort((a, b) => a.car.localeCompare(b.car))) {
  lines.push(`## ${r.car} — ${r.generation} ${r.years !== '-' ? `(${r.years})` : ''}`);
  lines.push(`- reason: ${r.reason}`);
  if (r.detail) lines.push(`- screened out before download: ${r.detail.noTextures} geometry-only, ${r.detail.overRawCap} over the 60 MB cap`);
  if (r.models.length) {
    lines.push('- candidates tried:');
    for (const m of r.models.slice(0, 6)) lines.push(`  - ${m.name}: ${m.reason}`);
  }
  if (r.reviewed.length) lines.push(`- pages reviewed: ${r.reviewed.join(' , ')}`);
  lines.push('');
}
fs.writeFileSync(`${ROOT}/not-found.md`, lines.join('\n'));
console.log(JSON.stringify({ rows: rows.length, rejected: rows.filter((r) => r.status === 'rejected').length, not_found: rows.filter((r) => r.status === 'not found').length }));
