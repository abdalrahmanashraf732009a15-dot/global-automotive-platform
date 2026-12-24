// The studio's design model (WP46): the feature table and the link format.
//
// These are the two things a panel and a report both read, so they are pinned here:
// a feature that silently changes state, or a link that decodes into a different car
// than it encoded, is a defect a browser test would only catch by accident.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BODY_PAINTS,
  EXPOSURE_MAX,
  EXPOSURE_MIN,
  FACTORY_DESIGN,
  STUDIO_FEATURES,
  clampExposure,
  decodeDesign,
  designQuery,
  diffDesigns,
  encodeDesign,
  featuresByState,
  isFactoryDesign,
} from '../src/lib/3d/studio-config.ts';

test('the studio ships twenty features, each with its own id', () => {
  assert.equal(STUDIO_FEATURES.length, 20);
  assert.equal(new Set(STUDIO_FEATURES.map((f) => f.id)).size, 20);
});

test('every feature names a message key in the studioBuild namespace', () => {
  for (const feature of STUDIO_FEATURES) {
    assert.match(feature.labelKey, /^studioBuild\./);
  }
});

test('a blocked feature says what it needs, and a live one need not', () => {
  const blocked = featuresByState('blocked');
  assert.equal(blocked.length, 6);
  for (const feature of blocked) {
    assert.ok(feature.requiresKey, `${feature.id} is blocked without saying what it needs`);
  }
  const live = featuresByState('live');
  assert.equal(live.length, 14);
});

test('the six categories the project cannot render are the ones marked blocked', () => {
  const blocked = featuresByState('blocked').map((f) => f.id);
  assert.deepEqual(blocked.sort(), [
    'bodyKits',
    'bumpers',
    'grille',
    'seatsTrim',
    'spoiler',
    'tyres',
  ]);
});

test('a design survives the link it is shared with', () => {
  const design = {
    ...FACTORY_DESIGN,
    model: 'suv',
    paint: 4,
    wheels: 'spoke',
    env: 'outdoor',
    exposure: 1.25,
    interiorColour: 'sand',
    camera: 'interior_driver',
  };
  assert.deepEqual(decodeDesign(encodeDesign(design)), design);
});

test('the same design always encodes to the same token', () => {
  assert.equal(encodeDesign(FACTORY_DESIGN), encodeDesign({ ...FACTORY_DESIGN }));
  assert.equal(encodeDesign(FACTORY_DESIGN), 'v1.mcoupe.p0.woriginal.estudio.x100.inone.c360');
});

test('a link that was edited, truncated or invented opens nothing', () => {
  const good = encodeDesign(FACTORY_DESIGN);
  assert.equal(decodeDesign(null), null);
  assert.equal(decodeDesign(''), null);
  assert.equal(decodeDesign('not-a-design'), null);
  assert.equal(decodeDesign(good.split('.').slice(0, 6).join('.')), null);
  assert.equal(decodeDesign(good.replace('mcoupe', 'mnothing')), null);
  assert.equal(decodeDesign(good.replace('p0', 'p99')), null);
  const withAero = encodeDesign({ ...FACTORY_DESIGN, wheels: 'aero' });
  assert.equal(decodeDesign(withAero.replace('waero', 'wspinner')), null);
  assert.equal(decodeDesign(good.replace('inone', 'irainbow')), null);
  assert.equal(decodeDesign(good.replace('c360', 'cmoon')), null);
  assert.equal(decodeDesign(good.replace('v1', 'v2')), null);
});

test('an out-of-range exposure is clamped rather than accepted', () => {
  assert.equal(clampExposure(9), EXPOSURE_MAX);
  assert.equal(clampExposure(0), EXPOSURE_MIN);
  assert.equal(clampExposure(Number.NaN), FACTORY_DESIGN.exposure);
  assert.equal(clampExposure(1.234), 1.23);
});

test('a paint index outside the shipped table is not a design', () => {
  const tooHigh = encodeDesign(FACTORY_DESIGN).replace('p0', `p${BODY_PAINTS.length}`);
  assert.equal(decodeDesign(tooHigh), null);
});

test('the factory car differs from itself in nothing', () => {
  assert.equal(isFactoryDesign(FACTORY_DESIGN), true);
  assert.deepEqual(diffDesigns(FACTORY_DESIGN, FACTORY_DESIGN), []);
});

test('the compare panel names exactly the fields the renderer changed', () => {
  const modified = { ...FACTORY_DESIGN, paint: 2, wheels: 'aero', exposure: 1.3 };
  const changes = diffDesigns(FACTORY_DESIGN, modified);
  assert.deepEqual(
    changes.map((c) => c.field),
    ['paint', 'wheels', 'exposure'],
  );
  assert.equal(changes[0].from, 'red');
  assert.equal(changes[0].to, 'yellow');
  for (const change of changes) assert.match(change.labelKey, /^studioBuild\.fields\./);
});

test('the share query carries the token and nothing else', () => {
  assert.equal(designQuery(FACTORY_DESIGN), `d=${encodeDesign(FACTORY_DESIGN)}`);
});
