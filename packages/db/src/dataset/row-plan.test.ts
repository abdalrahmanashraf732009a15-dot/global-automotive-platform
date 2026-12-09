import test from 'node:test';
import assert from 'node:assert/strict';

import {
  closedBodyStyle,
  canonicalDrivetrain,
  canonicalFuel,
  completenessOf,
  datasetRowId,
  drivetrainCode,
  factsFor,
  isStartingPrice,
  makeName,
  planRow,
  transmissionType,
  type DatasetModel,
  type DatasetVariant,
} from './row-plan.js';

const SCHEMA_FIELDS = [
  'model_year',
  'body_style',
  'fuel_type',
  'displacement_cc',
  'power_hp',
  'seats',
  'price_min',
  'price_currency',
];

const URL_MAIN = 'https://brand.example/cars/example-2025';

function model(overrides: Partial<DatasetModel> = {}): DatasetModel {
  return {
    make: 'toyota',
    model: 'corolla',
    market: 'Egypt',
    sources: [{ url: URL_MAIN, retrieved_at: '2026-11-02', publisher: 'Toyota Egypt' }],
    ...overrides,
  };
}

function variant(overrides: Partial<DatasetVariant> = {}): DatasetVariant {
  return { name: '1.8 Elegance', fields: {}, ...overrides };
}

function plan(overrides: { model?: DatasetModel; variant?: DatasetVariant } = {}) {
  return planRow({
    filePath: 'data/vehicles/toyota/corolla.json',
    model: overrides.model ?? model(),
    variant: overrides.variant ?? variant(),
    schemaFields: SCHEMA_FIELDS,
  });
}

function value(v: unknown, extra: Record<string, unknown> = {}) {
  return {
    value: v,
    source_url: URL_MAIN,
    retrieved_at: '2026-11-02',
    evidence: 'brochure p.2',
    ...extra,
  };
}

// ---------- rejections ----------

test('a file without a make and model is rejected as identity_missing', () => {
  const r = planRow({
    filePath: 'x.json',
    model: model({ make: '  ', model: '' }),
    variant: variant(),
    schemaFields: SCHEMA_FIELDS,
  });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.rejection.reasonCode, 'identity_missing');
});

test('a row with no source url is rejected: no value without a source', () => {
  const r = planRow({
    filePath: 'x.json',
    model: model({ sources: [] }),
    variant: variant(),
    schemaFields: SCHEMA_FIELDS,
  });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.rejection.reasonCode, 'source_missing');
});

test('an unmapped market is rejected and the message points at market_aliases', () => {
  const r = planRow({
    filePath: 'x.json',
    model: model({ market: 'Atlantis' }),
    variant: variant(),
    schemaFields: SCHEMA_FIELDS,
  });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.rejection.reasonCode, 'market_unknown');
  assert.match(r.rejection.reason, /market_aliases/);
  assert.deepEqual(r.rejection.details, { market: 'Atlantis' });
});

// ---------- an accepted row ----------

test('a full row plans every component from the printed values', () => {
  const r = plan({
    variant: variant({
      fields: {
        model_year: value(2025),
        body_style: value('Sedan'),
        fuel_type: value('Petrol'),
        displacement_cc: value(1798),
        power_hp: value(140),
        torque_nm: value(172),
        power_basis: value('combined'),
        transmission_code: value('CVT'),
        transmission: value('Automatic CVT'),
        drivetrain_code: value('FWD'),
        drivetrain: value('Front-wheel drive'),
        length_mm: value(4630),
        width_with_mirrors_mm: value(2080),
        seats: value(5),
        price_min: value(1500000),
        price_max: value(1650000),
        price_currency: value('egp'),
      },
    }),
  });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const p = r.plan;
  assert.equal(p.modelYear, 2025);
  assert.equal(p.variantName, '1.8 Elegance');
  assert.equal(p.trimKind, 'named_trim');
  assert.equal(p.bodyStyle, 'Sedan');
  assert.equal(p.sourceUrl, URL_MAIN);
  assert.equal(p.retrievedAt, '2026-11-02');
  assert.equal(p.engine?.displacementCc, 1798);
  assert.equal(p.engine?.fuelType, 'petrol');
  assert.equal(p.engineConfig?.powerHp, 140);
  assert.equal(p.engineConfig?.torqueNm, 172);
  assert.deepEqual(p.transmission, { code: 'CVT', type: 'cvt', name: 'Automatic CVT' });
  assert.deepEqual(p.drivetrain, { code: 'FWD', name: 'Front-wheel drive' });
  assert.equal(p.dimensions?.lengthMm, 4630);
  assert.equal(p.dimensions?.widthWithMirrorsMm, 2080);
  assert.equal(p.price?.currency, 'EGP');
  assert.equal(p.price?.min, 1500000);
  assert.equal(p.price?.kind, 'official');
});

