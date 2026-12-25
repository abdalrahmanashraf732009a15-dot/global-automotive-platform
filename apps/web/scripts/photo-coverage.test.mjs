/**
 * The picture slots, under the display rule (order 018).
 *
 * The rule: a picture is shown only when its record says `displayed` and its
 * licence is one of CC0, CC-BY, Pexels License or Unsplash License, verified by
 * a person with a date and a reason that names the licence. Today no catalogue
 * picture has such a record, so every card draws its own placeholder, and this
 * test holds that state: it fails the day a picture starts showing without the
 * record that allows it, and it fails the day a picture file quietly disappears
 * so a later licence has nothing to re-enable.
 *
 * It also checks the files the map still names: they stay on disk at the size the
 * map declares, so the record of what each car was drawn with survives.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'node:module';

/* The application's modules import each other without a file extension, which
   Next resolves and `node --experimental-strip-types` does not. The hook adds the
   extension when the plain specifier fails, so the test exercises the real
   modules instead of a copy. */
register(
  'data:text/javascript,' +
    encodeURIComponent(`
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(specifier + '.ts', context);
    }
    throw error;
  }
}`),
);

const { vehiclePhoto, allVehiclePhotos } = await import('../src/lib/vehicle-photos.ts');
const { carPhoto, assetIdForFile } = await import('../src/lib/car-photos.ts');
const { isDisplayed, licenceFamily } = await import('../src/lib/image-display.ts');
const registry = JSON.parse(
  readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/data/image-display.json'),
    'utf8',
  ),
);

/* The state the page would read from the database: one record per asset, the
   same fields `image-display-db.ts` selects. The rule is exercised against a
   state, not against the JSON module, because since order 027 the page reads the
   database and the registry is the configuration the seed writes from. */
const state = Object.fromEntries(
  registry.assets.map((a) => [
    a.id,
    {
      display_status: a.display_status,
      licence: a.licence,
      reason: a.reason,
      verified_by: a.verified_by,
      verified_at: a.verified_at,
    },
  ]),
);

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.join(here, '..');
const repoRoot = path.join(webRoot, '..', '..');
const seed = JSON.parse(
  readFileSync(path.join(repoRoot, 'packages/db/seed/vehicles.json'), 'utf8'),
);
const photoDir = path.join(webRoot, 'public/images/vehicles/real');

