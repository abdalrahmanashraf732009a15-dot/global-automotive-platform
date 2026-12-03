// Licence gate: every asset file under apps/web/public and packages/ui must be
// listed in docs/licenses/3d-models.json (the licence table). Fails otherwise.
// Asset = model, texture, HDRI, font, image, video. Code and JSON are not assets.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../../', import.meta.url).pathname;
const TABLE = join(ROOT, 'docs/licenses/3d-models.json');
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

const table = JSON.parse(readFileSync(TABLE, 'utf8'));
const listed = new Map();
for (const a of table.assets) for (const f of a.files ?? []) listed.set(f, a.id);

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
console.log(`scanned ${found} asset files; ${listed.size} paths in the licence table`);
if (unlisted.length || missingOnDisk.length) {
  console.log('LICENSE CHECK: FAIL');
  process.exit(1);
}
console.log('LICENSE CHECK: PASS - every asset file is in the licence table');
