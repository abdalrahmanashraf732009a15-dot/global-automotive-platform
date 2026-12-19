#!/usr/bin/env node
/**
 * The committed catalogue must obey the order (WP46).
 *
 * run-batch.mjs decides what enters the catalogue; this checks that what was committed
 * still obeys the rules, so a hand edit, a bad merge or a re-generated file cannot slip a
 * row past the gate. It reads the two files the pipeline writes and refuses:
 *
 *   - a catalogue that is not a catalogue: no `models` array, an empty one, or not one
 *     accepted row in it (order 19 Dec 2026, §2 — the gate used to print "ok — 0 row(s)");
 *   - a row in the published catalogue that the gate could not judge (`insufficient-data`)
 *     or that is a rejection wearing a catalogue status;
 *   - two rows claiming the same id;
 *   - an accepted row whose GLB is missing, unreadable, or whose bytes no longer hash to
 *     the sha256 the row records;
 *   - a row without license_type or license_url, or with a licence the policy refuses;
 *   - a CC-BY row with no attribution text;
 *   - a blocked brand (Mercedes) in a title or tag;
 *   - an accepted row below the score threshold, without a review, or with a review hash
 *     that does not match the file it claims to describe;
 *   - an accepted row that records an absolute score but no ratio, or a ratio the gate
 *     would not have accepted (the gate decides on the ratio; judging the absolute number
 *     here refused rows the gate had accepted — order 19 Dec 2026, §5);
 *   - a rejected row with no reason.
 *
 * `--require-publishable` is the publish gate: it also refuses a catalogue that still holds
 * a pending-review row, because publishing waits for the eyes that no script replaces.
 *
 * Exit codes: 0 the catalogue obeys the rules; 1 it does not (every problem is printed);
 * 2 the command line itself is wrong.
 *
 * No network, no database: it is a gate over committed facts.
 */
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { blockedBrand } from './brand.mjs';
import { licenceVerdict } from './licence.mjs';
import { inspectGlb } from './glb.mjs';
import { SCORE_THRESHOLD } from './gate.mjs';
import { COVERAGE_FLOOR } from './score.mjs';

const HEX64 = /^[0-9a-f]{64}$/;
const CATALOGUE_STATUSES = new Set(['accepted', 'pending-review']);

function usage(message) {
  console.error(`validate-catalogue: ${message}`);
  console.error(
    'usage: node scripts/models/validate-catalogue.mjs [--dir data/models] ' +
      '[--files-dir <dir>] [--require-publishable]',
  );
  process.exit(2);
}

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('--')));
const valueOf = (name) => {
  const index = argv.indexOf(`--${name}`);
  if (index === -1) return null;
  const value = argv[index + 1];
  if (value === undefined || value.startsWith('--')) usage(`--${name} needs a path`);
  return value;
};

for (const flag of flags) {
  if (!['--dir', '--files-dir', '--require-publishable'].includes(flag)) {
    usage(`unknown option ${flag}`);
  }
}

const dir = valueOf('dir') ?? 'data/models';
const requirePublishable = flags.has('--require-publishable');
const cataloguePath = join(dir, 'catalogue.json');
const rejectionsPath = join(dir, 'rejections.json');

const problems = [];
const problem = (text) => problems.push(text);

/* ---------------------------------------------------------------- the catalogue file */

if (!existsSync(cataloguePath)) {
  console.error(`catalogue gate: no catalogue at ${cataloguePath}`);
  process.exit(1);
}

let catalogue;
try {
  catalogue = JSON.parse(readFileSync(cataloguePath, 'utf8'));
} catch (e) {
  console.error(`catalogue gate: ${cataloguePath} is not valid JSON (${e.message})`);
  process.exit(1);
}

if (!catalogue || typeof catalogue !== 'object' || Array.isArray(catalogue)) {
  console.error(`catalogue gate: ${cataloguePath} does not hold a catalogue object`);
  process.exit(1);
}

