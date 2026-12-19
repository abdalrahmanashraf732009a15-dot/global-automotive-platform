#!/usr/bin/env node
/**
 * Run one sourcing batch through the gate (order 056, WP46; phase 01).
 *
 * This is the pipeline the order asks for, and it is deliberately small: search a
 * provider, refuse what the cheap rules refuse without spending a download, fetch the
 * files that survive, read each one, and let the gate decide. What comes out is a
 * catalogue of rows that carry their licence, their source, their score and the file they
 * were judged from, plus a rejection log that says why every other candidate is not in it.
 *
 * It never accepts a model it has not downloaded, and it never accepts one whose visual
 * review is missing. That is why the batch is small and why the report can say the
 * catalogue is clean rather than hoping it is.
 *
 * Phase 01 adds two things the earlier pipeline lacked:
 *
 *   - a file that ships. A row used to name a hash and a path that lived in /tmp; the file
 *     was never in the repository, so the catalogue could not be displayed and the gate
 *     could not check it. Every row the gate keeps now has its GLB copied into
 *     apps/web/public/models/catalogue/ and records that path and URL.
 *   - `--required N`: the count the catalogue must reach, written into the file so the
 *     gate can refuse a catalogue that shrank.
 *
 * Providers:
 *   sketchfab  search + metadata are public; the download endpoint needs the owner's token.
 *   objaverse  the same CC-licensed Sketchfab objects, mirrored publicly by Allen AI, so
 *              the file can be fetched without the owner's credential.
 *
 * Usage:
 *   node scripts/models/run-batch.mjs --provider objaverse --category 'car_(automobile)' \
 *     --download-budget 8 --max-megabytes 120 --out data/models
 *   SKETCHFAB_TOKEN=… node scripts/models/run-batch.mjs --query car --pages 2 \
 *     --download-budget 8 --max-megabytes 120 --out data/models
 */
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  statSync,
  copyFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { evaluate } from './gate.mjs';
import { inspectGlb } from './glb.mjs';
import { licenceTypeAllowed, licenceVerdict } from './licence.mjs';
import { blockedBrand } from './brand.mjs';
import { downloadGlb, modelDetail, searchModels, toCandidate } from './providers/sketchfab.mjs';
import {
  categoryUids,
  downloadGlb as downloadObjaverseGlb,
  modelDetail as objaverseDetail,
  objectPaths,
  toCandidate as toObjaverseCandidate,
} from './providers/objaverse.mjs';

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index > -1 ? process.argv[index + 1] : fallback;
}

const provider = arg('provider', 'sketchfab');
const queries = arg('query', 'car')
  .split(',')
  .map((q) => q.trim())
  .filter(Boolean);
const category = arg('category', 'car_(automobile)');
const explicitUids = arg('uids', '')
  .split(',')
  .map((u) => u.trim())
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
const publicDir = arg('public-dir', 'apps/web/public/models/catalogue');
const required = Number(arg('required', '0'));
/* Which surface this batch is judged for. The studio needs a cabin; a catalogue row only
   records whether one exists (order 092, 18 Dec 2026). */
const grade = arg('grade', 'catalogue');
const token = process.env.SKETCHFAB_TOKEN;

if (provider === 'sketchfab' && !token) {
  console.error('SKETCHFAB_TOKEN is not set');
  process.exit(2);
}

mkdirSync(outDir, { recursive: true });
mkdirSync(rawDir, { recursive: true });
if (provider === 'objaverse') mkdirSync(publicDir, { recursive: true });

const reviewsPath = join(outDir, 'reviews.json');
const reviews = existsSync(reviewsPath)
  ? (JSON.parse(readFileSync(reviewsPath, 'utf8')).reviews ?? {})
  : {};

/* ---------------------------------------------------------------- search */

let candidates = [];
let objaversePaths = null;

if (provider === 'objaverse') {
  objaversePaths = await objectPaths();
  const uids = explicitUids.length ? explicitUids : await categoryUids(category);
  console.log(`objaverse ${category}: ${uids.length} annotated object(s)`);
  for (const uid of uids) {
    try {
      candidates.push(toObjaverseCandidate(await objaverseDetail({ uid })));
    } catch (e) {
      console.warn(`  ${uid}: metadata failed (${e.message})`);
    }
  }
} else if (explicitUids.length) {
  for (const uid of explicitUids) {
    try {
      candidates.push(toCandidate(await modelDetail({ token, uid })));
    } catch (e) {
      console.warn(`  ${uid}: metadata failed (${e.message})`);
    }
  }
} else {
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
  candidates = [...seen.values()].map(toCandidate);
}
console.log(
  `candidates: ${candidates.length} from ${provider}` +
    (provider === 'sketchfab'
      ? ` (${queries.map((q) => `"${q}"`).join(', ')} × ${licences.join('/')})`
      : ` (${category})`),
);

/* ------------------------------------------------- cheap refusals, no download */

const rows = [];
const rejected = [];
const toFetch = [];
let plannedBytes = 0;

