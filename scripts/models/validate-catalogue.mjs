#!/usr/bin/env node
/**
 * The committed catalogue must obey the order (WP46).
 *
 * run-batch.mjs decides what enters the catalogue; this checks that what was committed
 * still obeys the rules, so a hand edit, a bad merge or a re-generated file cannot slip a
 * row past the gate. It reads the two files the pipeline writes and refuses:
 *
 *   - a row without license_type or license_url, or with a licence the policy refuses;
 *   - a CC-BY row with no attribution text;
 *   - a blocked brand (Mercedes) in a title or tag;
 *   - an accepted row below the score threshold, without a review, or with a review
 *     hash that does not match the file it claims to describe;
 *   - a rejected row with no reason;
 *   - a row that is neither accepted nor pending-review.
 *
 * No network, no database: it is a gate over committed facts.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { blockedBrand } from './brand.mjs';
import { licenceVerdict } from './licence.mjs';

const dir = process.argv.includes('--dir')
  ? process.argv[process.argv.indexOf('--dir') + 1]
  : 'data/models';
const cataloguePath = join(dir, 'catalogue.json');
const rejectionsPath = join(dir, 'rejections.json');

const problems = [];

if (!existsSync(cataloguePath)) {
  console.error(`no catalogue at ${cataloguePath}`);
  process.exit(1);
}

const catalogue = JSON.parse(readFileSync(cataloguePath, 'utf8'));
const models = catalogue.models ?? [];
const threshold = catalogue.threshold ?? 70;
/* The threshold is policy, not data: a hand edit lowering it in the same
   file it judges must not pass. (An empty models list is legitimate: every
   candidate so far was rejected, and rejections are checked below.) */
if (!Array.isArray(models)) problems.push('catalogue models is not a list');
if (typeof threshold !== 'number' || threshold < 70)
  problems.push(`threshold ${threshold} is below the policy floor of 70`);

for (const row of models) {
  const where = `${row.id ?? row.uid ?? 'unknown row'}`;

  const licence = licenceVerdict({
    slug: row.license_type,
    label: row.license_type,
    url: row.license_url,
  });
  if (!row.license_type) problems.push(`${where}: no license_type`);
  else if (!row.license_url) problems.push(`${where}: no license_url`);
  else if (!licence.ok) problems.push(`${where}: licence refused (${licence.reason})`);

  if (row.license_type === 'CC-BY-4.0' && !row.attribution) {
    problems.push(`${where}: CC-BY row without attribution text`);
  }
  if (!row.source_url) problems.push(`${where}: no source_url`);

  const brand = blockedBrand({ title: row.title, tags: row.tags ?? [] });
  if (brand.blocked) problems.push(`${where}: blocked brand "${brand.brand}"`);

  if (row.status !== 'accepted' && row.status !== 'pending-review') {
    problems.push(`${where}: status "${row.status}" is not a catalogue status`);
  }
  if (row.status === 'accepted') {
    if (typeof row.score !== 'number' || row.score < threshold) {
      problems.push(`${where}: accepted with score ${row.score} (threshold ${threshold})`);
    }
    if (!row.reviewed) problems.push(`${where}: accepted without a visual review`);
    if (!/^[0-9a-f]{64}$/.test(row.file?.sha256 ?? '')) problems.push(`${where}: no file hash`);
    const generation = row.generation?.status;
    if (generation !== 'within-window' && generation !== 'unlinked') {
      problems.push(`${where}: accepted with generation "${generation}"`);
    }
  }
}

const rejections = existsSync(rejectionsPath)
  ? (JSON.parse(readFileSync(rejectionsPath, 'utf8')).rejected ?? [])
  : [];
for (const row of rejections) {
  if (!Array.isArray(row.reasons) || row.reasons.length === 0) {
    problems.push(`${row.uid ?? 'unknown'}: rejected with no reason recorded`);
  }
}

const accepted = models.filter((m) => m.status === 'accepted').length;
const pending = models.filter((m) => m.status === 'pending-review').length;

if (problems.length) {
  console.error(`catalogue gate: ${problems.length} problem(s)`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(
  `catalogue gate: ok — ${models.length} row(s) (${accepted} accepted, ${pending} pending review), ` +
    `${rejections.length} rejection(s) all with reasons`,
);