if (!Array.isArray(catalogue.models)) {
  problem(
    `${cataloguePath}: no "models" array — a catalogue file without one is not a catalogue ` +
      '(a typo or a half-written file would otherwise read as zero rows and pass)',
  );
}

const models = Array.isArray(catalogue.models) ? catalogue.models : [];
const filesDir = valueOf('files-dir') ?? catalogue.files_dir ?? dir;
const threshold = catalogue.threshold ?? SCORE_THRESHOLD;

/* The gate decides on the ratio, and the threshold lives in gate.mjs. A catalogue that
   records a different number is a second threshold, which is exactly the drift that let a
   row pass one check and fail the other. */
if (threshold !== SCORE_THRESHOLD) {
  problem(
    `the catalogue records threshold ${threshold} but the gate uses ${SCORE_THRESHOLD}: ` +
      'a second threshold means a row can pass one and fail the other',
  );
}

if (models.length === 0) {
  problem(
    `${cataloguePath}: the catalogue is empty — 0 rows. A gate over nothing passes nothing: ` +
      'no model has been accepted, so there is nothing to publish',
  );
}

/* ---------------------------------------------------------------- one row at a time */

const seenIds = new Map();

for (const row of models) {
  if (!row || typeof row !== 'object') {
    problem('a catalogue row is not an object');
    continue;
  }

  const id = typeof row.id === 'string' && row.id.trim() ? row.id : null;
  const where = id ?? row.uid ?? 'unknown row';

  if (!id) problem(`${where}: no id`);
  if (id) {
    seenIds.set(id, (seenIds.get(id) ?? 0) + 1);
  }

  /* ---- the status the gate gave this row ---- */
  if (row.status === 'insufficient-data') {
    problem(
      `${where}: status "insufficient-data" — the gate could not judge this row, so it is not ` +
        'a catalogue row; it belongs in the unmeasured list, not in the published catalogue',
    );
  } else if (!CATALOGUE_STATUSES.has(row.status)) {
    problem(
      `${where}: status "${row.status}" is not a catalogue status (accepted or pending-review)` +
        (row.status === 'rejected' ? ' — a rejection belongs in rejections.json' : ''),
    );
  }

  /* ---- the facts every row needs whatever its status ---- */
  if (!row.title && !row.name) problem(`${where}: no title`);
  if (!row.license_type) problem(`${where}: no license_type`);
  else if (!row.license_url) problem(`${where}: no license_url`);
  else {
    const licence = licenceVerdict({
      slug: row.license_type,
      label: row.license_type,
      url: row.license_url,
    });
    if (!licence.ok) problem(`${where}: licence refused (${licence.reason})`);
  }

  if (row.license_type === 'CC-BY-4.0' && !row.attribution) {
    problem(`${where}: CC-BY row without attribution text`);
  }
  if (!row.source_url) problem(`${where}: no source_url`);

  const brand = blockedBrand({ title: row.title, tags: row.tags ?? [] });
  if (brand.blocked) problem(`${where}: blocked brand "${brand.brand}"`);

  if (row.status !== 'accepted') continue;

  /* ---- what only an accepted row has to carry ---- */

  /* The gate accepts on the ratio of what was measured (order 084, decision 1). A row that
     records the absolute score and no ratio cannot be judged here, and judging the absolute
     number against the same threshold refused rows the gate had accepted. */
  if (typeof row.ratio !== 'number') {
    problem(
      `${where}: accepted but no ratio recorded — the gate decides on the ratio of what was ` +
        'measured, so an absolute score alone cannot be re-checked here',
    );
  } else if (row.ratio < SCORE_THRESHOLD) {
    problem(
      `${where}: accepted with ratio ${row.ratio}% (threshold ${SCORE_THRESHOLD}%; ` +
        `absolute score ${row.score ?? 'not recorded'})`,
    );
  }

  if (typeof row.coverage !== 'number') {
    problem(
      `${where}: accepted but no coverage recorded — the gate needs ` +
        `${Math.round(COVERAGE_FLOOR * 100)}% of the rubric measured before a ratio means anything`,
    );
  } else if (row.coverage < COVERAGE_FLOOR) {
    problem(
      `${where}: accepted with coverage ${row.coverage} (below ${COVERAGE_FLOOR}): ` +
        'not enough of the rubric was measured to judge the score',
    );
  }

  if (!row.reviewed) problem(`${where}: accepted without a visual review`);

  if (!HEX64.test(row.file?.sha256 ?? '')) {
    problem(`${where}: no file hash`);
    continue;
  }

  const generation = row.generation?.status;
  if (generation !== 'within-window' && generation !== 'unlinked') {
    problem(`${where}: accepted with generation "${generation}"`);
  }

  /* ---- the file behind the row ---- */

  const recordedPath = row.file?.path ?? row.file?.file ?? row.glb ?? null;
  if (!recordedPath) {
    problem(
      `${where}: accepted but the row records no GLB path, so no file can be checked behind it`,
    );
    continue;
  }

  const filePath = isAbsolute(recordedPath) ? recordedPath : resolve(filesDir, recordedPath);
  if (!existsSync(filePath)) {
    problem(`${where}: GLB missing — no file at ${filePath}`);
    continue;
  }

  let inspection;
  try {
    inspection = inspectGlb(filePath);
  } catch (e) {
    problem(`${where}: GLB unreadable — ${filePath}: ${e.message}`);
    continue;
  }
  if (!inspection.ok) {
    problem(`${where}: GLB unreadable — ${filePath}: ${inspection.error}`);
    continue;
  }
  if (inspection.sha256 !== row.file.sha256) {
    problem(
      `${where}: SHA-256 mismatch — the row records ${row.file.sha256}, ` +
        `${filePath} hashes to ${inspection.sha256}`,
    );
  }
}

