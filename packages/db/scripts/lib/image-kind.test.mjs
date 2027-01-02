/**
 * The importer's picture-kind decision (META-007 F02), and the data it rests on.
 *
 * Two things are held here: an `owner-image` record is accepted, and a record of any
 * other kind is still refused. The second is the half that matters more — the fix
 * must not turn the check into "anything goes".
 *
 * The unit tests below say what the decision is; the data tests say what it meets in
 * this repository: the 199 delivered owner files plus the later M4 picture, the 54 illustrations of the earlier pass, and
 * the mapping between the owner's delivery and the rows the importer reads. The last
 * group is the linkability report (META-008 BR02 (b)): how many owner pictures can be
 * attached to a model and a version today, recomputed here so the number in
 * `docs/reports/owner-images-linkability.md` cannot drift from the data.
 *
 * Run: node --test packages/db/scripts/lib/image-kind.test.mjs
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  SERVABLE_IMAGE_KINDS,
  evidenceText,
  isServableImageKind,
  licenceTypeFor,
} from './image-kind.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..', '..', '..', '..');
const read = (rel) => JSON.parse(readFileSync(join(REPO, rel), 'utf8'));

test('acceptance: an owner-image record is staged', () => {
  assert.equal(isServableImageKind('owner-image'), true);
});

test('acceptance: a generated-image record is still staged', () => {
  assert.equal(isServableImageKind('generated-image'), true);
});

test('rejection: a third-party photograph is not staged', () => {
  assert.equal(isServableImageKind('press-photo'), false);
  assert.equal(isServableImageKind('licensed-photo'), false);
  assert.equal(isServableImageKind('unknown'), false);
});

test('rejection: a missing or empty kind is not staged', () => {
  assert.equal(isServableImageKind(null), false);
  assert.equal(isServableImageKind(undefined), false);
  assert.equal(isServableImageKind(''), false);
});

test('rejection: the kind is matched exactly, not by prefix or case', () => {
  assert.equal(isServableImageKind('owner-image-v2'), false);
  assert.equal(isServableImageKind('Owner-Image'), false);
  assert.equal(isServableImageKind('owner'), false);
});

test('the importer asks this module, and no longer compares the kind inline', () => {
  const source = readFileSync(new URL('../import-cars-pass.mjs', import.meta.url), 'utf8');
  assert.match(
    source,
    /import \{ evidenceText, isServableImageKind, licenceTypeFor \} from '\.\/lib\/image-kind\.mjs';/,
  );
  assert.match(source, /!isServableImageKind\(record\.kind\)/);
  assert.doesNotMatch(source, /record\.kind !== 'generated-image'/);
});

test('the accepted list names both kinds the licence record actually carries', () => {
  assert.deepEqual([...SERVABLE_IMAGE_KINDS], ['generated-image', 'owner-image']);
});

/* ------------------------------------------------------------------------- */
/* The data the decision meets                                                */
/* ------------------------------------------------------------------------- */

const images = read('docs/licenses/images.json');
const ownerMap = read('docs/licenses/owner-images-2026-12-22.json');
const carsPass = read('apps/web/src/data/cars-pass.json');
const asset = (id) => images.assets.find((a) => a.id === id);
const CAR_DIR = join(REPO, 'apps/web/public/cars');

/* The importer's own index: each file path to the asset that lists it. Copied from
   licenceIndex() so the test reads the same table the importer reads. */
function licenceIndex() {
  const map = new Map();
  for (const a of images.assets) {
    for (const p of a.files ?? []) map.set(p, { id: a.id, kind: a.kind ?? null });
  }
  return map;
}

/* carFileIndex() + resolveCarFile(): the stem a row's key names, to the file on disk. */
function carFileIndex() {
  const map = new Map();
  for (const f of readdirSync(CAR_DIR)) {
    const stem = f.replace(/-[0-9a-f]{8}(\.[a-z0-9]+)$/i, '$1').replace(/\.[a-z0-9]+$/i, '');
    map.set(stem, f);
  }
  return map;
}

function resolveCarFile(image, files) {
  if (typeof image !== 'string' || !image) return null;
  const base = image.split('/').pop() ?? '';
  const stem = base.replace(/\.[a-z0-9]+$/i, '');
  return files.get(stem) ?? null;
}

test('the owner asset records the delivered files plus the M4 picture, all owner-image', () => {
  const owner = asset('cars-pass-images');
  assert.ok(owner, 'cars-pass-images is missing from docs/licenses/images.json');
  assert.equal(owner.kind, 'owner-image');
  assert.equal(owner.files.length, 200);
  assert.equal(ownerMap.pictures.length, 199);
  for (const file of owner.files) assert.equal(isServableImageKind(owner.kind), true, file);
});

test('the 54 earlier illustrations are generated-image, and are accepted', () => {
  const renders = asset('cars-pass-images-project-renders');
  assert.ok(renders, 'cars-pass-images-project-renders is missing');
  assert.equal(renders.kind, 'generated-image');
  assert.equal(renders.files.length, 54);
  assert.equal(isServableImageKind(renders.kind), true);
});

test('every asset the importer may not stage is refused, whatever it holds', () => {
  /* The derivatives inherit their sources' licences but are recorded under a plain
     `image` kind; the hero renders, the section cards, the studio pictures and the
     3D/map records carry no kind at all. All of them are refused, so a derivative
     cannot be staged as if it were a catalogue picture. */
  const derivatives = asset('img-derivatives-840-1680');
  assert.equal(derivatives.kind, 'image');
  assert.equal(isServableImageKind(derivatives.kind), false);
  assert.equal(derivatives.files.length, 519);
  const refused = images.assets.filter((a) => !isServableImageKind(a.kind ?? null));
  assert.ok(refused.length >= 14, `only ${refused.length} assets are refused`);
  for (const a of refused) {
    assert.equal(licenceTypeFor(a.kind ?? null), null, `${a.id} has a licence family`);
  }
});

