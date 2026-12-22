/**
 * The descriptors on a catalogue picture describe the file that is served.
 *
 * A `srcSet` descriptor is a promise to the browser: "this file is 1680 px wide,
 * so it is the right one for a 1680 px slot". The derivatives are written at 840
 * and at 1680 *at most*, and the owner's originals are 1,280 px wide, so the
 * second step is 1,280 px for those pictures and 1,672 px for the older ones. A
 * fixed `1680w` was a promise no file kept, and the intrinsic `width`/`height`
 * described the original while `src` served the 840 derivative.
 *
 * This test reads each file's own header and holds the resolvers to it: every
 * descriptor equals a width the file really has, every offered step is wider than
 * the one before it, and the intrinsic size belongs to the file `src` names.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'node:module';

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

const { carPhoto } = await import('../src/lib/car-photos.ts');

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public');
const CARS = path.join(PUBLIC, 'cars');

/* The display state the page would read from the database, with the catalogue
   pictures allowed: this test is about descriptors, not about the licence gate,
   which photo-coverage.test.mjs holds. */
const displayed = {
  'cars-pass-images': {
    display_status: 'displayed',
    licence: 'OWNER-GENERATED',
    reason: 'OWNER-GENERATED: the owner delivered the files for this catalogue',
    verified_by: 'owner',
    verified_at: '2026-12-22',
  },
};

/** A JPEG's pixel size, read from its own SOF marker. */
function sizeOf(file) {
  const buf = readFileSync(file);
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error(`${file}: no SOF marker`);
}

/** `["/cars/840/x.jpg 840w", "/cars/1680/x.jpg 1280w"]` → [{url, width}] */
function stepsOf(srcSet) {
  return srcSet.split(',').map((step) => {
    const [url, descriptor] = step.trim().split(/\s+/);
    return { url, width: Number(descriptor.replace(/w$/, '')) };
  });
}

test('a catalogue picture names the width its 840 file has', () => {
  const photo = carPhoto('/cars/image-53e82e3c.jpg', displayed);
  assert.ok(photo, 'the picture resolves while its record is displayed');
  assert.equal(photo.width, 840);
  assert.equal(photo.height, sizeOf(path.join(CARS, '840', 'image-53e82e3c.jpg')).height);
});

test('every descriptor equals the width of the file it points at', () => {
  const files = readdirSync(CARS).filter((f) => /^image-[0-9a-f]{8}\.jpg$/.test(f));
  assert.ok(files.length >= 199, `expected the 199 catalogue pictures, found ${files.length}`);
  for (const file of files) {
    const photo = carPhoto(`/cars/${file}`, displayed);
    assert.ok(photo, `${file}: resolves`);
    const steps = stepsOf(photo.srcSet);
    assert.ok(steps.length >= 1, `${file}: at least one step`);
    let previous = 0;
    for (const step of steps) {
      const onDisk = sizeOf(path.join(PUBLIC, step.url.replace(/^\//, '')));
      assert.equal(
        step.width,
        onDisk.width,
        `${file}: ${step.url} is offered as ${step.width}w but is ${onDisk.width} px wide`,
      );
      assert.ok(
        step.width > previous,
        `${file}: ${step.url} is not wider than the step before it`,
      );
      previous = step.width;
    }
    /* The first step is what `src` serves, so the intrinsic size must be its own. */
    const served = sizeOf(path.join(PUBLIC, photo.src.replace(/^\//, '')));
    assert.equal(photo.width, served.width, `${file}: intrinsic width is the served file's`);
    assert.equal(photo.height, served.height, `${file}: intrinsic height is the served file's`);
  }
});

test('no step is offered that the picture does not have', () => {
  /* The older catalogue pictures have 1680 steps up to 1,672 px, the owner's are
     1,280 px: none of them may be described as 1680 px. */
  const files = readdirSync(CARS).filter((f) => /^car-.*\.jpg$/.test(f));
  assert.ok(files.length > 0, 'expected the older catalogue pictures');
  for (const file of files.slice(0, 40)) {
    const photo = carPhoto(`/cars/${file}`, displayed);
    if (!photo) continue;
    for (const step of stepsOf(photo.srcSet)) {
      assert.notEqual(
        step.width,
        1680,
        `${file}: ${step.url} claims 1680 px, which no derivative has`,
      );
    }
  }
});

test('a withheld record yields no picture at all', () => {
  const withheld = {
    'cars-pass-images': { ...displayed['cars-pass-images'], display_status: 'not_displayed' },
  };
  assert.equal(carPhoto('/cars/image-53e82e3c.jpg', withheld), null);
});