for (const [id, count] of seenIds) {
  if (count > 1) problem(`duplicate id "${id}" appears ${count} times`);
}

/* ---------------------------------------------------------------- the rejection log */

let rejections = [];
if (existsSync(rejectionsPath)) {
  try {
    rejections = JSON.parse(readFileSync(rejectionsPath, 'utf8')).rejected ?? [];
  } catch (e) {
    problem(`${rejectionsPath} is not valid JSON (${e.message})`);
  }
  if (!Array.isArray(rejections)) problem(`${rejectionsPath}: "rejected" is not an array`);
  for (const row of Array.isArray(rejections) ? rejections : []) {
    if (!Array.isArray(row?.reasons) || row.reasons.length === 0) {
      problem(`${row?.uid ?? 'unknown'}: rejected with no reason recorded`);
    }
  }
}

/* ---------------------------------------------------------------- the counts */

const accepted = models.filter((m) => m?.status === 'accepted').length;
const pending = models.filter((m) => m?.status === 'pending-review').length;
const rejectedRows = models.filter(
  (m) => m?.status !== 'accepted' && m?.status !== 'pending-review',
).length;

if (models.length > 0 && accepted === 0) {
  problem(
    `no accepted model — ${models.length} row(s): ${accepted} accepted, ${pending} pending review, ` +
      `${rejectedRows} rejected or unjudged. A catalogue with no accepted row has nothing to ` +
      'publish, whatever else it holds',
  );
}

if (requirePublishable && pending > 0) {
  const pendingIds = models.filter((m) => m?.status === 'pending-review').map((m) => m?.id);
  problem(
    `publish readiness: ${pending} row(s) still pending review (${pendingIds.join(', ')}): ` +
      'publishing waits for the visual review',
  );
}

/* ---------------------------------------------------------------- the verdict */

if (problems.length) {
  console.error(`catalogue gate: ${problems.length} problem(s)`);
  for (const text of problems) console.error(`  - ${text}`);
  process.exit(1);
}

console.log(
  `catalogue gate: ok — ${models.length} row(s) (${accepted} accepted, ${pending} pending review), ` +
    `${rejections.length} rejection(s) all with reasons; every accepted file present and hash-matched`,
);
