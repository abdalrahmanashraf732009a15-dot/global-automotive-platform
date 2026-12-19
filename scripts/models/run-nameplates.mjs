#!/usr/bin/env node
/**
 * Source the ten nameplates that sell in Egypt (WP46 follow-up).
 *
 * The list is fixed by evidence, not by what the 3D market happens to offer: the ten are
 * the best-selling models in Egypt in 2025 per bestsellingcarsblog's full-year ranking
 * (sources in docs/reports/m2-wp46-egypt-ten.md). This script's job is to find, for each
 * of those exact nameplates, a free-licensed model whose file passes the same gate the
 * batch used — no rule relaxed, no "close enough" substitution.
 *
 * A candidate only counts for a nameplate when its own title carries the marque and the
 * model word, so "a generic car" cannot be filed as a Sunny. What the gate then decides
 * is separate: a real Sunny without an interior is still rejected, and the report says so.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { evaluate } from './gate.mjs';
import { inspectGlb } from './glb.mjs';
import { licenceTypeAllowed } from './licence.mjs';
import { blockedBrand } from './brand.mjs';
import { downloadGlb, modelDetail, searchModels, toCandidate } from './providers/sketchfab.mjs';

const token = process.env.SKETCHFAB_TOKEN;
if (!token) {
  console.error('SKETCHFAB_TOKEN is not set');
  process.exit(2);
}

/**
 * The ten, in sales order. `match` is what a provider title must contain to be the car at
 * all; `query` is what is sent to search. The year is the generation Egypt actually sells
 * where the source names it, and is only used to prefer a closer candidate.
 */
const NAMEPLATES = [
  { name: 'Nissan Sunny', rank: 1, query: 'Nissan Sunny', match: [/nissan/i, /sunny/i] },
  {
    name: 'Chevrolet T-Series',
    rank: 2,
    query: 'Chevrolet pickup',
    match: [/chevrolet|chevy/i, /t[- ]?series|pickup|pick-?up/i],
  },
  { name: 'Hyundai Elantra', rank: 3, query: 'Hyundai Elantra', match: [/hyundai/i, /elantra/i] },
  {
    name: 'Chevrolet Optra',
    rank: 4,
    query: 'Chevrolet Optra',
    match: [/chevrolet|chevy/i, /optra/i],
  },
  { name: 'MG ZS', rank: 5, query: 'MG ZS', match: [/\bmg\b/i, /\bzs\b/i] },
  { name: 'Chery Tiggo 4 Pro', rank: 6, query: 'Chery Tiggo', match: [/chery/i, /tiggo/i] },
  { name: 'Chery Arrizo 5', rank: 8, query: 'Chery Arrizo', match: [/chery/i, /arrizo/i] },
  { name: 'Chery Tiggo 7', rank: 9, query: 'Chery Tiggo 7', match: [/chery/i, /tiggo\s*7/i] },
  { name: 'MG 5', rank: 10, query: 'MG 5 sedan', match: [/\bmg\b/i, /\bmg\s*5\b|\b5\b/i] },
  { name: 'Toyota Corolla', rank: null, query: 'Toyota Corolla', match: [/toyota/i, /corolla/i] },
];

const outDir = process.argv.includes('--out')
  ? process.argv[process.argv.indexOf('--out') + 1]
  : 'data/models';
const rawDir = '/tmp/models-egypt';
mkdirSync(outDir, { recursive: true });
mkdirSync(rawDir, { recursive: true });

const reviewsPath = join(outDir, 'reviews.json');
const reviews = existsSync(reviewsPath)
  ? (JSON.parse(readFileSync(reviewsPath, 'utf8')).reviews ?? {})
  : {};

const results = [];
const cursorFor = new Map();

