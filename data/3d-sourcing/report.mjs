// Order 064 report: accepted and rejected counts per marque, rejection reasons, licence table.
import fs from 'node:fs';
const s = JSON.parse(fs.readFileSync('/home/sandbox/work/3d/state.json', 'utf8'));
const models = Object.values(s.models);
const byMarque = {};
for (const m of models) {
  const k = (m.make || 'unknown').toLowerCase();
  byMarque[k] = byMarque[k] || { accepted: 0, rejected: 0, pending: 0 };
  byMarque[k][m.status] = (byMarque[k][m.status] || 0) + 1;
}
const reasons = {};
for (const m of models)
  for (const r of m.rejected || []) {
    const key = /geometry only/.test(r.reason)
      ? 'geometry only, no textures'
      : /over the 60 MB/.test(r.reason)
        ? 'over the 60 MB raw cap'
        : /over the 8 MB/.test(r.reason)
          ? 'over the 8 MB compressed cap'
          : /no interior/.test(r.reason)
            ? 'no interior visible'
            : /flat white shell|greyscale/.test(r.reason)
              ? 'renders flat / untextured look'
              : /variant/.test(r.reason)
                ? 'performance or modified variant'
                : /scan|rusty/.test(r.reason)
                  ? 'photogrammetry scan or rusty subject'
                  : /download failed|40[13]/.test(r.reason)
                    ? 'download failed'
                    : /bad glb/.test(r.reason)
                      ? 'corrupt file'
                      : 'other';
    reasons[key] = (reasons[key] || 0) + 1;
  }
const licences = {};
for (const m of models)
  if (m.status === 'accepted' && m.chosen)
    licences[m.chosen.licence] = (licences[m.chosen.licence] || 0) + 1;
const cars = Object.values(s.cars);
const out = {
  generated_at: new Date().toISOString(),
  cars: {
    total: cars.length,
    searched: cars.filter((c) => c.status !== 'pending').length,
    no_candidates: cars.filter((c) => c.status === 'no_candidates').length,
  },
  models: {
    total: models.length,
    accepted: models.filter((m) => m.status === 'accepted').length,
    rejected: models.filter((m) => m.status === 'rejected').length,
    pending: models.filter((m) => m.status === 'pending').length,
  },
  by_marque: Object.fromEntries(Object.entries(byMarque).sort()),
  rejection_reasons: Object.fromEntries(Object.entries(reasons).sort((a, b) => b[1] - a[1])),
  licence_table: licences,
  share_alike_accepted: models
    .filter((m) => m.status === 'accepted' && m.chosen && m.chosen.shareAlike)
    .map((m) => m.id),
};
fs.writeFileSync('/home/sandbox/work/3d/report.json', JSON.stringify(out, null, 1));
console.log(
  JSON.stringify(out.models),
  JSON.stringify(out.rejection_reasons),
  JSON.stringify(out.licence_table),
);
