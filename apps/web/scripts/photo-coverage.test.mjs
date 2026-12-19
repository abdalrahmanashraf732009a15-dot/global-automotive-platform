/**
 * Every car in the catalogue has a photograph, and every photograph is a real file.
 *
 * This is the guard for the bug the owner found in the design PDF: cards that
 * showed an empty rectangle where a car should be. The photograph map used to be
 * keyed by the vehicle's row id, and the database mints those with
 * gen_random_uuid(), so a reseed changed every id and every lookup missed. The
 * map is keyed by make, model and model year now, and this test fails the suite
 * when a car in the seed data has no photograph, when a photograph points at a
 * file that is not on disk, when the declared size is not the file's own size, or
 * when a file sits in the folder that no car claims.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { vehiclePhoto, allVehiclePhotos } from '../src/lib/vehicle-photos.ts';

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

test('every car in the seed data resolves to a photograph', () => {
  const missing = seed.vehicles
    .filter((v) => !vehiclePhoto({ make: v.brand.name, model: v.model.name, year: v.modelYear }))
    .map((v) => `${v.brand.name} ${v.model.name} ${v.modelYear}`);
  assert.deepEqual(missing, [], `cars without a photograph: ${missing.join(', ')}`);
});

test('every photograph is a file on disk at its declared size', () => {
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

test('every photograph carries the variants its srcset names, at the width it claims', () => {
  const variantDir = path.join(photoDir, 'w');
  const claimed = new Set();
  for (const { key, photo } of allVehiclePhotos()) {
    assert.ok(photo.variants, `${key}: photograph has no variants`);
    for (const [format, srcset] of Object.entries(photo.variants)) {
      for (const part of srcset.split(',').map((s) => s.trim())) {
        const [url, descriptor] = part.split(/\s+/);
        const file = path.join(webRoot, 'public', url);
        assert.ok(
          statSync(file, { throwIfNoEntry: false }),
          `${key}: ${format} names ${url}, which is not on disk`,
        );
        claimed.add(path.basename(url));
        /* The descriptor is the width the browser will assume. A file that is not
           that wide would be picked for a slot it does not fit. */
        if (descriptor && descriptor.endsWith('w') && url.endsWith('.jpg')) {
          const size = jpegSize(file);
          assert.ok(size, `${key}: ${url} is not a readable JPEG`);
          assert.equal(
            size.width,
            Number(descriptor.slice(0, -1)),
            `${key}: ${url} is not the width its srcset claims`,
          );
        }
      }
    }
  }
  const orphans = readdirSync(variantDir).filter((f) => !claimed.has(f));
  assert.deepEqual(orphans, [], `variants no photograph claims: ${orphans.join(', ')}`);
});

test('the lookup folds case and spacing, and never guesses', () => {
  assert.ok(vehiclePhoto({ make: 'toyota', model: 'gr86', year: 2022 }));
  assert.ok(vehiclePhoto({ make: ' Toyota ', model: 'GR86', year: 2022 }));
  assert.equal(vehiclePhoto({ make: 'Toyota', model: 'Supra', year: 2022 }), null);
  assert.equal(vehiclePhoto({ make: 'Toyota', model: 'GR86', year: 1999 }), null);
  assert.equal(vehiclePhoto(null), null);
});
