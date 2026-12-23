#!/usr/bin/env node
/**
 * The catalogue source's generation field, checked before an import (META-007 F03).
 *
 * Reads the data file the importer reads and answers three questions without a
 * database and without writing anything:
 *
 *   1. Which rows name their generation, and does each one hold up — a real code, an
 *      end that agrees with "still in production", a year inside the generation's
 *      range, a facelift that is a boolean, a page and a day it was read from?
 *   2. Which rows still take the code this importer fabricates
 *      (`gen-<model>-<year|unknown>`), and how many distinct generations that makes.
 *      The plan in docs/data/generations-147-plan.md replaces those; this script is
 *      what counts them.
 *   3. Which rows state no model year at all. Those are not defects (0007 made the
 *      year nullable), but their generation range cannot be checked, and the report
 *      names every one of them instead of leaving them in a count.
 *
 * Usage: node scripts/dataset/validate-generations.mjs [file]
 * Exit: 0 when every generation present is valid, 1 when one is not.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { shortCode } from '../../packages/db/scripts/lib/engine-identity.mjs';
import { checkGeneration, generationFromRow } from '../../packages/db/scripts/lib/generation.mjs';

const FILE = process.argv[2] ?? 'apps/web/src/data/cars-pass.json';
const currentYear = new Date().getFullYear();

const data = JSON.parse(readFileSync(join(process.cwd(), FILE), 'utf8'));
const rows = Array.isArray(data.cars) ? data.cars : [];
const eligible = rows.filter((row) => row.catalogue_eligible !== false);

const fallbackCode = (row) => shortCode(`gen-${row.model}-${row.year ?? 'unknown'}`, 30);

const invalid = [];
const withGeneration = [];
const withoutYear = [];
const fabricatedCodes = new Set();

for (const row of rows) {
  const written = generationFromRow(row, { fallbackCode: fallbackCode(row) });
  if (typeof row.year !== 'number') withoutYear.push(row);
  if (!written.fromSource) {
    fabricatedCodes.add(written.code);
    continue;
  }
  const check = checkGeneration(row.generation, {
    year: typeof row.year === 'number' ? row.year : null,
    currentYear,
  });
  if (!check.ok) invalid.push({ id: row.id, problems: check.problems });
  withGeneration.push({
    id: row.id,
    code: written.code,
    year: typeof row.year === 'number' ? row.year : null,
    inProduction: written.inProduction,
    facelift: written.facelift,
    source: written.sourceUrl,
    notes: check.notes,
  });
}

const eligibleWithoutYear = eligible.filter((row) => typeof row.year !== 'number');

console.log(`file: ${FILE}`);
console.log(`rows: ${rows.length} (eligible ${eligible.length})`);
console.log(`with a source generation: ${withGeneration.length}`);
console.log(`  still in production: ${withGeneration.filter((row) => row.inProduction).length}`);
console.log(`  facelift: ${withGeneration.filter((row) => row.facelift).length}`);
console.log(
  `  no model year, so the range is not checkable: ${withGeneration.filter((row) => row.year === null).length}`,
);
console.log(
  `on the fabricated fallback: ${rows.length - withGeneration.length} rows, ${fabricatedCodes.size} distinct generation codes`,
);
console.log(
  `rows with no model year at all: ${withoutYear.length} (eligible ${eligibleWithoutYear.length})`,
);
for (const row of withoutYear) {
  console.log(`  - ${row.id} (${row.make} ${row.model}) -> ${fallbackCode(row)}`);
}

if (withGeneration.length > 0) {
  console.log('\nsource generations:');
  for (const row of withGeneration) {
    const flags = [row.inProduction ? 'in production' : 'ended', row.facelift ? 'facelift' : null]
      .filter(Boolean)
      .join(', ');
    console.log(`  ${row.id}: ${row.code} (${row.year ?? 'no year'}; ${flags}) <- ${row.source}`);
    for (const note of row.notes) console.log(`      note: ${note}`);
  }
}

if (invalid.length > 0) {
  console.error(`\ninvalid generations: ${invalid.length}`);
  for (const row of invalid) console.error(`- ${row.id}: ${row.problems.join('; ')}`);
  process.exit(1);
}
console.log('\ngenerations: every generation present is valid.');
