// The interior verdict, driven from geometry rather than node names.
// Run with: node --test
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { classify, inspect } from '../../../tools/3d/inspect-glb.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const model = (name) => join(here, '../../../apps/web/public/models', name);

/** A primitive whose box is the whole vehicle: the shell. */
const shell = {
  nodeName: 'Object_1',
  meshName: 'Object_1',
  hasBounds: true,
  box: { min: [0, 0, 0], max: [4, 1.5, 2] },
  triangles: 9000,
};
/** A primitive wholly inside the cabin volume. */
const cabinPart = (triangles = 500) => ({
  nodeName: 'Object_7',
  meshName: 'Object_7',
  hasBounds: true,
  box: { min: [1.6, 0.6, 0.4], max: [2.4, 1.2, 1.6] },
  triangles,
});

test('two primitives inside the cabin volume are an interior, whatever they are called', () => {
  const r = classify([shell, cabinPart(120), cabinPart(120)]);
  assert.equal(r.interior, 'present');
  assert.equal(r.evidence.cabinPrimitives, 2);
});

test('one primitive inside the cabin with real geometry is an interior', () => {
  const r = classify([shell, cabinPart(900)]);
  assert.equal(r.interior, 'present');
});

test('a stray face inside the cabin is not an interior', () => {
  const r = classify([shell, cabinPart(6)]);
  assert.equal(r.interior, 'absent');
});

test('a shell with nothing in the cabin volume is absent, not unverifiable', () => {
  const wheel = {
    nodeName: 'Object_3',
    meshName: 'Object_3',
    hasBounds: true,
    box: { min: [0.2, 0, 0], max: [1.1, 0.6, 2] },
    triangles: 2000,
  };
  const r = classify([shell, wheel]);
  assert.equal(r.interior, 'absent');
});

test('a single merged primitive cannot answer the question', () => {
  const r = classify([shell]);
  assert.equal(r.interior, 'unverifiable');
  assert.match(r.reason, /merged shell|single primitive/);
});

test('primitives without POSITION bounds cannot answer it either', () => {
  const r = classify([{ ...shell, hasBounds: false, box: null }, cabinPart(900)]);
  assert.equal(r.interior, 'unverifiable');
  assert.match(r.reason, /no POSITION bounds/);
});

test('an empty file is unverifiable, never absent', () => {
  const r = classify([]);
  assert.equal(r.interior, 'unverifiable');
});

test('the coupe carries an interior and the suv does not, read from the files themselves', () => {
  const coupe = inspect(model('coupe.high.glb'));
  assert.equal(coupe.interior, 'present');
  assert.ok(coupe.evidence.cabinTriangles > 400);

  const suv = inspect(model('suv.high.glb'));
  assert.equal(suv.interior, 'absent');
});

test('a file that is not a GLB is reported, not thrown', () => {
  assert.throws(() => inspect(join(here, 'asset-manifest.test.mjs')), /not a GLB|shorter/);
});
