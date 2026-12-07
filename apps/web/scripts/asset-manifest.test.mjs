// Both directions of the asset-manifest drift check, driven directly.
// Run with: node --test
import assert from 'node:assert/strict';
import test from 'node:test';
import { manifestDrift } from './asset-manifest-lib.mjs';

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