/** Width and height straight out of a JPEG's start-of-frame marker. */
function jpegSize(file) {
  const b = readFileSync(file);
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    // SOF0..SOF15, minus the markers that carry something else
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

test('every displayed picture carries a licence, a verifier and a reason naming it', () => {
  const displayed = registry.assets.filter((a) => a.display_status === 'displayed');
  for (const entry of displayed) {
    assert.ok(licenceFamily(entry.licence), `${entry.id}: displayed under ${entry.licence}`);
    assert.ok(entry.verified_by && entry.verified_at, `${entry.id}: displayed with no verifier`);
    assert.ok(
      entry.reason &&
        entry.reason.toLowerCase().includes(licenceFamily(entry.licence).toLowerCase()),
      `${entry.id}: the reason does not name the licence`,
    );
  }
  /* Only pictures made for this project may be displayed today; every
     third-party picture is withheld until a licence of the seven is recorded. */
  const expected = [
    /* Order 028 (2026-12-15): three records, not four. The Natural Earth map is
       withheld from the page; the AI renders wait for the owner's decisions. */
    'img-home-hero-render-v7',
    'studio-stage-hero',
    'studio-wheel-images',
    /* Order of 2026-12-22: the owner delivered the 199 catalogue pictures and
       instructed that they be served, so their record is displayed. */
    'cars-pass-images',
  ].sort();
  assert.deepEqual(
    displayed.map((a) => a.id).sort(),
    expected,
    'the displayed set changed: a picture was added or removed without its record',
  );
  assert.equal(
    isDisplayed(state, 'cars-pass-images'),
    true,
    "the owner's catalogue pictures are displayed under OWNER-GENERATED",
  );
});

test('every car in the seed data draws the placeholder, not a photograph', () => {
  /* Order 058 WP59 (2026-12-16): the AI renders are gone and every real
     photograph waits for the owner's approval, so no car in the seed data shows a
     picture. The day one does, its record has to be `displayed` with a verifier. */
  const showing = seed.vehicles
    .filter((v) =>
      vehiclePhoto({ make: v.brand.name, model: v.model.name, year: v.modelYear }, state),
    )
    .map((v) => `${v.brand.name} ${v.model.name} ${v.modelYear}`);
  assert.deepEqual(showing, [], `cars still showing a photograph: ${showing.join(', ')}`);
  assert.equal(
    isDisplayed(state, 'img-vehicle-ai-renders'),
    false,
    'the AI renders are quarantined and may never be displayed again (order 058 WP59)',
  );
  assert.equal(
    isDisplayed(state, 'cars-pass-images'),
    true,
    "the owner's 199 catalogue pictures are displayed",
  );
});

test('the picture files stay on disk at their declared size, ready for a licence', () => {
  for (const { key, photo } of allVehiclePhotos()) {
    const file = path.join(webRoot, 'public', photo.src);
    assert.ok(statSync(file, { throwIfNoEntry: false }), `${key}: missing file ${photo.src}`);
    const size = jpegSize(file);
    assert.ok(size, `${key}: ${photo.src} is not a readable JPEG`);
    assert.deepEqual(
      { width: photo.width, height: photo.height },
      { width: size.width, height: size.height },
      `${key}: declared size does not match the file`,
    );
    /* The description is the caller's: VehiclePhoto requires an `alt` prop and every
       page builds it from the record's own year, make and model in the visitor's
       language, so a picture cannot be drawn without one. The record itself carries
       none, which is what keeps an Arabic sentence out of an English page. */
    assert.equal(photo.alt, '', `${key}: the record carries no fixed-language alt`);
  }
});

test('no photograph file sits in the folder unclaimed', () => {
  const claimed = new Set(allVehiclePhotos().map(({ photo }) => path.basename(photo.src)));
  const onDisk = existsSync(photoDir)
    ? readdirSync(photoDir).filter((f) => f.endsWith('.jpg'))
    : [];
  const orphans = onDisk.filter((f) => !claimed.has(f));
  assert.deepEqual(orphans, [], `files no car claims: ${orphans.join(', ')}`);
});

test('the lookup folds case and spacing, and never guesses', () => {
  assert.equal(vehiclePhoto({ make: 'toyota', model: 'gr86', year: 2022 }, state), null);
  assert.equal(vehiclePhoto({ make: ' Toyota ', model: 'GR86', year: 2022 }, state), null);
  assert.equal(vehiclePhoto({ make: 'Toyota', model: 'Supra', year: 2022 }, state), null);
  assert.equal(vehiclePhoto(null, state), null);
});

test('a page with no display state shows nothing', () => {
  /* Order 027: the page reads the database, and a build with no database fails
     closed. The hero the owner approved is not shown by a missing read. */
  assert.equal(isDisplayed({}, 'img-home-hero-render-v7'), false);
  assert.equal(isDisplayed(undefined, 'studio-stage-hero'), false);
  assert.equal(vehiclePhoto({ make: 'Toyota', model: 'Supra', year: 2022 }, {}), null);
});

test('no AI-generated picture is left in the repository', () => {
  /* Order 058 WP59, owner decision 2026-12-16. The files were deleted, not just
     withheld: a generated picture of a real car may not be stored at all. The
     record stays, archived and not displayed, so the decision is auditable. */
  const aiDir = path.join(webRoot, 'public/images/vehicles/ai');
  assert.equal(existsSync(aiDir), false, 'the AI render directory is back');
  const record = registry.assets.find((a) => a.id === 'img-vehicle-ai-renders');
  assert.ok(record, 'the AI render record stays in the registry');
  assert.equal(record.display_status, 'not_displayed');
  assert.equal(record.status, 'archived');
});

test('only the seven licence families open the gate', () => {
  assert.equal(licenceFamily('CC0'), 'CC0');
  assert.equal(licenceFamily('CC0-1.0'), 'CC0');
  assert.equal(licenceFamily('CC-BY'), 'CC-BY');
  assert.equal(licenceFamily('CC-BY-4.0'), 'CC-BY');
  assert.equal(licenceFamily('Pexels License'), 'Pexels License');
  assert.equal(licenceFamily('Unsplash License'), 'Unsplash License');
  assert.equal(licenceFamily('CC-BY-SA-4.0'), null);
  assert.equal(licenceFamily('CC-BY-NC-4.0'), null);
  assert.equal(licenceFamily('OWNER-GENERATED'), 'OWNER-GENERATED');
  assert.equal(licenceFamily('PROJECT-GENERATED'), 'PROJECT-GENERATED');
  /* The database writes licence types in snake_case (`project_generated`,
     `owner_generated`), the registry writes them in capitals. Order 027 made
     them one family, because a row that cannot be read as its own licence could
     never be displayed from the database. */
  assert.equal(licenceFamily('project_generated'), 'PROJECT-GENERATED');
  assert.equal(licenceFamily('owner_generated'), 'OWNER-GENERATED');
  assert.equal(licenceFamily('public-domain'), 'PUBLIC-DOMAIN');
  assert.equal(licenceFamily('cc_by_sa_4_0'), null);
  assert.equal(licenceFamily('UNKNOWN'), null);
  assert.equal(licenceFamily(null), null);
});

test("a missing file never resolves to another car's picture", async () => {
  /* `car-photos.ts` reads the files beside the app (`process.cwd()/public/cars`),
     which is how Next runs it, so the test asks from the same place. */
  const cwd = process.cwd();
  process.chdir(webRoot);
  try {
    const { photoFile } = await import('../src/lib/car-photos.ts');
    const onDisk = readdirSync(path.join(webRoot, 'public/cars')).filter((f) =>
      f.startsWith('image-'),
    );
    /* This branch may carry the code without the delivery; the checks below are
       about the delivery, so they run when it is there. */
    if (onDisk.length === 0) return;
    /* The key names the file, and the file is there. */
    assert.equal(photoFile(`/cars/${onDisk[0]}`), onDisk[0]);
    /* Every owner key shares the stem `image`. A key whose own file is missing
       must not answer with the first `image-*.jpg` in alphabetical order, which is
       a different car; it answers with nothing and the card draws its placeholder. */
    assert.equal(photoFile('/cars/image-00000000.jpg'), null);
    assert.equal(photoFile('/cars/image-ffffffff.jpg'), null);
    /* A key without the suffix still resolves to its one file with it. */
    assert.equal(
      photoFile('/downloads/car-audi-a6-sedan-2026-de.jpg'),
      'car-audi-a6-sedan-2026-de-860a703c.jpg',
    );
    /* Nothing is invented for a row that names no picture. */
    assert.equal(photoFile(null), null);
    assert.equal(photoFile(''), null);
  } finally {
    process.chdir(cwd);
  }
});

/* ------------------------------------------------------------------------- */
/* A catalogue picture answers to its own record (META-008 BR02 (d))          */
/*                                                                            */
/* The folder holds two records that are not interchangeable, and one of them */
/* is withheld. The gate is per file: a card asks the file's own record, so a */
/* withheld illustration cannot be shown under the owner's record.            */
/* ------------------------------------------------------------------------- */

const carAssets = JSON.parse(
  readFileSync(path.join(webRoot, 'src/data/car-image-assets.json'), 'utf8'),
);

test('every catalogue picture file is mapped to the record that lists it', () => {
  const onDisk = readdirSync(path.join(webRoot, 'public/cars')).filter((f) =>
    /\.(jpe?g|png|webp|avif)$/i.test(f),
  );
  assert.equal(onDisk.length, 253, 'pictures in apps/web/public/cars');
  for (const file of onDisk) assert.ok(carAssets.files[file], `${file}: no record lists it`);
  assert.equal(Object.keys(carAssets.files).length, onDisk.length, 'the map has stray entries');

  /* And the map says what the licence tables say, entry for entry. */
  const images = JSON.parse(readFileSync(path.join(repoRoot, 'docs/licenses/images.json'), 'utf8'));
  const listed = new Map();
  for (const a of images.assets) {
    for (const p of a.files ?? []) {
      /* Only the files that sit directly in the folder: the derivatives record lists
         cars/840/... and cars/1680/... copies, which are served by the same record as
         their source and are not a card's own key. */
      if (!p.startsWith('apps/web/public/cars/')) continue;
      const rest = p.slice('apps/web/public/cars/'.length);
      if (rest.includes('/')) continue;
      listed.set(rest, a.id);
    }
  }
  assert.equal(listed.size, onDisk.length, 'the tables list a different number of files');
  for (const [file, id] of listed) assert.equal(carAssets.files[file], id, `${file}: record`);
});

test('the 54 illustrations of the earlier pass are refused under their own record', () => {
  const generated = Object.entries(carAssets.files).filter(
    ([, id]) => id === 'cars-pass-images-project-renders',
  );
  assert.equal(generated.length, 54);
  for (const [file] of generated) {
    assert.equal(assetIdForFile(file), 'cars-pass-images-project-renders');
    assert.equal(carPhoto(`/cars/${file}`, state), null, `${file}: a withheld picture was shown`);
  }
});

test("the owner's 199 pictures answer to the owner's record, and show under it", () => {
  const owner = Object.entries(carAssets.files).filter(([, id]) => id === 'cars-pass-images');
  assert.equal(owner.length, 199);
  for (const [file] of owner) assert.equal(assetIdForFile(file), 'cars-pass-images');

  const shown = carPhoto('/cars/image-00dc7a49.jpg', state);
  assert.ok(shown, 'an owner picture is displayed under its own record');
  assert.equal(shown.src, '/cars/840/image-00dc7a49.jpg');
  assert.equal(carPhoto('/cars/image-00dc7a49.jpg', {}), null, 'no state, no picture');
});

test('a file with no record, or a key with no file, shows nothing', () => {
  assert.equal(assetIdForFile('not-recorded.jpg'), null);
  assert.equal(carPhoto('/cars/not-recorded.jpg', state), null);
  assert.equal(carPhoto(null, state), null);
});
