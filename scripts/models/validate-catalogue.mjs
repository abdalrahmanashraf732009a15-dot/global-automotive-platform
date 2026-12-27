#!/usr/bin/env node
/**
 * The committed catalogue must obey the order (WP46, phase 01).
 *
 * run-batch.mjs decides what enters the catalogue; this checks that what was committed
 * still obeys the rules, so a hand edit, a bad merge or a re-generated file cannot slip a
 * row past the gate. It reads the files the pipeline writes and the files the pipeline
 * produced, and refuses:
 *
 *   - a catalogue that is empty, or has fewer rows than it says it must have;
 *   - a catalogue with no accepted row: pending-review and rejected are never "ready",
 *     so a batch that produced only those is not a catalogue;
 *   - a row missing a required field, or with a status that is not a catalogue status;
 *   - the same id, uid or file hash recorded twice without a recorded justification;
 *   - a row without license_type or license_url, or with a licence the policy refuses;
 *   - a CC-BY row with no attribution text;
 *   - a blocked brand (Mercedes) in a title or tag;
 *   - an accepted row below the score threshold, without a review, with a review that
 *     belongs to another file, or with a generation the order does not allow;
 *   - an accepted row whose file is missing, whose bytes do not hash to the recorded
 *     sha256, or whose GLB facts (triangles, meshes, materials, interior) have drifted
 *     from what the row records;
 *   - a rejected row with no reason.
 *
 * The file checks are the point of the last group: before phase 01 a row could name a
 * hash and a path that nothing on disk backed. Now an accepted row without its actual,
 * inspectable GLB in the tree is a failure.
 *
 * No network, no database: it is a gate over committed facts.
 *
 * Usage:
 *   node scripts/models/validate-catalogue.mjs [--dir data/models] [--json]
 */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, isAbsolute, resolve } from 'node:path';
import { blockedBrand } from './brand.mjs';
import { licenceVerdict } from './licence.mjs';
import { inspectGlb } from './glb.mjs';

const argv = process.argv.slice(2);
function arg(name, fallback) {
  const index = argv.indexOf(`--${name}`);
  return index > -1 ? argv[index + 1] : fallback;
}

const dir = arg('dir', 'data/models');
const asJson = argv.includes('--json');
const cataloguePath = join(dir, 'catalogue.json');
const rejectionsPath = join(dir, 'rejections.json');
const reviewsPath = join(dir, 'reviews.json');

const problems = [];
const fail = (message) => problems.push(message);

/* ------------------------------------------------------------------ read it */

if (!existsSync(cataloguePath)) {
  console.error(`catalogue gate: no catalogue at ${cataloguePath}`);
  process.exit(1);
}

let catalogue;
try {
  catalogue = JSON.parse(readFileSync(cataloguePath, 'utf8'));
} catch (e) {
  console.error(`catalogue gate: ${cataloguePath} is not JSON (${e.message})`);
  process.exit(1);
}

if (!Array.isArray(catalogue.models)) {
  console.error(
    `catalogue gate: ${cataloguePath} has no "models" array — an object without one is not a catalogue`,
  );
  process.exit(1);
}

const models = catalogue.models;
const threshold = catalogue.threshold ?? 70;
const requiredModels = Number.isInteger(catalogue.required_models) ? catalogue.required_models : 0;
const requiredAccepted = Number.isInteger(catalogue.required_accepted)
  ? catalogue.required_accepted
  : 1;

let rejections = [];
if (existsSync(rejectionsPath)) {
  try {
    rejections = JSON.parse(readFileSync(rejectionsPath, 'utf8')).rejected ?? [];
  } catch (e) {
    fail(`rejections.json is not JSON (${e.message})`);
  }
}

let reviews = {};
if (existsSync(reviewsPath)) {
  try {
    reviews = JSON.parse(readFileSync(reviewsPath, 'utf8')).reviews ?? {};
  } catch (e) {
    fail(`reviews.json is not JSON (${e.message})`);
  }
}

/* ------------------------------------------------------- the count the order asks for */

if (models.length === 0) {
  fail(
    'the catalogue is empty: an empty array is not a valid catalogue, and 0 accepted rows ' +
      'can never be presented as a catalogue that works',
  );
}
if (requiredModels > 0 && models.length < requiredModels) {
  fail(
    `the catalogue declares required_models ${requiredModels} but holds ${models.length} row(s)`,
  );
}

/* ---------------------------------------------------------------- the rows */

const REQUIRED_FIELDS = [
  'id',
  'provider',
  'uid',
  'title',
  'author',
  'source_url',
  'license_type',
  'license_url',
  'status',
];
const FILE_FIELDS = ['path', 'url', 'bytes', 'sha256', 'triangles', 'meshes', 'materials'];

const seenIds = new Map();
const seenUids = new Map();
const seenHashes = new Map();