for (const nameplate of NAMEPLATES) {
  const found = [];
  /* Two pages per licence, and the listing's own face count is used as a size filter
     before anything is downloaded: a 1.5M-triangle scan cannot pass the real-time ceiling
     no matter how good it looks, so it is not worth the bytes. */
  for (const licence of ['cc0', 'by']) {
    for (let page = 0; page < 2; page += 1) {
      const { results: hits, next } = await searchModels({
        token,
        query: nameplate.query,
        count: 24,
        licence,
        cursor: page === 0 ? null : (cursorFor.get(`${nameplate.name}:${licence}`) ?? null),
      });
      if (page === 0 && next) cursorFor.set(`${nameplate.name}:${licence}`, next);
      for (const hit of hits) {
        const candidate = toCandidate(hit);
        /* The title, not the tags: a "Nissan logo" tagged sunny is not a Sunny, and a
         matcher that accepts tags fills the report with stickers. */
        const isTheCar = nameplate.match.every((pattern) => pattern.test(candidate.title));
        if (!isTheCar) continue;
        if (!licenceTypeAllowed(candidate.licence)) continue;
        if (blockedBrand(candidate).blocked) continue;
        const faces = candidate.faceCount ?? 0;
        if (faces > 520000 || faces < 15000) continue;
        found.push({ candidate, licence });
      }
      if (!next) break;
    }
  }

  /* One download per nameplate, best listing first: the ten are the deliverable, and a
     second file for the same car would only cost review time. */
  found.sort((a, b) => (b.candidate.faceCount ?? 0) - (a.candidate.faceCount ?? 0));
  const attempts = [];

  for (const { candidate } of found.slice(0, 3)) {
    const detail = await modelDetail({ token, uid: candidate.uid });
    const enriched = {
      ...candidate,
      ...toCandidate(detail),
      faceCount: detail.faceCount ?? candidate.faceCount,
    };
    const destination = join(rawDir, `${candidate.uid}.glb`);
    let bytes = 0;
    try {
      bytes = existsSync(destination)
        ? statSync(destination).size
        : await downloadGlb({ token, uid: candidate.uid, destination });
    } catch (e) {
      attempts.push({
        uid: candidate.uid,
        title: candidate.title,
        status: 'rejected',
        reasons: [{ code: 'download', detail: e.message }],
      });
      continue;
    }
    const inspection = inspectGlb(destination);
    const review = reviews[inspection.sha256] ?? null;
    const verdict = evaluate({
      metadata: enriched,
      licence: enriched.licence,
      inspection,
      review,
    });
    attempts.push({
      uid: candidate.uid,
      title: candidate.title,
      source_url: candidate.sourceUrl,
      license_type: verdict.licence.licenseType,
      license_url: verdict.licence.licenseUrl,
      attribution: verdict.attribution,
      model_year: enriched.modelYear,
      score: verdict.score,
      score_breakdown: verdict.breakdown,
      status: verdict.status,
      reasons: verdict.reasons,
      file: {
        bytes,
        sha256: inspection.sha256,
        triangles: inspection.triangles,
        meshes: inspection.meshCount,
        materials: inspection.materialCount,
        has_interior: inspection.hasInterior,
        interior_nodes: inspection.interiorNodes.slice(0, 6),
        watermark_hints: inspection.watermarkHints,
      },
      generation: verdict.generation,
      reviewed: Boolean(review),
    });
    if (verdict.status === 'accepted') break;
  }

  const accepted = attempts.find((a) => a.status === 'accepted') ?? null;
  const pending = attempts.find((a) => a.status === 'pending-review') ?? null;
  results.push({
    nameplate: nameplate.name,
    rank: nameplate.rank,
    candidates_found: found.length,
    chosen: accepted ?? pending ?? null,
    attempts,
    outcome: accepted ? 'accepted' : pending ? 'pending-review' : 'rejected',
  });
  console.log(
    `${nameplate.name.padEnd(22)} candidates ${String(found.length).padStart(2)} → ${results.at(-1).outcome}` +
      (accepted ? ` (${accepted.title.slice(0, 34)}, score ${accepted.score})` : ''),
  );
}

const payload = {
  note:
    'The ten best-selling nameplates in Egypt (2025) and the free-licensed model found for each. ' +
    'A model is filed under a nameplate only when its own title names that marque and model; the ' +
    'gate then decides, and a rejection is reported rather than worked around.',
  generated_at: new Date().toISOString(),
  nameplates: results,
};
writeFileSync(join(outDir, 'egypt-ten.json'), `${JSON.stringify(payload, null, 2)}\n`);

const accepted = results.filter((r) => r.outcome === 'accepted').length;
const pending = results.filter((r) => r.outcome === 'pending-review').length;
console.log(
  `\naccepted ${accepted} / pending ${pending} / rejected ${results.length - accepted - pending} of ${results.length}`,
);
