/**
 * The credit beside the model (order 068 §6, 18 Dec 2026).
 *
 * The order is a licence obligation, not decoration: every model the viewer can select must
 * resolve to a credit from the licence register, and the credit must name the author, the
 * licence and a link to the licence text. A model with no register record would be shown
 * uncredited, which is the failure this test exists to catch.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/model-credit.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { creditFor, creditForCar, creditLine } from '../src/lib/model-credit.ts';

const MANIFEST = new URL('../public/models/asset_manifest.json', import.meta.url);
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as {
  assets: { id: string; kind: string }[];
};

/** The ids the viewer offers: every vehicle in the manifest, which is where the select reads. */
const viewerModels = manifest.assets.filter((a) => a.kind === 'vehicle').map((a) => a.id);

test('every model the viewer can select carries a credit from the register', () => {
  assert.ok(viewerModels.length > 0, 'the manifest must list at least one vehicle');
  for (const id of viewerModels) {
    const credit = creditFor(id);
    assert.ok(credit, `${id} has no credit: a model shown without its credit breaks the licence`);
    assert.ok(credit.title.length > 0, `${id} must name the work`);
    assert.ok(credit.author.length > 0, `${id} must name the author`);
    assert.notEqual(credit.licence, 'no licence recorded', `${id} must name a licence`);
    // A third-party model must name a licence the policy allows for 3D; the two test vehicles
    // are the platform's own, and say so.
    assert.match(
      credit.licence,
      /^(CC0-1\.0|CC-BY-4\.0|CC-BY-SA-[234]\.0|PROJECT-GENERATED|OWNER-GENERATED|PUBLIC-DOMAIN)$/,
      `${id}: ${credit.licence} is not a licence the 3D policy allows`,
    );
  }
});

test('the credit links to the licence text and to the author when the register has them', () => {
  const credit = creditFor('coupe');
  assert.ok(credit);
  assert.match(credit.licenceUrl ?? '', /^https?:\/\/creativecommons\.org\//);
  assert.match(credit.authorUrl ?? '', /^https:\/\/sketchfab\.com\//);
});

test('the register and the viewer agree on an id across separators', () => {
  // The register writes test-sport-001; the viewer selects test_sport_001. One model, one credit.
  const withHyphen = creditFor('test-sport-001');
  const withUnderscore = creditFor('test_sport_001');
  assert.ok(withHyphen && withUnderscore);
  assert.equal(withUnderscore.id, withHyphen.id);
  assert.equal(creditLine(withUnderscore), creditLine(withHyphen));
});

test('a model with no register record returns no credit rather than an invented one', () => {
  assert.equal(creditFor('not-a-model-in-the-register'), null);
});

test('a car page shows the credit only when the catalogue agrees on one', () => {
  /* One generation, one author: the car page carries it. */
  const camry = creditForCar('Toyota', 'Camry');
  assert.ok(camry, 'the catalogue carries a Toyota Camry, so its page must show the credit');
  assert.equal(camry.author, 'ItsDiyor');

  /* Order 088 removed the Peugeot 206 from the catalogue (texture share 0.24). A car page for
     a model the catalogue no longer carries shows no credit — it does not keep an old one. */
  assert.equal(creditForCar('Peugeot', '206'), null);

  const macan = creditForCar('Porsche', 'Macan');
  assert.ok(macan, 'a single-generation model keeps its credit');
  assert.equal(macan.author, 'tangwang920');

  /* Two Silverados, three Panameras — more than one author between them. A page that would
     have to guess which model it is showing shows nothing, and the studio (which knows the
     exact id) carries the credit. */
  assert.equal(creditForCar('Chevrolet', 'Silverado'), null);
  assert.equal(creditForCar('Porsche', 'Panamera'), null);

  assert.equal(creditForCar('Nissan', 'Not in the catalogue'), null);
  assert.equal(creditForCar(null, 'Silverado'), null);
});
