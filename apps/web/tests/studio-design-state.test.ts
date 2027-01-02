import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  decodeDesign,
  emptyDesign,
  encodeDesign,
  parseSavedDesigns,
  removeSavedDesign,
  sanitizeDesign,
} from '../src/lib/3d/studio-design-state.ts';
import { STUDIO_CATEGORIES, STUDIO_DEFAULTS } from '../src/lib/3d/studio-approved-catalog.ts';
import {
  MAX_PARSED_SAVED_DESIGNS,
  MAX_SAVED_DESIGNS,
  MAX_SAVED_RAW_CHARS,
  MAX_SNAPSHOT_DATA_URL_CHARS,
  MAX_SNAPSHOT_EDGE,
  MAX_SNAPSHOT_PIXELS,
  isSnapshotDataUrlWithinCap,
  isSnapshotSizeWithinCap,
  nextDockIndex,
  nextTrapIndex,
  planSavedDesigns,
  snapshotPixelRatio,
} from '../src/lib/3d/studio-limits.ts';

test('share token round-trips selections and per-category custom colours', () => {
  const design = emptyDesign();
  design.selections.paint = 'paint-13';
  design.customColors = { paint: '#112233', interior: '#445566' };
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

test('interior, seats and lighting options each draw a distinct visual', () => {
  /* The cabin stage draws these categories from colour (+ intensity for
     lighting) only, so a repeated colour/value pair is a dead button:
     interior-1/9/17 and lighting-1/6 used to render identically. */
  for (const id of ['interior', 'seats', 'lighting']) {
    const cat = STUDIO_CATEGORIES.find((c) => c.id === id);
    assert.ok(cat, id);
    const fingerprints = cat.options.map((o) => `${o.color ?? ''}/${o.value ?? ''}`);
    assert.equal(new Set(fingerprints).size, fingerprints.length, id);
  }
});

test('snapshot ratio keeps the render ratio on a normal stage, caps a huge one', () => {
  assert.equal(snapshotPixelRatio(1440, 900, 2), 2);
  assert.equal(snapshotPixelRatio(390, 844, 2), 2);
  /* Requested ratio is itself capped, and a broken stage size falls back. */
  assert.equal(snapshotPixelRatio(800, 600, 4), 2);
  assert.equal(snapshotPixelRatio(0, 0, 2), 2);
  /* 3840 CSS px wide at ratio 2 would export 7680px; the edge cap holds. */
  const wide = snapshotPixelRatio(3840, 1080, 2);
  assert.ok(3840 * wide <= MAX_SNAPSHOT_EDGE);
  /* A tall stage is bound by total pixels, not just the long edge. */
  const tall = snapshotPixelRatio(2000, 2000, 2);
  assert.ok(2000 * tall * (2000 * tall) <= MAX_SNAPSHOT_PIXELS + 1);
  assert.ok(tall < 2);
});

test('snapshot size and data-url caps accept the boundary, refuse past it', () => {
  assert.equal(isSnapshotSizeWithinCap(3840, 2160), true);
  assert.equal(isSnapshotSizeWithinCap(3841, 100), false);
  assert.equal(isSnapshotSizeWithinCap(3000, 3000), false);
  assert.equal(isSnapshotSizeWithinCap(0, 100), false);
  assert.equal(isSnapshotDataUrlWithinCap('x'.repeat(MAX_SNAPSHOT_DATA_URL_CHARS)), true);
  assert.equal(isSnapshotDataUrlWithinCap('x'.repeat(MAX_SNAPSHOT_DATA_URL_CHARS + 1)), false);
  assert.equal(isSnapshotDataUrlWithinCap(''), false);
});

test('saving prepends under the cap and refuses at it without evicting', () => {
  const entry = { model: 'coupe', savedAt: 1, design: emptyDesign() };
  const under = planSavedDesigns([entry], { ...entry, savedAt: 2 });
  assert.equal(under.ok, true);
  if (under.ok) {
    assert.equal(under.list.length, 2);
    assert.equal(under.list[0].savedAt, 2);
    assert.equal(JSON.parse(under.serialized).length, 2);
  }
  const full = Array.from({ length: MAX_SAVED_DESIGNS }, (_, i) => ({ ...entry, savedAt: i }));
  assert.deepEqual(planSavedDesigns(full, entry), { ok: false, reason: 'count' });
  /* A pre-cap list longer than the cap is refused too, never trimmed. */
  assert.deepEqual(planSavedDesigns([...full, entry], entry), { ok: false, reason: 'count' });
  const bloated = [{ model: 'x'.repeat(200_000), savedAt: 1, design: emptyDesign() }];
  assert.deepEqual(planSavedDesigns(bloated, entry), { ok: false, reason: 'size' });
});

test('saved-design parsing is bounded in raw size and entry count', () => {
  assert.deepEqual(parseSavedDesigns('x'.repeat(MAX_SAVED_RAW_CHARS + 1)), []);
  const many = JSON.stringify(
    Array.from({ length: MAX_PARSED_SAVED_DESIGNS + 50 }, (_, i) => ({
      model: 'coupe',
      savedAt: i,
      design: {},
    })),
  );
  const parsed = parseSavedDesigns(many);
  assert.equal(parsed.length, MAX_PARSED_SAVED_DESIGNS);
  /* Newest survive the bound. */
  assert.equal(parsed[0].savedAt, MAX_PARSED_SAVED_DESIGNS + 49);
});

test('dialog focus trap wraps both ways and re-enters when focus is outside', () => {
  assert.equal(nextTrapIndex(0, 3, false), 1);
  assert.equal(nextTrapIndex(2, 3, false), 0);
  assert.equal(nextTrapIndex(0, 3, true), 2);
  assert.equal(nextTrapIndex(2, 3, true), 1);
  /* Focus lost (deleted element / clicked backdrop area): Tab enters at
     the first element, Shift+Tab at the last, never escapes the dialog. */
  assert.equal(nextTrapIndex(-1, 3, false), 0);
  assert.equal(nextTrapIndex(-1, 3, true), 2);
  assert.equal(nextTrapIndex(9, 3, false), 0);
  assert.equal(nextTrapIndex(0, 1, false), 0);
  assert.equal(nextTrapIndex(0, 0, false), null);
});

test('deleting a saved design removes one content match from a fresh list', () => {
  const entry = { model: 'coupe', savedAt: 5, design: emptyDesign() };
  const newer = { model: 'suv', savedAt: 9, design: emptyDesign() };
  /* A stale tab deletes `entry`; what another tab saved since survives. */
  assert.deepEqual(removeSavedDesign([newer, entry], entry), [newer]);
  /* Identical twins: exactly one copy goes. */
  assert.deepEqual(removeSavedDesign([entry, { ...entry }], entry), [{ ...entry }]);
  /* Missing entry changes nothing. */
  assert.deepEqual(removeSavedDesign([newer], entry), [newer]);
});

test('a design token decoding to non-object JSON is an invalid link, not defaults', () => {
  for (const raw of ['123', '"x"', '[]', 'null', 'true']) {
    const token = btoa(encodeURIComponent(raw));
    assert.equal(decodeDesign(token), null, raw);
  }
  /* An object token still opens (legacy bare selections included). */
  const ok = btoa(encodeURIComponent(JSON.stringify({ paint: 'paint-2' })));
  assert.equal(decodeDesign(ok)?.selections.paint, 'paint-2');
});

test('dock roving index: RTL-aware arrows, Home/End, wrap, foreign keys ignored', () => {
  assert.equal(nextDockIndex(0, 16, 'ArrowRight', false), 1);
  assert.equal(nextDockIndex(0, 16, 'ArrowLeft', false), 15);
  /* RTL row runs right-to-left: ArrowLeft is visually next. */
  assert.equal(nextDockIndex(0, 16, 'ArrowLeft', true), 1);
  assert.equal(nextDockIndex(0, 16, 'ArrowRight', true), 15);
  assert.equal(nextDockIndex(7, 16, 'Home', true), 0);
  assert.equal(nextDockIndex(7, 16, 'End', false), 15);
  assert.equal(nextDockIndex(7, 16, 'Tab', false), null);
  assert.equal(nextDockIndex(7, 16, 'Enter', true), null);
  assert.equal(nextDockIndex(0, 0, 'ArrowRight', false), null);
});

test('unavailable categories normalise to defaults in sanitize', () => {
  const design = sanitizeDesign({
    selections: {
      spoiler: 'spoiler-4',
      mirrors: 'mirror-6',
      roof: 'roof-2',
      seats: 'seats-3',
      paint: 'paint-13',
    },
    customColors: { seats: '#778899' },
  });
  for (const id of ['spoiler', 'mirrors', 'roof', 'seats']) {
    assert.equal(design.selections[id], STUDIO_DEFAULTS[id], id);
  }
  assert.equal(design.selections.paint, 'paint-13');
  assert.deepEqual(design.customColors, {});
});
