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
import { readFileSync, readdirSync, statSync } from 'node:fs';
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
const { isDisplayed, licenceFamily } = await import('../src/lib/image-display.ts');
const registry = JSON.parse(
  readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/data/image-display.json'),
    'utf8',
  ),
);

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.join(here, '..');
const repoRoot = path.join(webRoot, '..', '..');
const seed = JSON.parse(
  readFileSync(path.join(repoRoot, 'packages/db/seed/vehicles.json'), 'utf8'),
);
const photoDir = path.join(webRoot, 'public/images/vehicles/ai');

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
     third-party picture is withheld until a licence of the four is recorded. */
  const expected = [
    'img-home-hero-render-v7',
    'img-vehicle-ai-renders',
    'studio-stage-hero',
    'studio-wheel-images',
  ].sort();
  assert.deepEqual(
    displayed.map((a) => a.id).sort(),
    expected,
    'the displayed set changed: a picture was added or removed without its record',
  );
  assert.equal(
    isDisplayed('cars-pass-images'),
    false,
    'the catalogue pictures have no recorded source',
  );
});

test('every car in the seed data still resolves through the project-generated record', () => {
  /* The five seed cars are the ones with a project-generated render, so they keep
     their picture; a car outside that record gets nothing. */
  const missing = seed.vehicles
    .filter((v) => !vehiclePhoto({ make: v.brand.name, model: v.model.name, year: v.modelYear }))
    .map((v) => `${v.brand.name} ${v.model.name} ${v.modelYear}`);
  assert.deepEqual(missing, [], `cars without a photograph: ${missing.join(', ')}`);
  assert.equal(
    isDisplayed('img-vehicle-ai-renders'),
    true,
    'the five renders are project-generated',
  );
  assert.equal(
    isDisplayed('cars-pass-images'),
    false,
    'the 54 catalogue pictures have no recorded source',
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
    assert.ok(photo.alt.trim().length > 0, `${key}: photograph has no description`);
  }
});

test('no photograph file sits in the folder unclaimed', () => {
  const claimed = new Set(allVehiclePhotos().map(({ photo }) => path.basename(photo.src)));
  const onDisk = readdirSync(photoDir).filter((f) => f.endsWith('.jpg'));
  const orphans = onDisk.filter((f) => !claimed.has(f));
  assert.deepEqual(orphans, [], `files no car claims: ${orphans.join(', ')}`);
});

test('the lookup folds case and spacing, and never guesses', () => {
  assert.ok(vehiclePhoto({ make: 'toyota', model: 'gr86', year: 2022 }));
  assert.ok(vehiclePhoto({ make: ' Toyota ', model: 'GR86', year: 2022 }));
  assert.equal(vehiclePhoto({ make: 'Toyota', model: 'Supra', year: 2022 }), null);
  assert.equal(vehiclePhoto({ make: 'Toyota', model: 'GR86', year: 1999 }), null);
  assert.equal(vehiclePhoto(null), null);
});

test('only the four licence families open the gate', () => {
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
  assert.equal(licenceFamily('project_generated'), null);
  assert.equal(licenceFamily('UNKNOWN'), null);
  assert.equal(licenceFamily(null), null);
});
