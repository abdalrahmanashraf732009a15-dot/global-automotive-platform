/**
 * Model facets keep the brand (import fix §6).
 *
 * `vehicle_models.slug` was unique across the catalogue until 0046, so keying the
 * model facets by the slug alone was safe. It is unique inside its brand now: Renault
 * and Dacia both sell a Duster. Keyed by the slug, the second brand's Duster never
 * entered the map, so it was missing from its own group and two options shared one
 * React key.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/facets.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildFacets, facetsFromApi, modelKey } from '../src/lib/facets.ts';

const car = (over: Partial<Parameters<typeof buildFacets>[0][number]>) => ({
  make: 'Renault',
  makeSlug: 'renault',
  model: 'Duster',
  modelSlug: 'duster',
  year: 2024,
  bodyStyle: 'SUV',
  fuelType: 'Petrol',
  transmissionType: 'manual',
  ...over,
});

test('two brands with one model slug are two facets, each under its own brand', () => {
  const facets = buildFacets([
    car({}),
    car({ make: 'Dacia', makeSlug: 'dacia' }),
    car({ make: 'Dacia', makeSlug: 'dacia', year: 2023 }),
  ]);
  assert.equal(facets.models.length, 2, 'one Duster per brand, not one in total');
  assert.deepEqual(facets.models.map((m) => modelKey(m.makeSlug, m.slug)).sort(), [
    'dacia:duster',
    'renault:duster',
  ]);
  assert.deepEqual(facets.models.map((m) => m.makeName).sort(), ['Dacia', 'Renault']);
});

test('the same model seen on three cars is one facet', () => {
  const facets = buildFacets([car({}), car({ year: 2023 }), car({ year: 2022 })]);
  assert.equal(facets.models.length, 1);
  assert.equal(facets.models[0].slug, 'duster');
});

test('makes, years and the enumerated facets still behave as before', () => {
  const facets = buildFacets([
    car({}),
    car({ make: 'Dacia', makeSlug: 'dacia', year: 2022, bodyStyle: 'Hatchback' }),
  ]);
  assert.deepEqual(
    facets.makes.map((m) => m.slug),
    ['dacia', 'renault'],
  );
  assert.deepEqual(facets.years, [2024, 2022], 'newest first');
  assert.deepEqual(facets.bodies, ['hatchback', 'suv']);
  assert.deepEqual(facets.fuels, ['petrol']);
  assert.deepEqual(facets.transmissions, ['manual']);
});

test('a body style the API could not answer is not offered', () => {
  const facets = buildFacets([car({ bodyStyle: 'SUV Coupé' })]);
  assert.deepEqual(facets.bodies, [], 'not a lowercase slug, so not a filter value');
});

test('a model option carries its brand when the form sends no make', async () => {
  const { modelValue, parseSearchFilters, toSearchParams } =
    await import('../src/lib/search-filters.ts');
  /* The form's model select uses this value, and the URL it produces has to come
     back as the same two filters. */
  const value = modelValue('dacia', 'duster');
  assert.equal(value, 'dacia:duster');
  const parsed = parseSearchFilters({ model: value });
  assert.equal(parsed.make, 'dacia');
  assert.equal(parsed.model, 'duster');
  assert.equal(toSearchParams(parsed).get('make'), 'dacia');
  assert.equal(toSearchParams(parsed).get('model'), 'duster');

  /* A bare slug is unchanged: every brand's model with that slug. */
  const bare = parseSearchFilters({ model: 'duster' });
  assert.equal(bare.make, '');
  assert.equal(bare.model, 'duster');

  /* A malformed pair drops the unusable half instead of inventing a brand. */
  const broken = parseSearchFilters({ model: 'Duster!:duster' });
  assert.equal(broken.make, '');
  assert.equal(broken.model, 'duster');
});

test('a model value with nothing after the colon is dropped, not read as a brand', async () => {
  const { parseSearchFilters } = await import('../src/lib/search-filters.ts');
  for (const raw of ['duster:', 'duster:Bad!', 'duster: ']) {
    const parsed = parseSearchFilters({ model: raw });
    assert.equal(parsed.model, '', `${raw} carries no lawful model`);
  }
  /* ':duster' has no brand but a lawful model, so the model survives as the
     cross-brand filter it already was. */
  assert.equal(parseSearchFilters({ model: ':duster' }).model, 'duster');
  assert.equal(parseSearchFilters({ model: ':duster' }).make, '');
});

test('an explicit make wins over the brand inside the model value', async () => {
  const { parseSearchFilters } = await import('../src/lib/search-filters.ts');
  /* A hand-edited URL can contradict itself: ?make=renault&model=dacia:duster. The make
     control is the one the visitor set, so it wins and the model stays a model. The
     result is Renault's Duster, which is what those two filters say together. */
  const parsed = parseSearchFilters({ make: 'renault', model: 'dacia:duster' });
  assert.equal(parsed.make, 'renault');
  assert.equal(parsed.model, 'duster');
});

test('facetsFromApi never offers a value the filter API would refuse', () => {
  const facets = facetsFromApi({
    makes: [],
    models: [],
    years: [],
    bodies: ['suv', 'a body style with spaces', 'x'.repeat(33)],
    fuels: ['petrol', 'a very long fuel description over the cap'],
    transmissions: ['manual', 't'.repeat(33)],
  });
  assert.deepEqual(facets.bodies, ['suv']);
  assert.deepEqual(facets.fuels, ['petrol']);
  assert.deepEqual(facets.transmissions, ['manual']);
});

test('categories and strongest power come from the rows, by the API predicates', () => {
  const facets = buildFacets([
    car({ segment: 'Sports', powerHp: 510 }),
    car({ bodyStyle: 'SUV', fuelType: 'Hybrid', powerHp: 218 }),
    car({ segment: 'luxury', fuelType: 'electric', powerHp: null }),
    car({ segment: null, bodyStyle: 'Sedan', fuelType: 'petrol', powerHp: 0 }),
  ]);
  /* "sporty" includes "sports", exactly as the category filter reads it. */
  assert.deepEqual(facets.categories, ['electric', 'hybrid', 'luxury', 'sports', 'sporty', 'suv']);
  assert.equal(facets.maxPower, 510);

  const none = buildFacets([car({ bodyStyle: 'Sedan' })]);
  assert.deepEqual(none.categories, []);
  assert.equal(none.maxPower, null);
});

test('facetsFromApi offers only the six categories and a usable strongest power', () => {
  const facets = facetsFromApi({
    makes: [],
    models: [],
    years: [],
    bodies: [],
    fuels: [],
    transmissions: [],
    categories: ['suv', 'spaceship', 'suv', 'hybrid'],
    maxPower: 707,
  });
  assert.deepEqual(facets.categories, ['suv', 'hybrid']);
  assert.equal(facets.maxPower, 707);

  const missing = facetsFromApi({
    makes: [],
    models: [],
    years: [],
    bodies: [],
    fuels: [],
    transmissions: [],
  });
  assert.deepEqual(missing.categories, []);
  assert.equal(missing.maxPower, null);
  assert.equal(
    facetsFromApi({
      makes: [],
      models: [],
      years: [],
      bodies: [],
      fuels: [],
      transmissions: [],
      maxPower: Number.NaN,
    }).maxPower,
    null,
  );
});
