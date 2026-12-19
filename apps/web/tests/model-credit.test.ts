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
const catalogue = JSON.parse(
  readFileSync(new URL('../src/data/catalogue-3d.json', import.meta.url), 'utf8'),
) as { assets: { id: string; kind?: string; make?: string; model?: string }[] };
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

test('a car page shows the credit only when the catalogue agrees on one', (t) => {
  /* The car page is about a make and a model, and the catalogue carries one record per
     generation. This test used to name models ("the catalogue carries a Toyota Camry"),
     which is a fact about one particular catalogue: the gate's set went from 81 rows to
     15, the Camry left, and a licence test failed for a reason that had nothing to do
     with a licence. So the cases are derived from the catalogue on disk: one record per
     car shows its credit, several records that disagree show none. */
  const key = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const cars = new Map<string, { id: string; make: string; model: string }[]>();
  for (const asset of catalogue.assets as {
    id: string;
    kind?: string;
    make?: string;
    model?: string;
  }[]) {
    if (asset.kind !== 'vehicle' || !asset.make || !asset.model) continue;
    const k = key(asset.make) + key(asset.model);
    const list = cars.get(k) ?? [];
    list.push({ id: asset.id, make: asset.make, model: asset.model });
    cars.set(k, list);
  }
  assert.ok(cars.size > 0, 'the catalogue must carry at least one car with a make and a model');

  const single = [...cars.values()].find(
    (list) => list.length === 1 && creditFor(list[0].id) !== null,
  );
  if (single) {
    const credit = creditForCar(single[0].make, single[0].model);
    assert.ok(credit, `${single[0].id}: the catalogue's only record for that car carries a credit`);
    assert.equal(credit.author, creditFor(single[0].id)?.author);
  } else {
    t.diagnostic('every car in the catalogue has more than one record; the single case is skipped');
  }

  const conflicting = [...cars.values()].find((list) => {
    const authors = new Set(
      list.map((a) => creditFor(a.id)?.author).filter((a): a is string => Boolean(a)),
    );
    return authors.size > 1;
  });
  if (conflicting) {
    /* Two generations, two authors: a car page that would have to guess shows nothing. */
    assert.equal(creditForCar(conflicting[0].make, conflicting[0].model), null);
  } else {
    t.diagnostic('no car in the catalogue has two authors; the conflict case is skipped');
  }

  /* And a car the catalogue does not carry shows no credit rather than an old one. */
  assert.equal(creditForCar('Nissan', 'Not in the catalogue'), null);
  assert.equal(creditForCar(null, 'Silverado'), null);
});
