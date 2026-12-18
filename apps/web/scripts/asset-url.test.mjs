// Where a model file is fetched from: manifest url, manifest baseUrl, or the local default.
// Run with: node --test --experimental-strip-types
import assert from 'node:assert/strict';
import test from 'node:test';
import { assetUrl, parseAssetManifest } from '../src/lib/asset-manifest.ts';

const lod = (extra = {}) => ({
  level: 0,
  file: 'coupe.high.glb',
  bytes: 1,
  triangles: 1,
  primitives: 1,
  nodes: [{ name: 'body', role: 'body' }],
  bounds: { min: [0, 0, 0], max: [1, 1, 1], size: [1, 1, 1] },
  anchors: {},
  ...extra,
});

const manifest = (extra = {}) => ({
  schemaVersion: 1,
  units: 'metres',
  coordinateSystem: 'glTF right-handed, Y up, +Z forward',
  assets: [{ id: 'coupe', kind: 'vehicle', lods: [lod()] }],
  ...extra,
});

test('a manifest without a baseUrl keeps the committed local path', () => {
  const m = parseAssetManifest(manifest());
  assert.equal(assetUrl(m.assets[0].lods[0], m), '/models/coupe.high.glb');
});

test('a baseUrl prefixes a relative file, with no doubled slash', () => {
  const m = parseAssetManifest(manifest({ baseUrl: 'https://cdn.example.org/models/' }));
  assert.equal(assetUrl(m.assets[0].lods[0], m), 'https://cdn.example.org/models/coupe.high.glb');
});

test('an absolute entry url wins over the baseUrl', () => {
  const m = parseAssetManifest(
    manifest({
      baseUrl: 'https://cdn.example.org/models/',
      assets: [
        {
          id: 'coupe',
          kind: 'vehicle',
          lods: [lod({ url: 'https://other.example.net/x/coupe.glb' })],
        },
      ],
    }),
  );
  assert.equal(assetUrl(m.assets[0].lods[0], m), 'https://other.example.net/x/coupe.glb');
});

test('a bare file name still resolves under /models/ for old callers', () => {
  assert.equal(assetUrl('wheel-aero.glb'), '/models/wheel-aero.glb');
});

test('sha256 and the licence record survive the parse untouched', () => {
  const licence = { type: 'CC-BY-4.0', url: 'http://creativecommons.org/licenses/by/4.0/' };
  const m = parseAssetManifest(
    manifest({
      assets: [{ id: 'coupe', kind: 'vehicle', lods: [lod({ sha256: 'abc123', licence })] }],
    }),
  );
  assert.equal(m.assets[0].lods[0].sha256, 'abc123');
  assert.deepEqual(m.assets[0].lods[0].licence, licence);
});

test('a relative url is refused, so a typo cannot silently become a local path', () => {
  assert.throws(
    () =>
      parseAssetManifest(
        manifest({
          assets: [{ id: 'coupe', kind: 'vehicle', lods: [lod({ url: 'models/coupe.glb' })] }],
        }),
      ),
    /absolute http/,
  );
});