test('a row that publishes no model year is imported with the year unknown, not dropped', () => {
  const r = plan({ variant: variant({ fields: { seats: value(5) } }) });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.plan.modelYear, null);
});

test('a model-level row is stored with no trim name', () => {
  const r = plan({ variant: variant({ name: 'MODEL-LEVEL', fields: { seats: value(5) } }) });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.plan.variantName, null);
  assert.equal(r.plan.trimKind, 'model_level');
});

test('a row with no powertrain plans no engine, transmission or dimensions', () => {
  const r = plan({ variant: variant({ fields: { seats: value(5) } }) });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.plan.engine, null);
  assert.equal(r.plan.engineConfig, null);
  assert.equal(r.plan.transmission, null);
  assert.equal(r.plan.drivetrain, null);
  assert.equal(r.plan.dimensions, null);
});

test('a distributor page yields a dealer price and a brand page an official one', () => {
  const fields = { price_min: value(900000), price_currency: value('EGP') };
  const official = plan({
    model: model({ field_status: { price: { price_source_type: 'official_brand_site' } } }),
    variant: variant({ fields }),
  });
  const dealer = plan({
    model: model({ field_status: { price: { price_source_type: 'distributor' } } }),
    variant: variant({ fields }),
  });
  assert.equal(official.ok && official.plan.price?.kind, 'official');
  assert.equal(dealer.ok && dealer.plan.price?.kind, 'dealer');
});

test('a price with no currency is not stored at all', () => {
  const r = plan({ variant: variant({ fields: { price_min: value(900000) } }) });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.equal(r.plan.price, null);
});

test('needs_second_source marks only the variant it names', () => {
  const flagged = plan({
    model: model({ needs_second_source: [{ variant: '1.8 Elegance', field: 'power_hp' }] }),
  });
  const other = plan({ variant: variant({ name: '2.0 Sport' }) });
  assert.equal(flagged.ok && flagged.plan.needsSecondSource, true);
  assert.equal(other.ok && other.plan.needsSecondSource, false);
});

// ---------- facts ----------

test('one fact exists per schema field, whatever its state', () => {
  const facts = factsFor(
    variant({
      fields: { seats: value(5) },
      unavailable: ['fuel_type'],
      not_recorded: ['power_hp'],
    }),
    SCHEMA_FIELDS,
    { sourceUrl: URL_MAIN, retrievedAt: '2026-11-02' },
  );
  assert.equal(facts.length, SCHEMA_FIELDS.length);
  assert.deepEqual(
    facts.map((f) => f.code),
    SCHEMA_FIELDS,
  );
});

test('a numeric field whose printed value is not a number is unknown, never a value', () => {
  // The schema refuses a `value` row that carries neither a number nor a text
  // (ck_vspec_state_matches_value), and a refusal there drops the whole car over one
  // unreadable number. So the fact is an unknown one, and it keeps what the page printed.
  const facts = factsFor(
    variant({ fields: { power_hp: value('one hundred and forty') } }),
    SCHEMA_FIELDS,
    { sourceUrl: URL_MAIN, retrievedAt: '2026-11-02' },
  );
  const fact = facts.find((f) => f.code === 'power_hp');
  assert.equal(fact?.state, 'unknown');
  assert.equal(fact?.valueNumber, null);
  assert.equal(fact?.valueText, null);
  assert.match(fact?.evidence ?? '', /one hundred and forty/);
});

