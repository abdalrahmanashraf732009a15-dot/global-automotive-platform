import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  decodeDesign,
  emptyDesign,
  encodeDesign,
  parseSavedDesigns,
  sanitizeDesign,
} from '../src/lib/3d/studio-design-state.ts';
import { STUDIO_DEFAULTS } from '../src/lib/3d/studio-approved-catalog.ts';

test('share token round-trips selections and per-category custom colours', () => {
  const design = emptyDesign();
  design.selections.paint = 'paint-13';
  design.customColors = { paint: '#112233', interior: '#445566', seats: '#778899' };
  assert.deepEqual(decodeDesign(encodeDesign(design)), design);
});

test('legacy bare-selections share token still opens', () => {
  const token = btoa(encodeURIComponent(JSON.stringify({ paint: 'paint-13' })));
  const design = decodeDesign(token);
  assert.equal(design?.selections.paint, 'paint-13');
  assert.deepEqual(design?.customColors, {});
});

test('unknown options, categories and malformed colours are dropped, not counted', () => {
  const design = sanitizeDesign({
    selections: { paint: 'paint-9999', nope: 'x', wheels: 'wheel-2' },
    customColors: { paint: 'red', interior: '#AABBCC', wheels: '#112233' },
  });
  assert.equal(design.selections.paint, STUDIO_DEFAULTS.paint);
  assert.equal(design.selections.wheels, 'wheel-2');
  assert.deepEqual(design.customColors, { interior: '#aabbcc' });
});

test('malformed share token is null so the UI can say so', () => {
  assert.equal(decodeDesign('%%%not-a-token'), null);
});

test('saved designs parse newest-first, legacy customColor maps to paint, junk drops', () => {
  const raw = JSON.stringify([
    { model: 'coupe', selections: {}, customColor: '#112233', savedAt: 1 },
    'junk',
    { model: 'suv', design: { selections: { paint: 'paint-2' }, customColors: {} }, savedAt: 2 },
  ]);
  const saved = parseSavedDesigns(raw);
  assert.equal(saved.length, 2);
  assert.equal(saved[0].model, 'suv');
  assert.equal(saved[1].design.customColors.paint, '#112233');
  assert.deepEqual(parseSavedDesigns('{broken'), []);
  assert.deepEqual(parseSavedDesigns(null), []);
});
