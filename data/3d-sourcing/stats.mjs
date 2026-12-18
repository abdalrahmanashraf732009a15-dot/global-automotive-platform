// Real numbers for the report: what was screened, what passed, and how long a model took.
import fs from 'node:fs';
const ROOT = '/home/sandbox/work/3d';
const s = JSON.parse(fs.readFileSync(`${ROOT}/state.json`, 'utf8'));
const cars = JSON.parse(fs.readFileSync(`${ROOT}/cars.json`, 'utf8'));
const models = Object.values(s.models);
const prefiltered = Object.values(s.cars).reduce(
  (a, c) => {
    const p = c.prefiltered || {};
    a.noTextures += p.noTextures || 0;
    a.overCap += p.overRawCap || 0;
    return a;
  },
  { noTextures: 0, overCap: 0 },
);

const accepted = models.filter((m) => m.status === 'accepted');
const rejected = models.filter((m) => m.status === 'rejected');
const pending = models.filter((m) => m.status === 'pending');
const candidatesQueued = models.reduce((a, m) => a + (m.candidates || []).length, 0);
const candidatesTried = models.reduce((a, m) => a + (m.tried || []).length, 0);
const decided = accepted.length + rejected.length;

// per-model wall time from the decision log (gaps over 10 minutes are idle, not work)
let times = [];
try {
  const log = fs
    .readFileSync(`${ROOT}/logs/cycle.log`, 'utf8')
    .split('\n')
    .filter(
      (l) => /^\d\d:\d\d:\d\d /.test(l) && /(ACCEPTED|reject|no compliant model|lods)/.test(l),
    );
  let prev = null;
  for (const l of log) {
    const t = l.slice(0, 8).split(':').map(Number);
    const sec = t[0] * 3600 + t[1] * 60 + t[2];
    if (prev !== null) {
      const d = sec - prev;
      if (d > 0 && d < 600) times.push(d);
    }
    prev = sec;
  }
} catch {
  /* no log yet */
}
const avg = times.length ? +(times.reduce((a, b) => a + b, 0) / times.length).toFixed(1) : null;

const out = {
  generated_at: new Date().toISOString(),
  cars: {
    total: cars.length,
    searched: Object.values(s.cars).length,
    with_slots: Object.values(s.cars).filter((c) => c.status === 'split').length,
    no_candidates: Object.values(s.cars).filter((c) => c.status === 'no_candidates').length,
  },
  slots: {
    total: models.length,
    accepted: accepted.length,
    rejected: rejected.length,
    pending: pending.length,
  },
  candidates: {
    queued: candidatesQueued,
    tried: candidatesTried,
    screened_out_before_download: prefiltered,
  },
  pass_rate: decided ? +(accepted.length / decided).toFixed(3) : null,
  seconds_per_model_avg: avg,
  samples: times.length,
  licences: accepted.reduce((a, m) => {
    const k = m.chosen.licenceType;
    a[k] = (a[k] || 0) + 1;
    return a;
  }, {}),
  bytes: {
    source_total_mb: +(accepted.reduce((a, m) => a + (m.chosen.sourceBytes || 0), 0) / 1e6).toFixed(
      1,
    ),
    lods_total_mb: +(
      accepted.reduce((a, m) => a + (m.lods || []).reduce((x, l) => x + l.bytes, 0), 0) / 1e6
    ).toFixed(1),
  },
};
fs.writeFileSync(`${ROOT}/stats.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out));