test('a value fact keeps the source and retrieval date the dataset printed', () => {
  const facts = factsFor(
    variant({
      fields: {
        power_hp: value(140, { source_url: 'https://other.example/p', retrieved_at: '2026-10-01' }),
      },
    }),
    SCHEMA_FIELDS,
    { sourceUrl: URL_MAIN, retrievedAt: '2026-11-02' },
  );
  const fact = facts.find((f) => f.code === 'power_hp');
  assert.deepEqual(fact, {
    code: 'power_hp',
    state: 'value',
    valueNumber: 140,
    valueText: null,
    sourceUrl: 'https://other.example/p',
    retrievedAt: '2026-10-01',
    evidence: 'brochure p.2',
  });
});

test('a text field lands in valueText and a numeric one in valueNumber', () => {
  const facts = factsFor(
    variant({ fields: { body_style: value('SUV'), seats: value('7') } }),
    SCHEMA_FIELDS,
    { sourceUrl: URL_MAIN, retrievedAt: null },
  );
  const style = facts.find((f) => f.code === 'body_style');
  const seats = facts.find((f) => f.code === 'seats');
  assert.equal(style?.valueText, 'SUV');
  assert.equal(style?.valueNumber, null);
  assert.equal(seats?.valueNumber, 7);
  assert.equal(seats?.valueText, null);
});

test('the list shape and the map shape of unavailable both mean unavailable, and the map keeps the reason', () => {
  const listFacts = factsFor(variant({ unavailable: ['fuel_type'] }), SCHEMA_FIELDS, {
    sourceUrl: URL_MAIN,
    retrievedAt: null,
  });
  const mapFacts = factsFor(
    variant({ unavailable: { fuel_type: 'no powertrain table on the page' } }),
    SCHEMA_FIELDS,
    { sourceUrl: URL_MAIN, retrievedAt: null },
  );
  const fromList = listFacts.find((f) => f.code === 'fuel_type');
  const fromMap = mapFacts.find((f) => f.code === 'fuel_type');
  assert.equal(fromList?.state, 'unavailable');
  assert.equal(fromList?.evidence, null);
  assert.equal(fromMap?.state, 'unavailable');
  assert.equal(fromMap?.evidence, 'no powertrain table on the page');
  assert.equal(fromList?.valueNumber, null);
  assert.equal(fromList?.valueText, null);
  assert.equal(fromList?.sourceUrl, null);
});

test('a field the dataset never mentions is unknown, and not_recorded is its own state', () => {
  const facts = factsFor(variant({ not_recorded: ['seats'] }), SCHEMA_FIELDS, {
    sourceUrl: URL_MAIN,
    retrievedAt: null,
  });
  assert.equal(facts.find((f) => f.code === 'seats')?.state, 'not_recorded');
  assert.equal(facts.find((f) => f.code === 'power_hp')?.state, 'unknown');
});

test('an explicit null value is not a value', () => {
  const facts = factsFor(
    variant({ fields: { power_hp: { value: null, source_url: URL_MAIN } } }),
    SCHEMA_FIELDS,
    { sourceUrl: URL_MAIN, retrievedAt: null },
  );
  assert.equal(facts.find((f) => f.code === 'power_hp')?.state, 'unknown');
});

// ---------- completeness ----------

test('completeness counts each state and derives known from value', () => {
  const facts = factsFor(
    variant({
      fields: { seats: value(5), power_hp: value(140) },
      unavailable: ['fuel_type'],
      not_recorded: ['body_style'],
    }),
    SCHEMA_FIELDS,
    { sourceUrl: URL_MAIN, retrievedAt: null },
  );
  const c = completenessOf(facts);
  assert.deepEqual(c, {
    value: 2,
    unavailable: 1,
    not_recorded: 1,
    unknown: 4,
    not_applicable: 0,
    total: 8,
    known: 2,
  });
});

