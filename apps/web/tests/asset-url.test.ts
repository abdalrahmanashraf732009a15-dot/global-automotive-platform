/**
 * Where the studio fetches a model file from (order 083, item 2).
 *
 * The manifest is generated from the catalogue, and a catalogue row may carry an
 * absolute location for its GLB: the generator writes that into `file`
 * (gen-asset-manifest.mjs:187). `assetUrl` used to treat every `file` as relative
 * and prefix it with `/models/`, which produced `/models/https://…` and answered
 * 404 on the app's own origin - the request the studio made for a catalogue
 * model's high LOD on WebKit.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/asset-url.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assetUrl } from '../src/lib/asset-manifest.ts';

test('an absolute file is already the url', () => {
  const url = 'https://huggingface.co/datasets/x/resolve/main/models/y.high.glb';
  assert.equal(assetUrl({ file: url }), url);
  assert.equal(assetUrl({ file: url }, { baseUrl: 'https://cdn.example/models' }), url);
});

test('a relative file resolves under /models/', () => {
  assert.equal(assetUrl({ file: 'coupe.high.glb' }), '/models/coupe.high.glb');
  assert.equal(assetUrl('coupe.high.glb'), '/models/coupe.high.glb');
});