function register(where, kind, key, map) {
  if (!key) return;
  if (map.has(key)) {
    fail(`${where}: ${kind} "${key}" is already used by ${map.get(key)}`);
    return;
  }
  map.set(key, where);
}

for (const row of models) {
  const where = row?.id ?? row?.uid ?? 'unknown row';

  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    fail(`${where}: a catalogue row must be an object`);
    continue;
  }

  for (const field of REQUIRED_FIELDS) {
    const value = row[field];
    if (value === undefined || value === null || value === '') {
      fail(`${where}: missing required field "${field}"`);
    }
  }
  if (row.model_year !== undefined && row.model_year !== null) {
    if (!Number.isInteger(row.model_year) || row.model_year < 1900 || row.model_year > 2100) {
      fail(`${where}: model_year "${row.model_year}" is not a plausible year`);
    }
  }

  register(where, 'id', row.id, seenIds);
  register(where, 'uid', row.uid, seenUids);

  /* Licence. */
  const licence = licenceVerdict({
    slug: row.license_type,
    label: row.license_type,
    url: row.license_url,
  });
  if (row.license_type && !row.license_url) fail(`${where}: no license_url`);
  else if (row.license_type && !licence.ok) fail(`${where}: licence refused (${licence.reason})`);
  if (row.license_type === 'CC-BY-4.0' && !row.attribution) {
    fail(`${where}: CC-BY row without attribution text`);
  }

  /* Source link. */
  if (row.source_url && !/^https:\/\/[^\s]+$/.test(row.source_url)) {
    fail(`${where}: source_url "${row.source_url}" is not an https link`);
  }

  /* Brand. */
  const brand = blockedBrand({ title: row.title, tags: row.tags ?? [] });
  if (brand.blocked) fail(`${where}: blocked brand "${brand.brand}"`);

  /* Status. */
  if (!['accepted', 'pending-review', 'rejected'].includes(row.status)) {
    fail(`${where}: status "${row.status}" is not a catalogue status`);
    continue;
  }
  if (row.status === 'rejected') {
    fail(`${where}: a rejected row belongs in rejections.json, not in the catalogue`);
  }

  /* Score and review. */
  if (row.status === 'accepted') {
    if (row.grade !== undefined && !['catalogue', 'studio'].includes(row.grade)) {
      fail(`${where}: grade "${row.grade}" is neither catalogue nor studio`);
    }
    if (row.grade === 'studio' && file?.has_interior !== true) {
      fail(`${where}: a studio-grade row must carry a cabin, and this file has none`);
    }
    if (row.interior !== undefined && !['present', 'absent', 'unknown'].includes(row.interior)) {
      fail(`${where}: interior "${row.interior}" is not present/absent/unknown`);
    }
    if (typeof row.score !== 'number' || row.score < threshold) {
      fail(`${where}: accepted with score ${row.score} (threshold ${threshold})`);
    }
    if (row.reviewed !== true) fail(`${where}: accepted without a recorded visual review`);
    const generation = row.generation?.status;
    if (generation !== 'within-window' && generation !== 'unlinked') {
      fail(`${where}: accepted with generation "${generation}"`);
    }
  }

  /* The file, and the facts the row claims about it. */
  const file = row.file;
  if (row.status === 'accepted' && (!file || typeof file !== 'object')) {
    fail(`${where}: accepted without a file record`);
    continue;
  }
  if (!file) continue;

  /* A pending row may be inspected without being kept or served: it then carries the facts
     it has and no path, and that is not a fault. An accepted row must carry everything. */
  const pendingWithoutFile = row.status !== 'accepted' && !file.path;
  if (!pendingWithoutFile) {
    for (const field of FILE_FIELDS) {
      if (field === 'url' && row.status !== 'accepted') continue;
      if (file[field] === undefined || file[field] === null || file[field] === '') {
        fail(`${where}: file.${field} is missing`);
      }
    }
  }
  if (file.sha256 && !/^[0-9a-f]{64}$/.test(file.sha256)) {
    fail(`${where}: file.sha256 "${file.sha256}" is not a sha256 hex digest`);
  }
  if (file.sha256) {
    if (seenHashes.has(file.sha256)) {
      const justification = row.duplicate_justification;
      if (!justification || String(justification).trim().length < 12) {
        fail(
          `${where}: the same file (sha256 ${file.sha256.slice(0, 12)}…) is already recorded by ` +
            `${seenHashes.get(file.sha256)} — the same model may not be counted twice without a ` +
            'recorded duplicate_justification',
        );
      }
    } else {
      seenHashes.set(file.sha256, where);
    }
  }

  if (row.status === 'pending-review' && !file.path) continue;

  if (!file.path) continue;
  const filePath = isAbsolute(file.path) ? file.path : resolve(process.cwd(), file.path);
  if (!existsSync(filePath)) {
    fail(`${where}: file.path "${file.path}" does not exist in the tree`);
    continue;
  }
  if (file.url && !String(file.url).startsWith('/models/')) {
    fail(`${where}: file.url "${file.url}" is not served from /models/`);
  }

  const inspection = inspectGlb(filePath);
  if (!inspection.ok) {
    fail(`${where}: the GLB at ${file.path} cannot be read (${inspection.error})`);
    continue;
  }
  if (file.bytes !== undefined && file.bytes !== statSync(filePath).size) {
    fail(
      `${where}: file.bytes says ${file.bytes} but ${file.path} is ${statSync(filePath).size} bytes`,
    );
  }
  if (file.sha256 && file.sha256 !== inspection.sha256) {
    fail(
      `${where}: file.sha256 does not match the bytes of ${file.path} ` +
        `(row ${String(file.sha256).slice(0, 12)}…, file ${inspection.sha256.slice(0, 12)}…)`,
    );
  }
  if (file.triangles !== undefined && file.triangles !== inspection.triangles) {
    fail(`${where}: file.triangles says ${file.triangles} but the GLB has ${inspection.triangles}`);
  }
  if (file.meshes !== undefined && file.meshes !== inspection.meshCount) {
    fail(`${where}: file.meshes says ${file.meshes} but the GLB has ${inspection.meshCount}`);
  }
  if (file.materials !== undefined && file.materials !== inspection.materialCount) {
    fail(
      `${where}: file.materials says ${file.materials} but the GLB has ${inspection.materialCount}`,
    );
  }
  if (file.has_interior !== undefined && file.has_interior !== inspection.hasInterior) {
    fail(
      `${where}: file.has_interior says ${file.has_interior} but the GLB says ${inspection.hasInterior}`,
    );
  }

  if (row.status === 'accepted') {
    if (inspection.triangles === 0) fail(`${where}: the accepted file has no triangles`);
    if (inspection.meshCount === 0) fail(`${where}: the accepted file has no meshes`);
    if (inspection.materialCount === 0) fail(`${where}: the accepted file has no materials`);
    /* A review is evidence for one file only: the hash is what ties the two together.
       A row that ships an optimised display copy keeps the review on the file it was taken
       from, which is `original_sha256`; the optimised copy is the same geometry with resized
       textures and is checked by the before/after renders in docs/evidence/phase-01. */
    const review = reviews[file.sha256] ?? (file.original_sha256 && reviews[file.original_sha256]);
    if (!review) {
      fail(`${where}: accepted but no visual review is recorded for this file hash`);
    }
  }
}

