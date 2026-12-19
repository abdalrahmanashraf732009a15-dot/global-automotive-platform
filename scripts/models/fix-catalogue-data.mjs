#!/usr/bin/env node
/**
 * Correct the catalogue's vehicle facts against a named source (order 097, section 9).
 *
 *   node scripts/models/fix-catalogue-data.mjs [--write]
 *
 * Two kinds of defect are fixed here, and nothing else:
 *
 *   1. A row that carries a rank where a generation belongs. The id suffix (`--new`,
 *      `--old`, `--single`, `--iconic`, `--gen3`) records which generation of a model this
 *      is, not what the generation is called. `scripts/3d/manifest.mjs` wrote
 *      `gen.code || generation`, so every model whose source page did not name a code
 *      shipped the rank as its generation — "new", "old", "single" — and a handful of rows
 *      shipped something worse: an engine code (EA211, V12), a trim (GT4), a platform from
 *      another marque (PO536 on a Cayenne), or the previous model's code (F430 on a 458).
 *
 *      A rank is not a generation and a wrong code is worse than none, so those rows are
 *      set to `generation: null` with `generationStatus: "unknown"`. Nothing is invented:
 *      the row says it does not know.
 *
 *   2. The six rows the review named. Their name, generation, production years and class
 *      are replaced with values read from the source quoted in SOURCES, and every one of
 *      them keeps the quote it came from. One independent source is `single_source` under
 *      the project's verification model — not `verified`, which needs two.
 *
 * Without --write it prints the plan and changes nothing.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const write = args.includes('--write');
const ROOT = new URL('../../', import.meta.url).pathname;
const MANIFEST = `${ROOT}data/3d-sourcing/catalogue-manifest.json`;

const FETCHED_AT = '2026-12-19';

/** The sources. Every quote below is copied from the page as fetched on FETCHED_AT. */
const SOURCES = {
  cayenne: {
    provider: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Porsche_Cayenne',
    quotes: [
      'The first generation was known within Porsche as the Type 9PA (955/957) or E1.',
      'Facelifted 957 Cayenne Turbo',
      'Cayenne | 2007–2010 | 3,598 cc (3.6 L; 219.6 cu in) VR6',
      'Class | E-segment SUV',
    ],
  },
  saga: {
    provider: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Proton_Saga',
    quotes: [
      'Proton Saga Iswara (1992–2003)',
      'Proton Saga Iswara (C20, Mk2)',
      'Class | B-segment',
      'Body style | 4-door saloon 5-door hatchback',
    ],
  },
  alto: {
    provider: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Maruti_Suzuki_Alto',
    quotes: [
      'Production | 2012–2021 (Alto 800) 2014–2022 (Alto K10)',
      'Maruti Suzuki then launched a K10-powered version of the second generation Alto (AOD310) on 3 November 2014.',
      'Class | City car (A)',
      'Body style | 5-door hatchback',
    ],
  },
  byd: {
    provider: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/BYD_Seal_06_DM-i',
    quotes: [
      'The BYD Seal 06 DM-i … is a plug-in hybrid mid-size car manufactured by BYD Auto since 2024.',
      'Class | Mid-size car (D-segment)',
      'Body style | 4-door sedan',
    ],
  },
  corolla: {
    provider: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Toyota_Corolla_(E90)',
    quotes: [
      'Model code | E90',
      'Production | 1987–1992',
      '1.5 litre 5A - AE92 — 2 door coupé (Levin, Trueno), Sedan 4-door',
      'the last generation of Corolla to be classified as a subcompact car',
    ],
  },
};

