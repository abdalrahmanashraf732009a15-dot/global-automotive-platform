#!/usr/bin/env node
/**
 * Place the owner's catalogue pictures, at the keys he gave them.
 *
 * The owner delivered 199 JPEGs with a map (`owner_row,owner_name,image_file,
 * storage_key,in_database`) and one instruction about them: the files go in at
 * the stored keys, and the keys are not to be renamed or rewritten. So this tool
 * does exactly that and nothing else: it copies each file to
 * `apps/web/public/cars/<image_file>` (the basename the storage key names, which
 * the app resolves), and records the files under the licence record that the
 * catalogue pictures sit in.
 *
 * What it refuses to do, because a wrong guess here is a different car's picture
 * on a card:
 *   - copy a file whose name is not the one its row names;
 *   - copy a row whose `storage_key` is not `/cars/<image_file>`;
 *   - copy two rows with the same key, or a file no row claims;
 *   - touch a file that already exists with different bytes (it reports it);
 *   - delete anything.
 *
 * The derivatives the pages actually serve (`cars/840`, `cars/1680`) are written
 * by `tools/images/make-derivatives.py`, which walks the directory: run it after
 * this, and no crop, no colour change and no format change is involved.
 *
 * Usage:
 *   node tools/images/place-catalogue-images.mjs \
 *     --map /downloads/p1/keys-part1.csv --map /downloads/p2/keys-part2.csv \
 *     --source /downloads/p1/cars --source /downloads/p2/cars \
 *     --record cars-pass-images
 *
 *   --dry-run   validate and print, copy nothing
 */
import {
  copyFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DEST = join(ROOT, 'apps/web/public/cars');
const RECORD_FILE = join(ROOT, 'docs/licenses/images.json');

const argv = process.argv.slice(2);
const value = (name) => {
  const out = [];
  for (let i = 0; i < argv.length; i += 1) if (argv[i] === name) out.push(argv[i + 1]);
  return out;
};
const dryRun = argv.includes('--dry-run');
const maps = value('--map');
const sources = value('--source');
const recordId = value('--record')[0] ?? 'cars-pass-images';

if (!maps.length || !sources.length) {
  console.error(
    'usage: node tools/images/place-catalogue-images.mjs --map CSV... --source DIR... [--record ID] [--dry-run]',
  );
  process.exit(2);
}

/** The CSV's own columns; nothing is inferred from the file name. */
function readMap(file) {
  const [header, ...lines] = readFileSync(file, 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);
  const columns = header.split(',').map((c) => c.trim());
  const need = ['owner_row', 'image_file', 'storage_key'];
  for (const c of need) if (!columns.includes(c)) throw new Error(`${file}: no ${c} column`);
  return lines
    .filter((line) => line.trim() !== '')
    .map((line) => {
      /* An owner name may itself contain a comma, so the row is read from both
         ends: the row number first, the three machine columns last, and whatever
         sits between them is the name. */
      const cells = line.split(',');
      const row = { _file: file, owner_row: cells[0].trim() };
      row.image_file = cells[cells.length - 3]?.trim();
      row.storage_key = cells[cells.length - 2]?.trim();
      row.in_database = cells[cells.length - 1]?.trim();
      row.owner_name = cells.slice(1, cells.length - 3).join(',');
      return row;
    });
}

/** The source directory that holds a file, by name. */
function findSource(name) {
  const hits = sources.map((dir) => join(resolve(dir), name)).filter((p) => existsSync(p));
  if (hits.length > 1) throw new Error(`${name}: found in more than one --source`);
  return hits[0] ?? null;
}

const rows = maps.flatMap(readMap);
const problems = [];
const seen = new Map();

for (const row of rows) {
  const name = row.image_file?.trim();
  const key = row.storage_key?.trim();
  if (!name || !key) {
    problems.push(`${row._file} row ${row.owner_row}: missing image_file or storage_key`);
    continue;
  }
  if (key !== `/cars/${name}`) problems.push(`${name}: storage_key is ${key}, not /cars/${name}`);
  if (basename(name) !== name) problems.push(`${name}: image_file is not a bare file name`);
  if (seen.has(key)) problems.push(`${key}: claimed by rows ${seen.get(key)} and ${row.owner_row}`);
  seen.set(key, row.owner_row);
  const source = findSource(name);
  if (!source) problems.push(`${name}: no source file`);
  else {
    const head = readFileSync(source).subarray(0, 2);
    if (head[0] !== 0xff || head[1] !== 0xd8) problems.push(`${name}: not a JPEG`);
    row._source = source;
    row._sha = createHash('sha256').update(readFileSync(source)).digest('hex');
    row._bytes = statSync(source).size;
  }
}

/* A file no row claims would be copied by nobody and would still be an asset on
   disk; the map is what says which files are the delivery. */
const claimed = new Set(rows.map((r) => r.image_file?.trim()));
for (const dir of sources) {
  for (const name of readdirSyncSafe(dir)) {
    if (name.toLowerCase().endsWith('.jpg') && !claimed.has(name))
      problems.push(`${name}: in ${dir} but no row claims it`);
  }
}

function readdirSyncSafe(dir) {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

if (problems.length) {
  console.error(`REFUSED: ${problems.length} problem(s)`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}

let copied = 0;
let identical = 0;
const conflicts = [];
for (const row of rows) {
  const target = join(DEST, row.image_file);
  if (existsSync(target)) {
    const existing = createHash('sha256').update(readFileSync(target)).digest('hex');
    if (existing === row._sha) identical += 1;
    else conflicts.push(`${row.image_file}: already on disk with different bytes`);
    continue;
  }
  if (!dryRun) copyFileSync(row._source, target);
  copied += 1;
}

const record = JSON.parse(readFileSync(RECORD_FILE, 'utf8'));
const entry = record.assets.find((a) => a.id === recordId);
if (!entry) {
  console.error(`REFUSED: docs/licenses/images.json has no record ${recordId}`);
  process.exit(1);
}
const files = [
  ...new Set([...(entry.files ?? []), ...rows.map((r) => `apps/web/public/cars/${r.image_file}`)]),
].sort();
if (!dryRun) {
  entry.files = files;
  writeFileSync(RECORD_FILE, `${JSON.stringify(record, null, 2)}\n`);
}

console.log(
  `${dryRun ? 'DRY RUN: ' : ''}${rows.length} row(s): ${copied} copied, ${identical} already identical, ` +
    `${conflicts.length} conflict(s); record ${recordId} now lists ${files.length} file(s)`,
);
for (const c of conflicts) console.error(`  ${c}`);
process.exit(conflicts.length ? 1 : 0);