/* ---------------------------------------------------------------- rejections */

const seenRejected = new Set();
for (const row of rejections) {
  const where = row?.id ?? row?.uid ?? 'unknown rejection';
  if (!Array.isArray(row?.reasons) || row.reasons.length === 0) {
    fail(`${where}: rejected with no reason recorded`);
  } else {
    for (const reason of row.reasons) {
      if (!reason?.code || !reason?.detail) {
        fail(`${where}: a rejection reason is missing its code or detail`);
      }
    }
  }
  if (row?.id) {
    if (seenRejected.has(row.id)) fail(`${where}: the same rejection is recorded twice`);
    seenRejected.add(row.id);
    if (seenIds.has(row.id)) {
      fail(`${where}: the id is used by a catalogue row and a rejection`);
    }
  }
}

/* ------------------------------------------------------------------ the verdict */

const accepted = models.filter((m) => m.status === 'accepted').length;
const pending = models.filter((m) => m.status === 'pending-review').length;
const rejectedInCatalogue = models.filter((m) => m.status === 'rejected').length;

if (accepted < requiredAccepted) {
  fail(
    `no row is ready: ${accepted} accepted, ${pending} pending review, ${rejections.length} rejected. ` +
      'Pending-review and rejected rows are not a catalogue — nothing can be published from this file',
  );
}

const summary = {
  rows: models.length,
  accepted,
  pending,
  rejected: rejections.length,
  rejectedInCatalogue,
  requiredModels,
  requiredAccepted,
  problems: problems.length,
};

if (problems.length) {
  if (asJson) console.log(JSON.stringify({ ok: false, ...summary, problems }, null, 2));
  else {
    console.error(
      `catalogue gate: FAILED — ${problems.length} problem(s); ${models.length} row(s) ` +
        `(${accepted} accepted, ${pending} pending review, ${rejectedInCatalogue} rejected in the ` +
        `catalogue), ${rejections.length} rejection(s)`,
    );
    for (const problem of problems) console.error(`  - ${problem}`);
  }
  process.exit(1);
}

if (asJson) {
  console.log(JSON.stringify({ ok: true, ...summary }, null, 2));
} else {
  console.log(
    `catalogue gate: ok — ${models.length} row(s) (${accepted} accepted, ${pending} pending review), ` +
      `${rejections.length} rejection(s) all with reasons; every accepted file exists, hashes and ` +
      'matches its recorded mesh facts',
  );
}