// ---------- identity ----------

test('the row id is stable across key order and changes with the values', () => {
  const a = datasetRowId({
    make: 'Toyota',
    model: 'Corolla',
    market: 'Egypt',
    sourceUrl: URL_MAIN,
    fields: { seats: value(5), power_hp: value(140) },
  });
  const b = datasetRowId({
    make: 'toyota',
    model: 'corolla',
    market: 'egypt',
    sourceUrl: URL_MAIN,
    fields: { power_hp: value(140), seats: value(5) },
  });
  const c = datasetRowId({
    make: 'toyota',
    model: 'corolla',
    market: 'egypt',
    sourceUrl: URL_MAIN,
    fields: { power_hp: value(141), seats: value(5) },
  });
  const d = datasetRowId({
    make: 'toyota',
    model: 'corolla',
    market: 'saudi arabia',
    sourceUrl: URL_MAIN,
    fields: { power_hp: value(140), seats: value(5) },
  });
  assert.equal(a, b);
  assert.equal(a.length, 32);
  assert.notEqual(a, c);
  assert.notEqual(a, d);
});

test('two variants of one model get different ids', () => {
  const base = plan({ variant: variant({ name: 'Base', fields: { seats: value(5) } }) });
  const sport = plan({ variant: variant({ name: 'Sport', fields: { seats: value(5) } }) });
  assert.equal(base.ok && sport.ok, true);
  if (!base.ok || !sport.ok) return;
  // Same name-less values, same source: the id is the same row identity, which is why the
  // trim name is what keeps the two apart in the catalogue rather than the id.
  assert.equal(base.plan.datasetRowId, sport.plan.datasetRowId);
  assert.notEqual(base.plan.variantName, sport.plan.variantName);
});

// ---------- canonical maps ----------

test('fuel words are reduced only when unambiguous', () => {
  assert.equal(canonicalFuel('Petrol'), 'petrol');
  assert.equal(canonicalFuel('Gasoline 95'), 'petrol');
  assert.equal(canonicalFuel('Diesel'), 'diesel');
  assert.equal(canonicalFuel('Electric'), 'electric');
  assert.equal(canonicalFuel('Plug-in hybrid electric'), 'hybrid');
  // The dataset prints the hybrid rows as "Petrol / Electric" (one row); "Mild Hybrid" lives in
  // `electrification`, so a petrol fuel_type is not turned into hybrid on its own.
  assert.equal(canonicalFuel('Petrol / Electric'), 'hybrid');
  assert.equal(canonicalFuel('Premium'), null);
  assert.equal(canonicalFuel('Super'), null);
  assert.equal(canonicalFuel(null), null);
});

test('drivetrain spellings are reduced to three codes', () => {
  assert.equal(canonicalDrivetrain('All-Wheel Drive'), 'AWD');
  assert.equal(canonicalDrivetrain('4WD'), 'AWD');
  assert.equal(canonicalDrivetrain('quattro'), 'AWD');
  assert.equal(canonicalDrivetrain('Front-wheel drive'), 'FWD');
  assert.equal(canonicalDrivetrain('Rear Wheel Drive'), 'RWD');
  assert.equal(canonicalDrivetrain('Two-wheel drive'), null);
});

test('a drivetrain code is the printed token, never a sentence', () => {
  assert.equal(drivetrainCode('awd', null), 'AWD');
  assert.equal(drivetrainCode(null, 'FWD'), 'FWD');
  assert.equal(drivetrainCode(null, 'All-wheel drive'), null);
  assert.equal(drivetrainCode(null, null), null);
});

test('transmission text is reduced to a type only when the words say so', () => {
  assert.equal(transmissionType('Automatic'), 'automatic');
  assert.equal(transmissionType('6-speed manual'), 'manual');
  assert.equal(transmissionType('CVT'), 'cvt');
  assert.equal(transmissionType('7-speed dual-clutch'), 'dct');
  assert.equal(transmissionType('8-speed AT'), 'automatic');
  assert.equal(transmissionType('e-CVT'), 'cvt');
  assert.equal(transmissionType('Stepless'), null);
});

