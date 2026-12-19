#!/usr/bin/env node
/**
 * Run one sourcing batch through the gate (order 056, WP46).
 *
 * This is the pipeline the order asks for, and it is deliberately small: search a
 * provider, refuse what the cheap rules refuse without spending a download, fetch the
 * files that survive, read each one, and let the gate decide. What comes out is a
 * catalogue of rows that carry their licence, their source and their score, plus a
 * rejection log that says why every other candidate is not in it.
 *
 * It never accepts a model it has not downloaded, and it never accepts one whose visual
 * review is missing. That is why the batch is small and why the report can say the
 * catalogue is clean rather than hoping it is.
 *
 * Usage:
 *   SKETCHFAB_TOKEN=… node scripts/models/run-batch.mjs --query car --pages 2 \
 *     --download-budget 8 --max-megabytes 120 --out data/models
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { SCORE_THRESHOLD, evaluate } from './gate.mjs';
import { bucketOf, toCatalogueRow } from './catalogue-row.mjs';
import { inspectGlb } from './glb.mjs';
import { licenceTypeAllowed, licenceVerdict } from './licence.mjs';
import { blockedBrand } from './brand.mjs';
import { downloadGlb, modelDetail, searchModels, toCandidate } from './providers/sketchfab.mjs';

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index > -1 ? process.argv[index + 1] : fallback;
}

const queries = arg('query', 'car')
  .split(',')
  .map((q) => q.trim())
  .filter(Boolean);
const licences = arg('licences', 'cc0,by')
  .split(',')
  .map((l) => l.trim())
  .filter(Boolean);
const pages = Number(arg('pages', '2'));
/* Models that already carry a review go to the front of the download queue: a re-run
   must not lose an accepted row just because the search order moved. */
const prioritise = arg('prioritise', '')
  .split(',')
  .map((u) => u.trim())
  .filter(Boolean);
const downloadBudget = Number(arg('download-budget', '8'));
const maxBytes = Number(arg('max-megabytes', '120')) * 1024 * 1024;
const outDir = arg('out', 'data/models');
const rawDir = arg('raw', '/tmp/models-raw');
const token = process.env.SKETCHFAB_TOKEN;

/** A row's own path to its file, as the committed gate will resolve it. */
function filePathOf(destination) {
  const rel = relative(outDir, destination);
  return rel.startsWith('..') ? destination : rel;
}

if (!token) {
  console.error('SKETCHFAB_TOKEN is not set');
  process.exit(2);
}

mkdirSync(outDir, { recursive: true });
mkdirSync(rawDir, { recursive: true });

const reviewsPath = join(outDir, 'reviews.json');
const reviews = existsSync(reviewsPath)
  ? (JSON.parse(readFileSync(reviewsPath, 'utf8')).reviews ?? {})
  : {};

/* ---------------------------------------------------------------- search */

const seen = new Map();
for (const query of queries) {
  for (const licence of licences) {
    let cursor = null;
    for (let page = 0; page < pages; page += 1) {
      const { results, next } = await searchModels({ token, query, count: 24, cursor, licence });
      for (const model of results) {
        if (!seen.has(model.uid)) seen.set(model.uid, model);
      }
      if (!next) break;
      cursor = next;
    }
  }
}

const candidates = [...seen.values()].map(toCandidate);
console.log(
  `search ${queries.map((q) => `"${q}"`).join(', ')} × ${licences.join('/')}: ${candidates.length} downloadable models`,
);

/* ------------------------------------------------- cheap refusals, no download */

const rows = [];
const rejected = [];
/* Rows the gate could not judge. They are neither accepted nor refused, so they are written
   down and kept out of the catalogue (order 19 Dec 2026, §5). */
const unmeasured = [];
const toFetch = [];
let plannedBytes = 0;

for (const candidate of candidates) {
  const licence = licenceVerdict(candidate.licence);
  const allowed = licenceTypeAllowed(candidate.licence);
  const brand = blockedBrand(candidate);

  if (!allowed || brand.blocked) {
    const verdict = evaluate({ metadata: candidate, licence: candidate.licence });
    rejected.push({
      uid: candidate.uid,
      title: candidate.title,
      source_url: candidate.sourceUrl,
      license_type: licence.licenseType,
      license_url: licence.licenseUrl,
      status: 'rejected',
      reasons: verdict.reasons,
      score: verdict.score,
    });
    continue;
  }
  toFetch.push(candidate);
}

/* Prefer the models whose listing already looks like a catalogue car: more faces than a
   block-out, an interior named in the tags, a stated year. The order of this queue is a
   budget decision, not a gate: everything fetched still goes through every check. */
toFetch.sort((a, b) => {
  const priority = prioritise.indexOf(b.uid) - prioritise.indexOf(a.uid);
  if (prioritise.includes(a.uid) !== prioritise.includes(b.uid)) {
    return prioritise.includes(a.uid) ? -1 : 1;
  }
  if (priority !== 0 && prioritise.includes(a.uid) && prioritise.includes(b.uid)) return priority;
  const rank = (c) => ((c.faceCount ?? 0) >= 20000 ? 2 : (c.faceCount ?? 0) >= 5000 ? 1 : 0);
  return rank(b) - rank(a) || (b.likeCount ?? 0) - (a.likeCount ?? 0);
});

