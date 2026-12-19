#!/usr/bin/env node
/**
 * The catalogue gates (order 19 Dec 2026, §2 and the follow-up on `validate:models`).
 *
 * There are two catalogues in this repository and they are not the same thing:
 *
 *   - the **provider catalogue** (`data/models/catalogue.json`), which run-batch.mjs writes:
 *     the rows the sourcing pipeline judged, with a status, a ratio, a review and a file;
 *   - the **published catalogue** (`apps/web/src/data/catalogue-3d.json`), which is what the
 *     site serves: one asset per model the studio can load, with a licence, a source, a hash
 *     and the hash of the file itself.
 *
 * This script checks whichever file it is pointed at, and the shape of the file decides the
 * rules. Pointed at the published catalogue it refuses an empty one, a count that disagrees
 * with the file, a duplicate id, a licence the policy refuses, a missing source, a hash that
 * is not a sha256, and a `full.sha256` that disagrees with the asset's own hash.
 *
 * Pointed at the provider catalogue it refuses a file with no `models` array, an empty one, a
 * catalogue with no accepted row, a row the gate could not judge (`insufficient-data`), a
 * rejection wearing a catalogue status, a duplicate id, an accepted row whose GLB is missing,
 * unreadable or no longer hashing to the sha256 it records, a row missing its basic data, a
 * row below the score the gate accepts on, a CC-BY row with no attribution, a blocked brand,
 * and a rejection with no reason. `--structural` drops only the publish requirements (there
 * must be an accepted row; `--require-publishable` adds: no pending-review row), because a
 * pipeline log may legitimately be empty while the published catalogue is what ships.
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
const KNOWN_OPTIONS = [
  '--dir',
  '--catalogue',
  '--files-dir',
  '--structural',
  '--structural-only',
  '--require-publishable',
];

function usage(message) {
  console.error(`validate-catalogue: ${message}`);
  console.error(
    'usage: node scripts/models/validate-catalogue.mjs [--catalogue <path>] [--dir data/models] ' +
      '[--files-dir <dir>] [--structural | --require-publishable]',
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
  if (!KNOWN_OPTIONS.includes(flag)) usage(`unknown option ${flag}`);
}

const dir = valueOf('dir') ?? 'data/models';
const cataloguePath = valueOf('catalogue') ?? join(dir, 'catalogue.json');
const filesDirOption = valueOf('files-dir');
/* --structural-only is the same flag under the name the data pipeline's own notes use. */
const structural = flags.has('--structural') || flags.has('--structural-only');
const requirePublishable = flags.has('--require-publishable');

if (structural && requirePublishable) {
  usage('--structural and --require-publishable describe different catalogues; pick one');
}

/* ---------------------------------------------------------------- the file itself */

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

const problems = [];
const problem = (text) => problems.push(text);

let summary;

if (Array.isArray(catalogue.models)) {
  summary = checkProviderCatalogue();
} else if (Array.isArray(catalogue.assets)) {
  if (structural)
    usage('--structural describes the provider catalogue; the published one has no publish mode');
  summary = checkPublishedCatalogue();
} else {
  problem(
    `${cataloguePath}: no "models" array and no "assets" array — a catalogue file without one is ` +
      'not a catalogue (a typo or a half-written file would otherwise read as zero rows and pass)',
  );
  summary = `${cataloguePath}: not a catalogue`;
}

/* ---------------------------------------------------------------- the verdict */

if (problems.length) {
  console.error(`catalogue gate: ${problems.length} problem(s)`);
  for (const text of problems) console.error(`  - ${text}`);
  process.exit(1);
}

console.log(`catalogue gate: ok — ${summary}`);

/* ---------------------------------------------------------------- the provider catalogue */

/**
 * `data/models/catalogue.json`: the rows the sourcing pipeline judged.
 */
