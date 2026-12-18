// Licence gate: every asset file under apps/web/public and packages/ui must be
// listed in a docs/licenses/*.json table (3d-models.json, fonts.json, ...), AND the
// record must name a licence type the policy allows (tools/licenses/license-policy-2d.json
// for images, video and fonts; tools/licenses/license-policy-3d.json for model files).
// Listing a file is not enough: Order 018 (2026-12-14) refuses CC-BY-SA for 2D, order 068
// (2026-12-18) allows it for 3D with credit, and a record whose type is missing, refused
// for its own scope, or unknown fails this gate.
// Fails otherwise. Asset = model, texture, HDRI, font, image, video. Code and JSON are not assets.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { checkLicenseType, scopeOfFiles } from './license-policy.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const TABLES = readdirSync(join(ROOT, 'docs/licenses'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => join(ROOT, 'docs/licenses', f));
const SCAN_DIRS = ['apps/web/public', 'packages/ui'];
const ASSET_EXT = new Set([
  '.glb',
  '.gltf',
  '.bin',
  '.hdr',
  '.exr',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.gif',
  '.avif',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.mp4',
  '.webm',
]);
const SKIP_DIRS = new Set(['node_modules', 'storybook-static', '.git']);

function* walk(dir) {
  for (const e of readdirSync(dir)) {
    if (SKIP_DIRS.has(e)) continue;
    const p = join(dir, e);
    const st = statSync(p);
    if (st.isDirectory()) yield* walk(p);
    else if (ASSET_EXT.has(p.slice(p.lastIndexOf('.')).toLowerCase())) yield p;
  }
}

const listed = new Map();
const licenceProblems = [];
let recordsChecked = 0;
for (const t of TABLES) {
  const table = JSON.parse(readFileSync(t, 'utf8'));
  const tableName = relative(ROOT, t);
  for (const a of table.assets ?? []) {
    recordsChecked++;
    /* A record may list files the repository does not hold: the catalogue serves its models
       from a dataset repo, so those names are `remoteFiles` — they decide the scope (a model
       is not a picture) but they are not on disk to stat. */
    const verdict = checkLicenseType(
      a.licenseType,
      scopeOfFiles([...(a.files ?? []), ...(a.remoteFiles ?? [])]),
    );
    if (!verdict.ok) licenceProblems.push(`${tableName} ${a.id}: ${verdict.reason}`);
    for (const f of a.files ?? []) listed.set(f, a.id);
  }
}

let found = 0;
const unlisted = [];
for (const dir of SCAN_DIRS) {
  let files = [];
  try {
    files = [...walk(join(ROOT, dir))];
  } catch {
    continue;
  }
  for (const f of files) {
    found++;
    const rel = relative(ROOT, f);
    if (!listed.has(rel)) unlisted.push(rel);
  }
}
const missingOnDisk = [...listed.keys()].filter((f) => {
  try {
    statSync(join(ROOT, f));
    return false;
  } catch {
    return true;
  }
});

for (const f of unlisted) console.log(`UNLISTED: ${f}`);
for (const f of missingOnDisk)
  console.log(`LISTED BUT MISSING ON DISK: ${f} (record ${listed.get(f)})`);
for (const p of licenceProblems) console.log(`LICENCE TYPE REFUSED: ${p}`);
console.log(
  `scanned ${found} asset files; ${listed.size} paths in the licence table; ` +
    `${recordsChecked} records checked for their licence type`,
);
if (unlisted.length || missingOnDisk.length || licenceProblems.length) {
  console.log('LICENSE CHECK: FAIL');
  process.exit(1);
}
console.log(
  'LICENSE CHECK: PASS - every asset file is in the licence table and every record names an allowed licence type',
);