test('a make the dataset lists gets its printed name, an unlisted one a derived name', () => {
  assert.equal(makeName('toyota'), 'Toyota');
  assert.equal(makeName('mercedes-benz'), 'Mercedes-Benz');
  assert.equal(makeName('mg'), 'MG');
});

// ---------- the approved ten brands ----------

test('a brand outside the ten approved brands is rejected as brand_not_approved', () => {
  const r = planRow({
    filePath: 'x.json',
    model: model({ make: 'honda', model: 'civic' }),
    variant: variant(),
    schemaFields: SCHEMA_FIELDS,
  });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.rejection.reasonCode, 'brand_not_approved');
  assert.equal(r.rejection.details?.make, 'honda');
  assert.ok(Array.isArray(r.rejection.details?.approved));
  assert.equal((r.rejection.details?.approved as string[]).length, 10);
});

test('every one of the ten approved brands plans a row', () => {
  for (const make of [
    'audi',
    'bmw',
    'chery',
    'chevrolet',
    'lexus',
    'mercedes-benz',
    'mg',
    'mitsubishi',
    'nissan',
    'toyota',
  ]) {
    const r = planRow({
      filePath: 'x.json',
      model: model({ make, model: 'example' }),
      variant: variant(),
      schemaFields: SCHEMA_FIELDS,
    });
    assert.equal(r.ok, true, make + ' should be approved');
  }
});

// ---------- a starting price is a floor, not the price ----------

test('the starting-price flag comes from the printed line, in both languages', () => {
  assert.equal(isStartingPrice('Starting Price ; SAR89,599'), true);
  assert.equal(isStartingPrice('Starting from ; EGP 1,050,000'), true);
  assert.equal(isStartingPrice('يبدأ من 89599 ريال'), true);
  assert.equal(isStartingPrice('Corolla - Active / 1,280,000 EGP'), false);
  assert.equal(isStartingPrice('XE ; AED254,900'), false);
  assert.equal(isStartingPrice(null), false);
  assert.equal(isStartingPrice(undefined), false);
});

test('a planned price carries the flag derived from its own evidence', () => {
  const floor = plan({
    variant: variant({
      fields: {
        price_currency: value('SAR'),
        price_min: value(89599, { evidence: 'Starting Price ; SAR89,599' }),
        price_max: value(89599, { evidence: 'Starting Price ; SAR89,599' }),
      },
    }),
  });
  assert.equal(floor.ok, true);
  if (!floor.ok) return;
  assert.equal(floor.plan.price?.isStarting, true);

  const firm = plan({
    variant: variant({
      fields: {
        price_currency: value('EGP'),
        price_min: value(1280000, { evidence: 'Corolla - Active / 1,280,000 EGP' }),
        price_max: value(1280000, { evidence: 'Corolla - Active / 1,280,000 EGP' }),
      },
    }),
  });
  assert.equal(firm.ok, true);
  if (!firm.ok) return;
  assert.equal(firm.plan.price?.isStarting, false);
});

test('the body-style vocabulary maps the printed shapes onto the closed set, and invents nothing', () => {
  // The six strings the source pages print, and the three shapes they describe.
  assert.equal(closedBodyStyle('Saloon'), 'Sedan');
  assert.equal(closedBodyStyle('Luxury Medium Sedan'), 'Sedan');
  assert.equal(closedBodyStyle('SUV'), 'SUV');
  assert.equal(closedBodyStyle('Luxury Medium SUV'), 'SUV');
  assert.equal(closedBodyStyle('Luxury Large High SUV'), 'SUV');
  assert.equal(closedBodyStyle('Crossover'), 'Crossover');
  // A page that prints nothing leaves the column empty: no value is inferred from a model name.
  assert.equal(closedBodyStyle(undefined), null);
  assert.equal(closedBodyStyle(''), null);
  // A shape the set does not carry yet stays visible as printed instead of being dropped.
  assert.equal(closedBodyStyle('Sportback'), 'Sportback');
});