/* ---------------------------------------------------------------- fetch + gate */

let fetched = 0;
for (const candidate of toFetch) {
  if (fetched >= downloadBudget || plannedBytes >= maxBytes) break;
  const detail = await modelDetail({ token, uid: candidate.uid });
  const enriched = {
    ...candidate,
    ...toCandidate(detail),
    faceCount: detail.faceCount ?? candidate.faceCount,
  };

  /* The listing's face count is the only size hint before the download. */
  const estimate = Math.max(1024 * 1024, (detail.faceCount ?? 200000) * 220);
  if (plannedBytes + estimate > maxBytes) continue;

  const destination = join(rawDir, `${candidate.uid}.glb`);
  let bytes = 0;
  try {
    /* A re-run reuses the file it already has: the gate must be re-runnable after a
       review is recorded without paying for the download twice. */
    if (existsSync(destination)) {
      bytes = statSync(destination).size;
    } else {
      bytes = await downloadGlb({ token, uid: candidate.uid, destination });
    }
  } catch (e) {
    rejected.push({
      uid: candidate.uid,
      title: candidate.title,
      source_url: candidate.sourceUrl,
      status: 'rejected',
      reasons: [{ code: 'download', detail: e.message }],
      score: null,
    });
    continue;
  }
  fetched += 1;
  plannedBytes += bytes;

  const inspection = inspectGlb(destination);
  const review = reviews[inspection.sha256] ?? null;
  const verdict = evaluate({
    metadata: enriched,
    licence: enriched.licence,
    inspection,
    review,
  });

  const row = toCatalogueRow({
    candidate: enriched,
    verdict,
    inspection,
    bytes,
    path: filePathOf(destination),
    reviewed: Boolean(review),
  });

  /* Where the row belongs is the gate's verdict, read through one function: an unjudged row
     cannot reach the catalogue by falling through an `if`. */
  const bucket = bucketOf(verdict.status);
  if (bucket === 'catalogue') rows.push(row);
  else if (bucket === 'unmeasured') unmeasured.push(row);
  else rejected.push(row);

  console.log(
    `${verdict.status.padEnd(14)} ${enriched.title.slice(0, 40).padEnd(40)} ratio ${String(
      verdict.ratio,
    ).padStart(
      3,
    )}% (${verdict.score}/${verdict.max}) ${(bytes / 1048576).toFixed(1)}MB ${verdict.reasons.map((r) => r.code).join(',')}`,
  );
}

/* ---------------------------------------------------------------- write it down */

const generatedAt = new Date().toISOString();
const catalogue = {
  note:
    'Rows produced by scripts/models/run-batch.mjs. Every row carries license_type and license_url. ' +
    'accepted means every check passed, including a visual review recorded against the file hash; ' +
    'pending-review means the automated checks passed and the eyes are still owed. `ratio` is the ' +
    'percentage of the measured weight that was earned and is the number the gate accepts on; ' +
    '`score` is the absolute sum, kept for the report. A row the gate could not judge is not here: ' +
    'it is in rejections.json under `unmeasured`. No row is attached to a vehicle_model yet: the ' +
    'generation window stays open until there is a catalogue row to match.',
  threshold: SCORE_THRESHOLD,
  generated_at: generatedAt,
  queries,
  licences,
  models: rows,
};

writeFileSync(join(outDir, 'catalogue.json'), `${JSON.stringify(catalogue, null, 2)}\n`);
writeFileSync(
  join(outDir, 'rejections.json'),
  `${JSON.stringify({ generated_at: generatedAt, queries, licences, rejected, unmeasured }, null, 2)}\n`,
);

const byReason = new Map();
for (const row of rejected) {
  for (const reason of row.reasons ?? [])
    byReason.set(reason.code, (byReason.get(reason.code) ?? 0) + 1);
}
const acceptedBytes = rows.reduce((sum, row) => sum + (row.file?.bytes ?? 0), 0);
const rejectedBytes = rejected.reduce((sum, row) => sum + (row.file?.bytes ?? 0), 0);

console.log('\n--- batch summary ---');
console.log(`candidates:        ${candidates.length}`);
console.log(`downloaded:        ${fetched} (${(plannedBytes / 1048576).toFixed(1)} MB)`);
console.log(`accepted:          ${rows.filter((r) => r.status === 'accepted').length}`);
console.log(`pending review:    ${rows.filter((r) => r.status === 'pending-review').length}`);
console.log(`unmeasured:        ${unmeasured.length} (in rejections.json, not in the catalogue)`);
console.log(`rejected:          ${rejected.length}`);
console.log(`accepted bytes:    ${(acceptedBytes / 1048576).toFixed(1)} MB`);
console.log(`rejected bytes:    ${(rejectedBytes / 1048576).toFixed(1)} MB`);
console.log(
  `rejection reasons: ${[...byReason.entries()].map(([k, v]) => `${k} ${v}`).join(', ')}`,
);