for (const candidate of candidates) {
  const licence = licenceVerdict(candidate.licence);
  const allowed = licenceTypeAllowed(candidate.licence);
  const brand = blockedBrand(candidate);

  if (!allowed || brand.blocked) {
    const verdict = evaluate({ metadata: candidate, licence: candidate.licence });
    rejected.push({
      id: `${candidate.provider}:${candidate.uid}`,
      provider: candidate.provider,
      uid: candidate.uid,
      title: candidate.title,
      author: candidate.author,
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
  if (prioritise.includes(a.uid) !== prioritise.includes(b.uid)) {
    return prioritise.includes(a.uid) ? -1 : 1;
  }
  const rank = (c) => ((c.faceCount ?? 0) >= 20000 ? 2 : (c.faceCount ?? 0) >= 5000 ? 1 : 0);
  return rank(b) - rank(a) || (b.likeCount ?? 0) - (a.likeCount ?? 0);
});

/* ---------------------------------------------------------------- fetch + gate */

let fetched = 0;
for (const candidate of toFetch) {
  if (fetched >= downloadBudget || plannedBytes >= maxBytes) break;
  const detail =
    provider === 'objaverse'
      ? await objaverseDetail({ uid: candidate.uid })
      : await modelDetail({ token, uid: candidate.uid });
  const enriched =
    provider === 'objaverse'
      ? toObjaverseCandidate(detail)
      : {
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
    } else if (provider === 'objaverse') {
      bytes = await downloadObjaverseGlb({
        uid: candidate.uid,
        paths: objaversePaths,
        destination,
      });
    } else {
      bytes = await downloadGlb({ token, uid: candidate.uid, destination });
    }
  } catch (e) {
    rejected.push({
      id: `${candidate.provider}:${candidate.uid}`,
      provider: candidate.provider,
      uid: candidate.uid,
      title: candidate.title,
      author: candidate.author,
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
    grade,
  });

  const row = {
    id: `${enriched.provider}:${enriched.uid}`,
    provider: enriched.provider,
    uid: enriched.uid,
    title: enriched.title,
    author: enriched.author,
    author_url: enriched.authorUrl,
    source_url: enriched.sourceUrl,
    license_type: verdict.licence.licenseType,
    license_url: verdict.licence.licenseUrl,
    attribution: verdict.attribution,
    model_year: enriched.modelYear,
    body_style: arg('body-style', null),
    catalogue_vehicle: null,
    tags: enriched.tags.slice(0, 12),
    score: verdict.score,
    score_breakdown: verdict.breakdown,
    status: verdict.status,
    reasons: verdict.reasons,
    file: {
      path: null,
      url: null,
      bytes,
      sha256: inspection.sha256,
      triangles: inspection.triangles,
      meshes: inspection.meshCount,
      materials: inspection.materialCount,
      images: inspection.imageCount,
      has_interior: inspection.hasInterior,
      interior_nodes: inspection.interiorNodes.slice(0, 8),
      watermark_hints: inspection.watermarkHints,
    },
    generation: verdict.generation,
    grade: verdict.grade,
    interior: verdict.interior,
    reviewed: Boolean(review),
    inspected_at: new Date().toISOString(),
  };

  /* A row the gate keeps must ship the file it was judged from, or the catalogue cannot
     show it and the gate cannot check it. Rejected rows keep their facts and no copy. */
  if (verdict.status !== 'rejected') {
    const publicPath = join(publicDir, `${enriched.uid}.glb`);
    copyFileSync(destination, publicPath);
    row.file.path = publicPath;
    row.file.url = `/models/catalogue/${enriched.uid}.glb`;
    rows.push(row);
  } else {
    rejected.push(row);
  }

  console.log(
    `${verdict.status.padEnd(14)} ${String(enriched.title).slice(0, 40).padEnd(40)} score ${String(
      verdict.score,
    ).padStart(
      3,
    )} ${(bytes / 1048576).toFixed(1)}MB ${verdict.reasons.map((r) => r.code).join(',')}`,
  );
}

/* ---------------------------------------------------------------- write it down */

const generatedAt = new Date().toISOString();
const catalogue = {
  note:
    'Rows produced by scripts/models/run-batch.mjs. Every row carries license_type and license_url. ' +
    'accepted means every check passed, including a visual review recorded against the file hash; ' +
    'pending-review means the automated checks passed and the eyes are still owed. A row is linked to a ' +
    'catalogue vehicle only when a model of that car exists; until then catalogue_vehicle stays null and ' +
    'the generation window stays open.',
  threshold: 70,
  grade,
  required_models: required > 0 ? required : undefined,
  generated_at: generatedAt,
  provider,
  ...(provider === 'objaverse' ? { category } : { queries, licences }),
  models: rows,
};
if (catalogue.required_models === undefined) delete catalogue.required_models;

writeFileSync(join(outDir, 'catalogue.json'), `${JSON.stringify(catalogue, null, 2)}\n`);
writeFileSync(
  join(outDir, 'rejections.json'),
  `${JSON.stringify(
    {
      generated_at: generatedAt,
      provider,
      ...(provider === 'objaverse' ? { category } : { queries, licences }),
      rejected,
    },
    null,
    2,
  )}\n`,
);

const byReason = new Map();
for (const row of rejected) {
  for (const reason of row.reasons ?? [])
    byReason.set(reason.code, (byReason.get(reason.code) ?? 0) + 1);
}
const acceptedBytes = rows.reduce((sum, row) => sum + (row.file?.bytes ?? 0), 0);
const rejectedBytes = rejected.reduce((sum, row) => sum + (row.file?.bytes ?? 0), 0);

console.log('\n--- batch summary ---');
console.log(`provider:          ${provider}`);
console.log(`candidates:        ${candidates.length}`);
console.log(`downloaded:        ${fetched} (${(plannedBytes / 1048576).toFixed(1)} MB)`);
console.log(`accepted:          ${rows.filter((r) => r.status === 'accepted').length}`);
console.log(`pending review:    ${rows.filter((r) => r.status === 'pending-review').length}`);
console.log(`rejected:          ${rejected.length}`);
console.log(`accepted bytes:    ${(acceptedBytes / 1048576).toFixed(1)} MB`);
console.log(`rejected bytes:    ${(rejectedBytes / 1048576).toFixed(1)} MB`);
console.log(
  `rejection reasons: ${[...byReason.entries()].map(([k, v]) => `${k} ${v}`).join(', ')}`,
);