test('no catalogue file is recorded under two different kinds', () => {
  /* licenceIndex() keeps the last record for a path. A catalogue file listed once as
     an owner picture and once as a photograph would therefore be decided by file
     order; this fails instead. The check is scoped to apps/web/public/cars: the hero
     files are shared by several records on purpose (each hero version lists the same
     paths, and the newest is the one on disk), and the importer never reads them. */
  const kinds = new Map();
  for (const a of images.assets) {
    for (const p of a.files ?? []) {
      if (!p.startsWith('apps/web/public/cars/')) continue;
      const kind = a.kind ?? null;
      if (kinds.has(p) && kinds.get(p) !== kind) {
        assert.fail(`${p} is recorded as ${kinds.get(p)} and as ${kind}`);
      }
      kinds.set(p, kind);
    }
  }
  const index = licenceIndex();
  for (const p of asset('cars-pass-images').files) {
    assert.equal(index.get(p).kind, 'owner-image', p);
  }
});

test('an owner picture is OWNER-GENERATED and its note claims no maker permission', () => {
  assert.equal(licenceTypeFor('owner-image'), 'owner_generated');
  assert.equal(licenceTypeFor('generated-image'), 'project_generated');
  assert.equal(licenceTypeFor('press-photo'), null);

  const ownerNote = evidenceText({
    kind: 'owner-image',
    id: 'cars-pass-images',
    table: 'images.json',
  });
  assert.match(ownerNote, /owner's own delivery of 2026-12-22/);
  assert.match(ownerNote, /No permission from any vehicle maker is claimed/);
  assert.match(ownerNote, /not a photograph of the physical car/);
  assert.doesNotMatch(ownerNote, /no third-party rights/);

  const generatedNote = evidenceText({
    kind: 'generated-image',
    id: 'cars-pass-images-project-renders',
    table: 'images.json',
  });
  assert.match(generatedNote, /no third-party rights/);
  assert.match(generatedNote, /not a photograph of the physical car/);
});

test('the owner map and the delivered files agree, file for file', () => {
  const files = ownerMap.pictures.map((p) => p.image_file);
  assert.equal(new Set(files).size, 199, 'the map repeats a file');
  const keys = ownerMap.pictures.map((p) => p.storage_key);
  assert.equal(new Set(keys).size, 199, 'the map repeats a storage key');
  const recorded = new Set(asset('cars-pass-images').files);
  for (const p of ownerMap.pictures) {
    assert.equal(p.storage_key, `/cars/${p.image_file}`, `${p.image_file}: storage key`);
    assert.ok(existsSync(join(CAR_DIR, p.image_file)), `${p.image_file}: missing on disk`);
    assert.ok(
      recorded.has(`apps/web/public${p.storage_key}`),
      `${p.image_file}: no licence record for its storage key`,
    );
  }
});

test('the linkability report matches the data', () => {
  /* META-008 BR02 (b): the number of pictures that can be attached to a model and a
     version, and the models that would change. The expected numbers are the ones
     docs/reports/owner-images-linkability.md states; when the data moves, that page
     and this test move together. */
  const rows = carsPass.cars.filter((c) => c.catalogue_eligible === true);
  const files = carFileIndex();
  const ownerFiles = new Set(ownerMap.pictures.map((p) => p.image_file));
  const withImage = rows.filter((r) => typeof r.image === 'string' && r.image !== '');
  const resolved = rows.map((r) => resolveCarFile(r.image, files)).filter(Boolean);
  const toOwner = resolved.filter((f) => ownerFiles.has(f));

  assert.equal(rows.length, 111, 'rows in the import file');
  assert.equal(withImage.length, 111, 'rows that carry an image key');
  assert.equal(resolved.length, 24, 'rows whose key resolves to a file on disk');
  assert.equal(toOwner.length, 0, 'rows whose key resolves to an owner picture');
  assert.equal(rows.length - resolved.length, 87, 'rows whose key resolves to no file');
  assert.equal(ownerFiles.size, 199, 'owner files delivered');
  assert.equal(
    [...ownerFiles].filter((f) => existsSync(join(CAR_DIR, f))).length,
    199,
    'owner files present on disk',
  );

  /* Nothing links a picture to a model and a version: the importer writes no
     vehicle_images row, so the count of pictures it attaches is zero whatever the
     rows say. Read from the source rather than assumed. */
  const source = readFileSync(new URL('../import-cars-pass.mjs', import.meta.url), 'utf8');
  assert.match(source, /images_linked: 0/);
  assert.match(source, /images_linkable: imageLinkableRows\.length/);
  assert.doesNotMatch(source, /INSERT INTO vehicle_images/);
});

test('the importer stages a draft, unverified, unlinked picture and nothing more', () => {
  const source = readFileSync(new URL('../import-cars-pass.mjs', import.meta.url), 'utf8');
  /* The staged licence is unverified, so license_is_approved() refuses it. */
  assert.match(source, /'unverified', \$2, \$3\) RETURNING id/);
  /* The staged file is a draft and not displayed. */
  assert.match(source, /'draft', 'not_displayed'/);
  /* And the family follows the kind, so an owner picture is not filed as the
     project's own generated output. */
  assert.match(source, /const licenseType = licenceTypeFor\(record\.kind\);/);
  assert.doesNotMatch(source, /license_type = 'project_generated'/);
});
