import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { convertManufacturerBatch } from './manufacturer-batch.mjs';

/**
 * The manufacturer batch conversion: only what the manufacturer document
 * states enters a catalogue row, and everything else is declared missing.
 * The real batch file is the fixture, so a future edit that drops a ready
 * record's year, power, engine or source fails here before it can import.
 *
 *   node --test packages/db/scripts/lib/manufacturer-batch.test.mjs
 */

const batch = JSON.parse(
  readFileSync(
    new URL('../../../../data/models/manufacturer-batch-2026-12-31.json', import.meta.url),
    'utf8',
  ),
);
const { file, summary } = convertManufacturerBatch(batch);
const byId = new Map(file.cars.map((car) => [car.id, car]));

test('only the 10 ready records convert; partial and undocumented stay out', () => {
  assert.equal(summary.ready, 10);
  assert.equal(file.count, 10);
  assert.equal(file.catalogue_count, 10);
  assert.deepEqual(summary.not_converted, {
    partial: 6,
    pending_year_evidence: 1,
    no_manufacturer_document_found: 4,
    configurations_not_counted: 0,
  });
  assert.equal(new Set(summary.ids).size, 10);
});

test('every row carries source, year, power and engine, and nothing invented', () => {
  for (const car of file.cars) {
    assert.equal(car.catalogue_eligible, true, car.id);
    assert.ok(Number.isInteger(car.year), car.id);
    assert.match(car.sources.year, /^https:\/\//, car.id);
    assert.ok(car.engine.name.length > 0, car.id);
    assert.ok(car.power_hp != null || car.power_kw != null, car.id);
    /* Declared missing, never derived: a trim name is not a drivetrain, a
       document's region is not a market claim, and there is no picture. */
    assert.equal(car.market, 'missing', car.id);
    assert.equal(car.image, null, car.id);
    assert.equal(car.transmission, null, car.id);
    assert.equal(car.drivetrain, null, car.id);
    assert.equal(car.price, null, car.id);
    assert.equal(car.seats, null, car.id);
    assert.equal(car.doors, null, car.id);
    assert.equal(car.segment, null, car.id);
    assert.equal(car.generation, undefined, car.id);
    for (const field of ['market', 'image', 'generation', 'transmission', 'drivetrain', 'price']) {
      assert.ok(car.missing.includes(field), `${car.id} missing list names ${field}`);
    }
  }
});

test('power keeps the printed unit: kW stays kW, PS follows the catalogue convention', () => {
  const optra = byId.get('chevrolet-optra-2026');
  assert.equal(optra.power_hp, null);
  assert.equal(optra.power_kw, 73);
  assert.equal(optra.power_unit, 'kW');
  assert.equal(optra.power_hp_display, 98);
  assert.equal(optra.power_note, '73 kW @5800 (Rated) / 70 kW net');
  assert.equal(optra.sources.power_kw, optra.sources.year);

  const elantra = byId.get('hyundai-elantra-2025');
  assert.equal(elantra.power_hp, 149);
  assert.equal(elantra.power_kw, null);
  assert.equal(elantra.power_note, '149 ps @6200');

  const x3 = byId.get('bmw-x3-30-xdrive-2025');
  assert.equal(x3.power_hp, 255);
  assert.equal(x3.trim, '30 xDrive');
});

test('engine identity is verbatim; only stated figures are parsed out of it', () => {
  const optra = byId.get('chevrolet-optra-2026');
  assert.equal(optra.engine.name, 'LAR, 1485 cc, DOHC 16V DVVT petrol');
  assert.equal(optra.engine.code, 'LAR');
  assert.equal(optra.engine.displacement_cc, 1485);
  assert.equal(optra.engine.displacement_l, 1.485);
  assert.equal(optra.engine.cylinders, null);
  assert.equal(optra.engine.fuel_type, 'petrol');

  const grandCherokee = byId.get('jeep-grand-cherokee-2022');
  assert.equal(grandCherokee.engine.displacement_l, 3.6);
  /* A printed 3.6L never becomes an invented 3600 cc. */
  assert.equal(grandCherokee.engine.displacement_cc, null);
  assert.equal(grandCherokee.engine.cylinders, 6);
  assert.equal(grandCherokee.engine.code, null);
  assert.equal(grandCherokee.trim, null);
  assert.ok(grandCherokee.missing.includes('trim'));

  const x3 = byId.get('bmw-x3-30-xdrive-2025');
  assert.equal(x3.engine.code, 'B48B20O2');
  assert.equal(x3.engine.displacement_cc, 1998);
  assert.equal(x3.engine.cylinders, 4);

  const fiat = byId.get('fiat-500x-hybrid-2022');
  assert.equal(fiat.engine.hybrid, true);
  assert.equal(fiat.power_hp, 130);
});

test('a ready record missing a gate field is refused, not converted', () => {
  const broken = structuredClone(batch);
  delete broken.ready[0].year;
  assert.throws(() => convertManufacturerBatch(broken), /states no year/);

  const noPower = structuredClone(batch);
  noPower.ready[0].power = 'plenty';
  assert.throws(() => convertManufacturerBatch(noPower), /no readable power figure/);
});

/* Batch B (egypt-demand-next-25): the same gate and converter, a second file.
   Its two ready records state power and displacement in words the first
   batch never used — "130 horsepower", "1.6-liter", "four-cylinder",
   "gasoline" — which convert as the same printed facts, while a bare "1.6"
   with no unit and an unstated fuel stay missing. */
const batchB = JSON.parse(
  readFileSync(
    new URL('../../../../data/models/manufacturer-batch-2026-12-31-b.json', import.meta.url),
    'utf8',
  ),
);
const convertedB = convertManufacturerBatch(batchB);
const byIdB = new Map(convertedB.file.cars.map((car) => [car.id, car]));

test('batch B: only the 2 ready records convert; 11 partial and 12 undocumented stay out', () => {
  assert.equal(convertedB.summary.ready, 2);
  assert.deepEqual(convertedB.summary.not_converted, {
    partial: 11,
    pending_year_evidence: 0,
    no_manufacturer_document_found: 12,
    configurations_not_counted: 0,
  });
  assert.deepEqual(convertedB.summary.ids, ['kia-rio-2018', 'hyundai-accent-2018']);
});

test('batch B: stated words convert, unstated facts stay declared missing', () => {
  const rio = byIdB.get('kia-rio-2018');
  assert.equal(rio.year, 2018);
  assert.equal(rio.power_hp, 130);
  assert.equal(rio.power_note, '130 horsepower');
  assert.equal(rio.engine.name, 'Gamma 1.6-liter GDI four-cylinder');
  assert.equal(rio.engine.displacement_l, 1.6);
  assert.equal(rio.engine.displacement_cc, null);
  assert.equal(rio.engine.cylinders, 4);
  /* The document names no fuel for the Rio; GDI is not expanded into one. */
  assert.equal(rio.engine.fuel_type, null);
  assert.ok(rio.missing.includes('fuel_type'));

  const accent = byIdB.get('hyundai-accent-2018');
  assert.equal(accent.year, 2018);
  assert.equal(accent.power_hp, 123);
  assert.equal(accent.power_note, '123.0 ps @6,300 rpm');
  assert.equal(accent.engine.fuel_type, 'petrol');
  /* "1.6 MPi" prints no displacement unit, so no litres are claimed. */
  assert.equal(accent.engine.displacement_l, null);
  assert.equal(accent.engine.displacement_cc, null);
  assert.equal(accent.engine.cylinders, null);

  for (const car of convertedB.file.cars) {
    assert.equal(car.market, 'missing', car.id);
    assert.equal(car.image, null, car.id);
    assert.equal(car.trim, null, car.id);
    for (const field of ['market', 'image', 'generation', 'trim']) {
      assert.ok(car.missing.includes(field), `${car.id} missing list names ${field}`);
    }
  }
});

test('comma figures parse as printed and unstated engine codes stay null', () => {
  const comma = structuredClone(batch);
  comma.ready = [structuredClone(batch.ready.find((r) => r.model === 'X3'))];
  comma.ready[0].power = '147,5 kW';
  comma.ready[0].engine = '1,6L petrol, 1,598 cc';
  const [car] = convertManufacturerBatch(comma).file.cars;
  assert.equal(car.power_kw, 147.5);
  assert.equal(car.engine.displacement_l, 1.6);
  assert.equal(car.engine.displacement_cc, 1598);
  assert.equal(car.engine.code, null);
  for (const mutate of [
    (r) => (r.make = '   '),
    (r) => (r.year = 9999),
    (r) => (r.source_url = 'https://'),
    (r) => (r.power = 200),
  ]) {
    const broken = structuredClone(batch);
    mutate(broken.ready[0]);
    assert.throws(() => convertManufacturerBatch(broken));
  }
});

test('malformed power, slugless identity and credentialed source are refused', () => {
  for (const power of ['-5 hp', '\u22125 hp', '0 hp', '100-120 hp', '100/120 hp', '1,000 hp']) {
    const broken = structuredClone(batch);
    broken.ready[0].power = power;
    assert.throws(() => convertManufacturerBatch(broken), /power/, power);
  }
  const slugless = structuredClone(batch);
  slugless.ready[0].make = '!!!';
  slugless.ready[0].model = '???';
  assert.throws(() => convertManufacturerBatch(slugless), /placeholder|no slug identity/);
  const credentialed = structuredClone(batch);
  credentialed.ready[0].source_url = 'https://example.com/doc?token=abc';
  assert.throws(() => convertManufacturerBatch(credentialed), /https manufacturer document/);
  for (const source_url of [
    'https://example.com/doc?X-Amz-Signature=abc',
    'https://example.com/doc#access_token=abc',
  ]) {
    const signed = structuredClone(batch);
    signed.ready[0].source_url = source_url;
    assert.throws(() => convertManufacturerBatch(signed), /https manufacturer document/);
  }
  for (const source_url of [
    'https://example.com/doc?key=abc',
    'https://example.com/doc?sig=abc',
    'https://example.com/doc#key=abc',
  ]) {
    const signed = structuredClone(batch);
    signed.ready[0].source_url = source_url;
    assert.throws(() => convertManufacturerBatch(signed), /https manufacturer document/);
  }
  const monkey = structuredClone(batch);
  monkey.ready[0].source_url = 'https://example.com/doc?monkey=abc';
  assert.doesNotThrow(() => convertManufacturerBatch(monkey));
  const negated = structuredClone(batch);
  negated.ready[0].engine = '-1600 cc, -4-cylinder, non-hybrid petrol';
  const negatedCar = convertManufacturerBatch(negated).file.cars[0];
  assert.equal(negatedCar.engine.displacement_cc, null);
  assert.equal(negatedCar.engine.cylinders, null);
  assert.equal(negatedCar.engine.hybrid, null);
  assert.equal(negatedCar.engine.fuel_type, 'petrol');
  const zero = structuredClone(batch);
  zero.ready[0].engine = '0L 0-cylinder non-petrol';
  const zeroCar = convertManufacturerBatch(zero).file.cars[0];
  assert.equal(zeroCar.engine.displacement_l, null);
  assert.equal(zeroCar.engine.cylinders, null);
  assert.equal(zeroCar.engine.fuel_type, null);
  const blankTrim = structuredClone(batch);
  blankTrim.ready[0].trim = '   ';
  blankTrim.ready[0].engine = '100000 cc petrol';
  const converted = convertManufacturerBatch(blankTrim).file.cars[0];
  assert.equal(converted.trim, null);
  assert.equal(converted.engine.displacement_cc, null);
  const hidden = structuredClone(batch);
  hidden.held_records = [{ make: 'X' }];
  assert.throws(() => convertManufacturerBatch(hidden), /unknown record container/);
});

test('qualified or contradictory power and alternative engines state nothing invented', () => {
  for (const power of [
    '150 to 200 hp',
    'up to 200 hp',
    '>200 hp approx',
    'not 200 hp',
    '200 hp approx.',
    'around 200 hp',
    'circa 200 hp',
    'estimated 200 hp',
    '~200 hp',
    '200 hp minimum',
    '200 hp or so',
    '200 hp or more',
    '200 hp at least',
    '≥200 hp',
    '≈200 hp',
    '200 hp, 100 kW',
  ]) {
    const broken = structuredClone(batch);
    broken.ready[0].power = power;
    assert.throws(() => convertManufacturerBatch(broken), /power/, power);
  }
  for (const power of ['163PS (120kW)', '73 kW / 70 kW net', '241 hp @4500-6500']) {
    const ok = structuredClone(batch);
    ok.ready[0].power = power;
    assert.doesNotThrow(() => convertManufacturerBatch(ok), power);
  }
  const alt = structuredClone(batch);
  alt.ready[0].engine = '1.6L or 2.0L petrol-free, anti-hybrid';
  const car = convertManufacturerBatch(alt).file.cars[0];
  assert.equal(car.engine.displacement_l, null);
  assert.equal(car.engine.fuel_type, null);
  assert.equal(car.engine.hybrid, null);
  const cylinderAlt = structuredClone(batch);
  cylinderAlt.ready[0].engine = 'four or six cylinder petrol';
  assert.equal(convertManufacturerBatch(cylinderAlt).file.cars[0].engine.cylinders, null);
  const fuelAlt = structuredClone(batch);
  fuelAlt.ready[0].engine = 'hybrid or petrol';
  const fuelAltCar = convertManufacturerBatch(fuelAlt).file.cars[0];
  assert.equal(fuelAltCar.engine.hybrid, null);
  assert.equal(fuelAltCar.engine.fuel_type, null);
});

test('signed source variants, localhost and held duplicates are refused', () => {
  for (const source_url of [
    'https://example.com/doc?sessionid=abc',
    'https://example.com/doc?jwt=abc',
    'https://example.com/doc?Policy=abc&Key-Pair-Id=xyz&Expires=123',
    'https://localhost/doc',
    'https://127.0.0.1/doc',
    'https://192.168.1.10/doc',
  ]) {
    const broken = structuredClone(batch);
    broken.ready[0].source_url = source_url;
    assert.throws(
      () => convertManufacturerBatch(broken),
      /https manufacturer document/,
      source_url,
    );
  }
  const held = structuredClone(batch);
  held.pending_year_evidence = [structuredClone(held.ready[0])];
  assert.throws(() => convertManufacturerBatch(held), /also appears in pending_year_evidence/);
});

test('accented and unaccented spellings of one make/model are one identity', () => {
  const dup = structuredClone(batch);
  const a = structuredClone(dup.ready[0]);
  a.make = 'Citroën';
  a.model = 'C3';
  const b = structuredClone(dup.ready[0]);
  b.make = 'Citroen';
  b.model = 'C3';
  dup.ready = [a, b];
  assert.throws(() => convertManufacturerBatch(dup), /one folded identity Citroen C3 2026/);
});

test('a held record with missing year or trim still blocks the ready twin', () => {
  const heldYear = structuredClone(batch);
  const twin = structuredClone(heldYear.ready[0]);
  twin.year = 'missing';
  heldYear.pending_year_evidence = [twin];
  assert.throws(() => convertManufacturerBatch(heldYear), /also appears in pending_year_evidence/);
  const heldTrim = structuredClone(batch);
  const twin2 = structuredClone(heldTrim.ready[0]);
  delete twin2.trim;
  heldTrim.partial = [twin2];
  assert.throws(() => convertManufacturerBatch(heldTrim), /also appears in partial/);
});

test('held spelling variants with spaces or hyphens still block ready', () => {
  for (const [heldModel, readyModel] of [
    ['500 X', '500X'],
    ['CRV', 'CR-V'],
  ]) {
    const held = structuredClone(batch);
    held.ready[0].model = readyModel;
    const twin = structuredClone(held.ready[0]);
    twin.model = heldModel;
    held.pending_year_evidence = [twin];
    assert.throws(() => convertManufacturerBatch(held), /also appears in pending_year_evidence/);
  }
});

test('malformed held records fail closed instead of being ignored', () => {
  for (const held of ['Hyundai IONIQ 5 N', { make: 'Hyundai' }, { model: 'IONIQ 5 N' }, null]) {
    const broken = structuredClone(batch);
    broken.partial = [held];
    assert.throws(() => convertManufacturerBatch(broken), /held record in partial/);
  }
});

test('stated diesel/electric fuel is kept, held containers and non-text trim refuse', () => {
  const diesel = structuredClone(batch);
  diesel.ready[0].engine = '2.0L Diesel';
  assert.equal(convertManufacturerBatch(diesel).file.cars[0].fuel_type, 'diesel');
  const electric = structuredClone(batch);
  electric.ready[0].engine = 'petrol-free electric motor';
  assert.equal(convertManufacturerBatch(electric).file.cars[0].fuel_type, 'electric');
  const held = structuredClone(batch);
  held.held_records = { records: [structuredClone(held.ready[0])] };
  assert.throws(() => convertManufacturerBatch(held), /unknown record container held_records/);
  const trim = structuredClone(batch);
  trim.ready[0].trim = 123;
  assert.throws(() => convertManufacturerBatch(trim), /trim is not text/);
});

test('held model/trim split and unstated ready trim cannot bypass the gate', () => {
  const ready = structuredClone(batch);
  ready.ready[0].make = 'Fiat';
  ready.ready[0].model = 'Tipo';
  ready.ready[0].trim = 'Hybrid';
  const heldSplit = structuredClone(ready);
  heldSplit.partial = [
    { make: 'Fiat', model: 'Tipo Hybrid', trim: null, year: ready.ready[0].year },
  ];
  assert.throws(() => convertManufacturerBatch(heldSplit), /also appears in partial/);

  const readyNoTrim = structuredClone(ready);
  readyNoTrim.ready[0].trim = null;
  readyNoTrim.partial = [
    { make: 'Fiat', model: 'Tipo', trim: 'Hybrid', year: ready.ready[0].year },
  ];
  assert.throws(() => convertManufacturerBatch(readyNoTrim), /also appears in partial/);

  const malformed = structuredClone(ready);
  malformed.partial = [{ make: {}, model: 'Tipo', year: ready.ready[0].year }];
  assert.throws(() => convertManufacturerBatch(malformed), /held record in partial/);
});

test('negated fuel/hybrid and trim names state no invented fact', () => {
  const cases = [
    ['without diesel, petrol', 'petrol', null],
    ['petrol without hybrid', 'petrol', null],
    ['petrol engine with electric motor', 'petrol', true],
    ['1.6L petrol', 'petrol', null],
  ];
  for (const [engine, fuel, hybrid] of cases) {
    const broken = structuredClone(batch);
    broken.ready = [structuredClone(broken.ready[0])];
    broken.ready[0].engine = engine;
    broken.ready[0].trim = 'Hybrid';
    const car = convertManufacturerBatch(broken).file.cars[0];
    assert.equal(car.engine.fuel_type, fuel, engine);
    assert.equal(car.engine.hybrid, hybrid, engine);
  }
});

test('ready folded duplicates and held ranges/splits cannot bypass identity', () => {
  const dup = structuredClone(batch);
  const a = structuredClone(dup.ready[0]);
  a.make = 'Fiat';
  a.model = '500 X';
  a.trim = 'Life';
  const b = structuredClone(a);
  b.model = '500X';
  dup.ready = [a, b];
  assert.throws(() => convertManufacturerBatch(dup), /one folded identity/);

  const heldRange = structuredClone(batch);
  heldRange.ready = [structuredClone(heldRange.ready[0])];
  heldRange.ready[0].year = 2022;
  heldRange.partial = [
    { make: heldRange.ready[0].make, model: heldRange.ready[0].model, year: '2022-2023' },
  ];
  assert.throws(() => convertManufacturerBatch(heldRange), /also appears in partial/);

  const heldSplit = structuredClone(batch);
  heldSplit.ready = [structuredClone(heldSplit.ready[0])];
  heldSplit.ready[0].make = 'Fiat';
  heldSplit.ready[0].model = 'Tipo Hybrid';
  heldSplit.ready[0].trim = 'Life';
  heldSplit.partial = [
    { make: 'Fiat', model: 'Tipo', trim: 'Hybrid', year: heldSplit.ready[0].year },
  ];
  assert.throws(() => convertManufacturerBatch(heldSplit), /also appears in partial/);
});

test('nested held records, stated held years and missing trim cannot bypass', () => {
  const nested = structuredClone(batch);
  nested.ready = [structuredClone(nested.ready[0])];
  nested.gate = {
    records: [
      { make: nested.ready[0].make, model: nested.ready[0].model, year: nested.ready[0].year },
    ],
  };
  assert.throws(() => convertManufacturerBatch(nested), /also appears in gate/);

  const statedYear = structuredClone(batch);
  statedYear.ready = [structuredClone(statedYear.ready[0])];
  statedYear.ready[0].year = 2022;
  statedYear.partial = [
    { make: statedYear.ready[0].make, model: statedYear.ready[0].model, year: 'MY2022' },
  ];
  assert.throws(() => convertManufacturerBatch(statedYear), /also appears in partial/);

  const missingTrim = structuredClone(batch);
  missingTrim.ready = [structuredClone(missingTrim.ready[0])];
  missingTrim.ready[0].trim = 'missing';
  assert.equal(convertManufacturerBatch(missingTrim).file.cars[0].trim, null);
});

test('corporate/full-name and Latin-special identities block held and ready twins', () => {
  const held = structuredClone(batch);
  held.ready = [structuredClone(held.ready[0])];
  Object.assign(held.ready[0], { make: 'Toyota', model: 'Corolla', trim: null, year: 2026 });
  held.partial = [{ make: 'Toyota Motor Corporation', model: 'Toyota Motor Corolla', year: 2026 }];
  assert.throws(() => convertManufacturerBatch(held), /also appears in partial/);

  const ready = structuredClone(batch);
  const a = structuredClone(ready.ready[0]);
  Object.assign(a, {
    make: 'Kia Corporation',
    model: 'Kia Corporation Rio',
    trim: null,
    year: 2026,
  });
  const b = structuredClone(a);
  Object.assign(b, { make: 'Kia', model: 'Rio' });
  ready.ready = [a, b];
  assert.throws(() => convertManufacturerBatch(ready), /one folded identity/);

  const latin = structuredClone(batch);
  const c = structuredClone(latin.ready[0]);
  Object.assign(c, { make: 'Fixture', model: 'Æon', trim: null, year: 2026 });
  const d = structuredClone(c);
  d.model = 'Aeon';
  latin.ready = [c, d];
  assert.throws(() => convertManufacturerBatch(latin), /one folded identity/);
});

test('malformed or contradictory printed figures are refused', () => {
  for (const power of ['100.5.2 hp', '1e2 hp', '100 hp / 200 hp net']) {
    const broken = structuredClone(batch);
    broken.ready = [structuredClone(broken.ready[0])];
    broken.ready[0].power = power;
    assert.throws(() => convertManufacturerBatch(broken), /power/, power);
  }
  for (const engine of ['2.0L, 1600 cc petrol', '1.6.2L petrol', '4.5-cylinder petrol']) {
    const broken = structuredClone(batch);
    broken.ready = [structuredClone(broken.ready[0])];
    broken.ready[0].engine = engine;
    if (engine.includes('1600')) {
      assert.throws(() => convertManufacturerBatch(broken), /contradict/, engine);
    } else {
      const car = convertManufacturerBatch(broken).file.cars[0];
      assert.equal(car.engine.displacement_l, null, engine);
      assert.equal(car.engine.cylinders, null, engine);
    }
  }
  const nominal = structuredClone(batch);
  nominal.ready = [structuredClone(nominal.ready[0])];
  nominal.ready[0].engine = '2.0L, 1998 cc petrol';
  assert.equal(convertManufacturerBatch(nominal).file.cars[0].engine.displacement_cc, 1998);
});

test('pure EVs are not hybrid, component electric states no fuel, stated forms parse', () => {
  const cases = [
    ['Electric motor', 'electric', null, null, null],
    ['3.0L mild hybrid petrol, Electric Auxiliary Compressor', 'petrol', true, null, null],
    ['petrol engine, no electric motor', 'petrol', null, null, null],
    ['diesel-electric hybrid', 'diesel', true, null, null],
    ['Gas I4', 'petrol', null, null, 4],
    ['2.0L V-6 petrol', 'petrol', null, null, 6],
    ['inline four cylinder petrol', 'petrol', null, null, 4],
    ['1998.500 cc petrol', 'petrol', null, null, null],
    ['1.6L or 1600 cc petrol', 'petrol', null, null, null],
    ['1.6L (1600 cc) or 2.0L petrol', 'petrol', null, null, null],
  ];
  for (const [engine, fuel, hybrid, cc, cylinders] of cases) {
    const b = structuredClone(batch);
    b.ready = [structuredClone(b.ready[0])];
    b.ready[0].engine = engine;
    const car = convertManufacturerBatch(b).file.cars[0];
    assert.equal(car.engine.fuel_type, fuel, engine);
    assert.equal(car.engine.hybrid, hybrid, engine);
    assert.equal(car.engine.displacement_cc, cc, engine);
    assert.equal(car.engine.cylinders, cylinders, engine);
  }
});

test('placeholder identity and non-object ready records refuse', () => {
  for (const patch of [
    { engine: 'unknown' },
    { engine: 'missing' },
    { make: 'unknown' },
    { model: 'n/a' },
  ]) {
    const b = structuredClone(batch);
    b.ready = [{ ...structuredClone(b.ready[0]), ...patch }];
    assert.throws(() => convertManufacturerBatch(b), /placeholder/, JSON.stringify(patch));
  }
  const b = structuredClone(batch);
  b.ready = [null];
  assert.throws(() => convertManufacturerBatch(b), /every ready record must be an object/);
});

test('signed URLs in converted fields and placeholder identities refuse', () => {
  for (const patch of [
    { power: '200 hp https://example.com/spec?token=abc' },
    { engine: '---' },
    { engine: 'TBD' },
    { model: 'TBD' },
  ]) {
    const b = structuredClone(batch);
    b.ready = [{ ...structuredClone(b.ready[0]), ...patch }];
    assert.throws(
      () => convertManufacturerBatch(b),
      /non-public URL|placeholder/,
      JSON.stringify(patch),
    );
  }
  const b = structuredClone(batch);
  b.ready = [{ ...structuredClone(b.ready[0]), trim: 'N/A' }];
  const car = convertManufacturerBatch(b).file.cars[0];
  assert.equal(car.trim, null);
  assert.ok(car.missing.includes('trim'));
});

test('Arabic-Indic digits, placeholder phrases and contradictory states refuse', () => {
  const held = structuredClone(batch);
  held.ready = [
    {
      ...structuredClone(batch.ready[0]),
      make: 'Toyota',
      model: 'Corolla 2',
      trim: null,
      year: 2024,
    },
  ];
  held.partial = [{ make: 'Toyota', model: 'Corolla ٢', year: 2024 }];
  assert.throws(() => convertManufacturerBatch(held), /also appears in partial/);

  const twin = structuredClone(batch);
  twin.ready = [
    {
      ...structuredClone(batch.ready[0]),
      make: 'Toyota',
      model: 'Corolla 2',
      trim: null,
      year: 2024,
    },
    {
      ...structuredClone(batch.ready[0]),
      make: 'Toyota',
      model: 'Corolla ٢',
      trim: null,
      year: 2024,
    },
  ];
  assert.throws(() => convertManufacturerBatch(twin), /one folded identity/);

  for (const patch of [
    { make: 'Unknown Motors' },
    { model: 'TBD Edition' },
    { engine: 'unknown engine petrol' },
    { status: 'pending' },
    { catalogue_eligible: false },
    { documented: false },
    { held_twin: { make: 'Toyota', model: 'Corolla', year: 2024 } },
  ]) {
    const b = structuredClone(batch);
    b.ready = [{ ...structuredClone(batch.ready[0]), ...patch }];
    assert.throws(
      () => convertManufacturerBatch(b),
      /placeholder|contradictory|nested held|unknown field/,
      JSON.stringify(patch),
    );
  }
  const trim = structuredClone(batch);
  trim.ready = [{ ...structuredClone(batch.ready[0]), trim: 'unknown trim' }];
  assert.equal(convertManufacturerBatch(trim).file.cars[0].trim, null);
});

test('explicit rejection states in ready refuse, string false included', () => {
  for (const patch of [
    { status: 'rejected' },
    { status: 'not ready' },
    { catalogue_eligible: 'false' },
    { documented: 'false' },
  ]) {
    const b = structuredClone(batch);
    b.ready = [{ ...structuredClone(batch.ready[0]), ...patch }];
    assert.throws(() => convertManufacturerBatch(b), /contradictory/, JSON.stringify(patch));
  }
  const rejectedBatch = structuredClone(batch);
  rejectedBatch.status = 'rejected';
  assert.throws(() => convertManufacturerBatch(rejectedBatch), /cannot convert/);
  const gateFalse = structuredClone(batch);
  gateFalse.gate = { documented: 'false' };
  assert.throws(() => convertManufacturerBatch(gateFalse), /documented:false/);
});

test('unknown ready fields refuse instead of converting around a stated hold', () => {
  for (const patch of [{ held: true }, { eligible: false }, { aliases: ['Optra'] }]) {
    const b = structuredClone(batch);
    b.ready = [{ ...structuredClone(batch.ready[0]), ...patch }];
    assert.throws(() => convertManufacturerBatch(b), /unknown field/, JSON.stringify(patch));
  }
});

test('a glued brand prefix does not escape the held-twin gate', () => {
  const held = structuredClone(batch);
  held.ready[0].make = 'Chevrolet';
  held.ready[0].model = 'ChevyCruze';
  const twin = structuredClone(held.ready[0]);
  twin.model = 'Cruze';
  held.partial = [twin];
  assert.throws(() => convertManufacturerBatch(held), /also appears in partial/);
});

test('held twin blocks glued model with extended trim', () => {
  const held = structuredClone(batch);
  held.ready[0].make = 'Chevrolet';
  held.ready[0].model = 'ChevroletCruze';
  held.ready[0].trim = 'LS Life';
  const twin = structuredClone(held.ready[0]);
  twin.model = 'Cruze';
  twin.trim = 'LS';
  held.partial = [twin];
  assert.throws(() => convertManufacturerBatch(held), /also appears in partial/);
});

test('held twin with body/year folded into the model blocks ready, no trim stated', () => {
  for (const readyModel of ['Corolla Sedan', 'Corolla 2024', 'LS Corolla', 'Corolla Mk8']) {
    const held = structuredClone(batch);
    held.ready = [{ ...structuredClone(batch.ready[0]), make: 'Toyota', model: readyModel }];
    delete held.ready[0].trim;
    held.partial = [{ make: 'Toyota', model: 'Corolla', year: held.ready[0].year }];
    assert.throws(() => convertManufacturerBatch(held), /also appears in partial/, readyModel);
  }
});
