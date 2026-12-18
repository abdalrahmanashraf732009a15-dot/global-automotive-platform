// Both directions of the asset-manifest drift check, driven directly.
// Run with: node --test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { manifestDrift, roleOf } from './asset-manifest-lib.mjs';

const lod = (level, bytes = 1000, triangles = 500) => ({ level, bytes, triangles });

test('an in-sync manifest has no drift', () => {
  const assets = [
    { id: 'coupe', kind: 'vehicle', lods: [lod(2), lod(1)] },
    { id: 'wheel', kind: 'part', bytes: 10, triangles: 5 },
  ];
  assert.deepEqual(manifestDrift(assets, structuredClone(assets)), []);
});

test('a GLB on disk that no manifest entry describes is drift', () => {
  const disk = [{ id: 'coupe', kind: 'vehicle', lods: [lod(2), lod(1)] }];
  const committed = [{ id: 'coupe', kind: 'vehicle', lods: [lod(2)] }];
  const problems = manifestDrift(disk, committed);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^unregistered file: coupe@1 /);
});

test('a manifest entry whose GLB is gone is drift', () => {
  const disk = [{ id: 'coupe', kind: 'vehicle', lods: [lod(2)] }];
  const committed = [
    { id: 'coupe', kind: 'vehicle', lods: [lod(2)] },
    { id: 'suv', kind: 'vehicle', lods: [lod(0)] },
  ];
  const problems = manifestDrift(disk, committed);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^missing file: the manifest registers suv@0 /);
});

test('an entry that describes a different file is drift', () => {
  const disk = [{ id: 'coupe', kind: 'vehicle', lods: [lod(2, 2048, 900)] }];
  const committed = [{ id: 'coupe', kind: 'vehicle', lods: [lod(2, 1024, 900)] }];
  const problems = manifestDrift(disk, committed);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^stale entry: coupe@2 is 2048 bytes on disk, 1024 in the manifest/);
});

/* Order 083, item 5: the classifier has to know the names the exporters actually use. */
test('every name an exporter uses for the interior is interior', () => {
  const interior = [
    'interior',
    'interior_shell',
    'Int_',
    'Int-Cabin',
    'Int.Dash',
    'Seat_Front_L',
    'Seat_',
    'COCKPIT_01',
    'Cockpit',
    'Dashboard',
    'MI_Dashboard',
    'steeringwheel',
    'Steering_Wheel',
    /* The two the catalogue owner found still slipping through (18 Dec 2026): a dashboard
       in the middle of the name with a digit on its tail, and an int token followed by a
       number instead of a separator. */
    'MI_Dashboard1_0',
    'jeep-wrangler--gen3_MI_Dashboard1_0',
    'toyota-corolla-ae92--iconic_int1_0',
    'toyota-corolla-ae92--iconic_int2_0',
  ];
  for (const name of interior) {
    assert.equal(roleOf(name), 'interior', `${name} must be interior`);
  }
});

test('the two nodes the catalogue owner reported are interior, named one by one', () => {
  /* jeep-wrangler--gen3: the dashboard is in the middle of the name and a digit follows it. */
  assert.equal(roleOf('MI_Dashboard1_0'), 'interior');
  /* toyota-corolla-ae92--iconic: the int token is followed by a number, not a separator. */
  assert.equal(roleOf('toyota-corolla-ae92--iconic_int1_0'), 'interior');
  assert.equal(roleOf('toyota-corolla-ae92--iconic_int2_0'), 'interior');
});

test('the part wins over the place: interior glass is glass, a wheel interior is a wheel', () => {
  assert.equal(roleOf('glass_interior'), 'glass');
  assert.equal(roleOf('wheel_interior'), 'wheel');
  assert.equal(roleOf('body_interior'), 'body');
  assert.equal(roleOf('body'), 'body');
  assert.equal(roleOf('shadow_plane'), 'shadow');
  assert.equal(roleOf('random_mesh'), 'other');
});

test('studioTier follows the node roles, so a model cannot claim an interior', () => {
  const manifest = JSON.parse(
    readFileSync(new URL('../public/models/asset_manifest.json', import.meta.url), 'utf8'),
  );
  for (const asset of manifest.assets) {
    const full = (asset.lods ?? []).some((lod) =>
      (lod.nodes ?? []).some((node) => node.role === 'interior'),
    );
    assert.equal(asset.studioTier, full ? 'full' : 'exterior', `${asset.id} must match its nodes`);
  }
  assert.ok(manifest.assets.some((asset) => asset.studioTier === 'full'));
  assert.ok(manifest.assets.some((asset) => asset.studioTier === 'exterior'));
});