function checkProviderCatalogue() {
  const models = catalogue.models;
  const filesDir = filesDirOption ?? catalogue.files_dir ?? dir;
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

  if (models.length === 0 && !structural) {
    problem(
      `${cataloguePath}: the catalogue is empty — 0 rows. A gate over nothing passes nothing: ` +
        'no model has been accepted, so there is nothing to publish',
    );
  }

  const seenIds = new Map();

  for (const row of models) {
    if (!row || typeof row !== 'object') {
      problem('a catalogue row is not an object');
      continue;
    }

    const id = typeof row.id === 'string' && row.id.trim() ? row.id : null;
    const where = id ?? row.uid ?? 'unknown row';

    if (!id) problem(`${where}: no id`);
    if (id) seenIds.set(id, (seenIds.get(id) ?? 0) + 1);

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

  /* ---- the rejection log that sits beside it ---- */
  const rejectionsPath = join(dir, 'rejections.json');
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

  /* ---- the counts ---- */
  const accepted = models.filter((m) => m?.status === 'accepted').length;
  const pending = models.filter((m) => m?.status === 'pending-review').length;
  const rejectedRows = models.filter(
    (m) => m?.status !== 'accepted' && m?.status !== 'pending-review',
  ).length;

  if (models.length > 0 && accepted === 0 && !structural) {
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

  const counts =
    `${models.length} row(s) (${accepted} accepted, ${pending} pending review), ` +
    `${rejections.length} rejection(s) all with reasons; every accepted file present and hash-matched`;

  return structural ? `${counts} — structural check, no publish requirement` : counts;
}

/* ---------------------------------------------------------------- the published catalogue */

/**
 * `apps/web/src/data/catalogue-3d.json`: the assets the site serves.
 *
 * These are not pipeline rows: an asset has no status, no ratio and no review, because it
 * only exists once it has been published. What it must carry is what a user or a licence
 * holder would need to check it — who made it, where it came from, under which licence, and
 * the hash of the exact file.
 *
 * The files themselves live behind `baseUrl`, not in this repository, so this gate checks the
 * record and its internal agreement (the asset hash and the file's own hash), not the bytes.
 */
function checkPublishedCatalogue() {
  const assets = catalogue.assets;
  const seenIds = new Map();

  if (assets.length === 0) {
    problem(
      `${cataloguePath}: the published catalogue is empty — 0 assets. The site has nothing to ` +
        'serve, and an empty published catalogue is a failure, not a clean run',
    );
  }

  if (typeof catalogue.count === 'number' && catalogue.count !== assets.length) {
    problem(
      `${cataloguePath}: the count says ${catalogue.count} but the file holds ${assets.length} ` +
        'asset(s): the number a report quotes and the rows a user gets must be the same number',
    );
  }

  for (const asset of assets) {
    if (!asset || typeof asset !== 'object') {
      problem('a published asset is not an object');
      continue;
    }

    const id = typeof asset.id === 'string' && asset.id.trim() ? asset.id : null;
    const where = id ?? 'unknown asset';

    if (!id) problem(`${where}: no id`);
    if (id) seenIds.set(id, (seenIds.get(id) ?? 0) + 1);

    if (!asset.car) problem(`${where}: no car name`);

    if (!asset.license_type) problem(`${where}: no license_type`);
    else if (!asset.license_url) problem(`${where}: no license_url`);
    else {
      const licence = licenceVerdict({
        slug: asset.license_type,
        label: asset.license_label ?? asset.license_type,
        url: asset.license_url,
      });
      if (!licence.ok) problem(`${where}: licence refused (${licence.reason})`);
    }

    if (asset.license_type === 'cc-by' && !asset.attribution) {
      problem(`${where}: CC-BY asset without attribution text`);
    }

    if (!asset.source_url) problem(`${where}: no source_url`);

    const brand = blockedBrand({ title: asset.car, tags: [asset.make ?? ''] });
    if (brand.blocked) problem(`${where}: blocked brand "${brand.brand}"`);

    if (!HEX64.test(asset.sha256 ?? '')) {
      problem(`${where}: no sha256 for the asset`);
    }

    /* A published asset without LODs is a model the studio cannot load at the quality it
       promises: the file is there and nothing can select a level. */
    if (!Array.isArray(asset.lods) || asset.lods.length === 0) {
      problem(`${where}: no lods recorded — a published asset needs at least one level`);
    }

    if (!asset.full || typeof asset.full !== 'object') {
      problem(`${where}: no full file recorded`);
    } else {
      if (!asset.full.file) problem(`${where}: the full file entry names no file`);
      if (!HEX64.test(asset.full.sha256 ?? '')) {
        problem(`${where}: the full file entry carries no sha256`);
      } else if (asset.full.sha256 !== asset.sha256) {
        problem(
          `${where}: the asset hash ${asset.sha256} and the full file's hash ${asset.full.sha256} ` +
            'disagree — one of them describes a different file',
        );
      }
    }
  }

  for (const [id, count] of seenIds) {
    if (count > 1) problem(`duplicate id "${id}" appears ${count} times`);
  }

  return (
    `${assets.length} published asset(s)` +
    (typeof catalogue.count === 'number' ? ', count agrees with the file' : '') +
    ', every licence, source and hash present, every asset with LODs; each asset hash agrees ' +
    'with its full file'
  );
}