/** The six rows the review named, each with the values its source supports. */
const FIXES = [
  {
    id: 'porsche-cayenne--new-a',
    source: 'cayenne',
    car: 'Porsche Cayenne',
    make: 'porsche',
    model: 'Cayenne',
    generation: '957 (9PA facelift)',
    years: '2007-2010',
    bodyType: 'SUV',
    class: 'E-segment SUV',
    reason:
      'generation was the rank "new" and the years were the single model year 2009; the ' +
      'source model is a 2009 Cayenne Turbo S, which is the 957 facelift of the 9PA generation',
  },
  {
    id: 'proton-saga--new',
    source: 'saga',
    car: 'Proton Saga Iswara',
    make: 'proton',
    model: 'Saga Iswara',
    generation: 'Iswara (C20, Mk2)',
    years: '1992-2003',
    bodyType: '4-door saloon',
    class: 'B-segment',
    reason:
      'generation was the rank "new" and the years were the single model year 1992; the ' +
      'source model is a 1992 Saga Iswara, whose generation ran 1992–2003',
  },
  {
    id: 'suzuki-alto--new',
    source: 'alto',
    car: 'Maruti Suzuki Alto K10',
    make: 'maruti-suzuki',
    model: 'Alto K10',
    generation: 'Alto K10 (AOD310)',
    years: '2014-2022',
    bodyType: '5-door hatchback',
    class: 'City car (A)',
    reason:
      'the card named a Suzuki Alto while the source model is a Maruti Suzuki Alto K10, ' +
      'and the generation span was recorded as 2014–2019; the second-generation K10 ran 2014–2022',
  },
  {
    id: 'suzuki-alto--single',
    source: 'alto',
    car: 'Maruti Suzuki Alto 800',
    make: 'maruti-suzuki',
    model: 'Alto 800',
    generation: 'Alto 800 (AOD308)',
    years: '2012-2021',
    bodyType: '5-door hatchback',
    class: 'City car (A)',
    reason:
      'generation was the rank "single" and the years (2000–2020) belonged to the Alto family, ' +
      'not to this body; the source model is a 2020 Alto 800, built 2012–2021',
  },
  {
    id: 'byd-seal--single',
    source: 'byd',
    car: 'BYD Seal 06 DM-i',
    make: 'byd',
    model: 'Seal 06 DM-i',
    generation: 'Seal 06 DM-i (first generation)',
    years: '2024-2026',
    yearsOpenEnded: true,
    bodyType: '4-door sedan',
    class: 'Mid-size car (D-segment)',
    reason:
      'the card named a BYD Seal, an unrelated electric model; the source model is a Seal 06 ' +
      'DM-i plug-in hybrid saloon, in production since 2024, and the generation was the rank "single"',
  },
  {
    id: 'toyota-corolla-ae92--iconic',
    source: 'corolla',
    car: 'Toyota Corolla Levin AE92',
    make: 'toyota',
    model: 'Corolla Levin',
    generation: 'E90 / AE92',
    years: '1987-1992',
    bodyType: '2-door coupé',
    class: 'subcompact',
    reason:
      'the card named the sedan line while the source model is the AE92 Levin coupé, the ' +
      'generation was the rank "iconic", and the years stopped at 1991 for a generation built to 1992',
  },
];

/** Values that are a rank, an engine, a trim or another marque's code: not a generation. */
const NOT_A_GENERATION = new Set([
  'new',
  'old',
  'single',
  'new-a',
  'iconic',
  'gen3',
  'verified-2019',
  'verified-2025',
  'EA211',
  'V12',
  'GT4',
  'PO536 facelift',
  'F430',
  'PL45',
  'Model 3 (جيل واحد)',
]);

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const byId = new Map(manifest.assets.map((a) => [a.id, a]));
const fixes = [];
const unknown = [];

for (const fix of FIXES) {
  const asset = byId.get(fix.id);
  if (!asset) throw new Error(`${fix.id}: not in the manifest`);
  const source = SOURCES[fix.source];
  const fields = ['car', 'make', 'model', 'generation', 'years', 'bodyType', 'class'];
  for (const field of fields) {
    const to = fix[field];
    if (to === undefined) continue;
    const from = asset[field] ?? null;
    if (from === to) continue;
    fixes.push({ id: fix.id, field, from, to, reason: fix.reason, source: source.url });
    asset[field] = to;
  }
  if (fix.yearsOpenEnded) asset.yearsOpenEnded = true;
  asset.generationStatus = 'single_source';
  asset.generationSource = source.url;
  asset.generationEvidence = {
    provider: source.provider,
    url: source.url,
    quotes: source.quotes,
    fetchedAt: FETCHED_AT,
  };
}

for (const asset of manifest.assets) {
  if (FIXES.some((f) => f.id === asset.id)) continue;
  const generation = asset.generation ?? null;
  if (generation === null || NOT_A_GENERATION.has(generation)) {
    if (generation !== null) {
      fixes.push({
        id: asset.id,
        field: 'generation',
        from: generation,
        to: null,
        reason:
          'a rank, an engine code or another model\u2019s code is not a generation, and the ' +
          'source page names none; recorded as unknown rather than guessed',
        source: null,
      });
    }
    asset.generation = null;
    asset.generationStatus = 'unknown';
    asset.generationSource = null;
    delete asset.generationEvidence;
    unknown.push(asset.id);
  } else {
    /* The generation survives; what it was read from is the source model's own name, and
       the old field carried scraped page text around it. */
    const from = asset.source?.name ?? null;
    if (asset.generationSource !== from) {
      fixes.push({
        id: asset.id,
        field: 'generationSource',
        from: asset.generationSource ?? null,
        to: from,
        reason:
          'the code is read off the source model\u2019s title; the old value carried scraped page text',
        source: asset.source?.url ?? null,
      });
      asset.generationSource = from;
    }
    asset.generationStatus = 'sourced';
    delete asset.generationEvidence;
  }
}

manifest.generationStatusNote =
  'sourced = one source names it (single_source under the verification model, not verified); ' +
  'unknown = no source names a generation for this row, so the field is null and no value is invented.';
manifest.dataFixes = fixes;

const summary = {
  wrote: write,
  fixes: fixes.length,
  rowsFixed: new Set(fixes.map((f) => f.id)).size,
  namedRows: FIXES.length,
  generationUnknown: unknown.length,
};
if (!write) {
  console.log(JSON.stringify({ ...summary, plan: fixes }, null, 2));
  process.exit(0);
}
writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify(summary, null, 2));
