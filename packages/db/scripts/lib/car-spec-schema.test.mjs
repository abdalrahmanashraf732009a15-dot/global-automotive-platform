import assert from 'node:assert/strict';
import test from 'node:test';
import {
  convertConsumptionKmPerL,
  mapBodyStyle,
  mapDrivetrainCode,
  mapElectrification,
  mapFuelType,
  mapSegment,
  normalizeAlias,
  validateProvenance,
  validateQualifiedSpec,
} from './car-spec-schema.mjs';

test('written mappings land on canonical values and refuse the rest', () => {
  assert.equal(mapFuelType('Gasoline'), 'petrol');
  assert.equal(mapFuelType('Petrol'), 'petrol');
  assert.equal(mapFuelType('BEV'), 'electric');
  assert.equal(mapFuelType('PHEV'), 'plug_in_hybrid');
  assert.equal(mapFuelType('FCEV'), 'hydrogen_fuel_cell');
  assert.equal(mapFuelType('Premium'), null);
  // Hybrid alone gives fuel, never electrification.
  assert.equal(mapFuelType('Hybrid'), 'hybrid');
  assert.equal(mapElectrification('Hybrid'), null);
  assert.equal(mapElectrification('MHEV'), 'mild_hybrid');
  assert.deepEqual(mapBodyStyle('Crossover'), { bodyStyle: 'suv', bodySubtype: 'crossover' });
  assert.deepEqual(mapBodyStyle('Estate'), { bodyStyle: 'wagon', bodySubtype: null });
  assert.deepEqual(mapBodyStyle('Minivan'), { bodyStyle: 'mpv', bodySubtype: null });
  assert.equal(mapBodyStyle('four-door'), null);
  assert.equal(mapSegment('luxury'), 'luxury');
  assert.equal(mapSegment('sedan'), null);
  assert.equal(mapSegment('suv'), null);
  assert.equal(mapDrivetrainCode('All wheel drive'), 'awd');
  assert.equal(mapDrivetrainCode('Four wheel drive'), '4wd');
});

test('alias normalisation folds spelling variants onto one key', () => {
  assert.equal(normalizeAlias('Land Cruiser'), normalizeAlias('land-cruiser'));
  assert.equal(normalizeAlias('تويوتا'), normalizeAlias('تُويوتا'));
  assert.notEqual(normalizeAlias('Corolla'), normalizeAlias('Camry'));
});

test('provenance gate: sourced, derived and not-applicable states', () => {
  const base = { entityType: 'vehicle_configuration', entityId: 'x', fieldCode: 'power_hp' };
  assert.ok(validateProvenance({ ...base, resolutionStatus: 'value_verified' }).length >= 4);
  assert.deepEqual(
    validateProvenance({
      ...base,
      resolutionStatus: 'not_published_by_source',
      sourceId: 's',
      sourceUrl: 'https://example.test/spec',
      retrievedAt: '2026-12-31',
      evidenceText: 'page read; no power figure printed',
    }),
    [],
  );
  assert.ok(validateProvenance({ ...base, resolutionStatus: 'derived_value' }).length === 2);
  assert.ok(validateProvenance({ ...base, resolutionStatus: 'not_applicable' }).length === 1);
  assert.ok(
    validateProvenance({
      entityType: 'vehicle_model',
      entityId: 'x',
      fieldCode: 'model_name_ar',
      resolutionStatus: 'value_verified',
      sourceId: 's',
      sourceUrl: 'https://example.test',
      retrievedAt: '2026-12-31',
      evidenceText: 'name',
    }).some((p) => p.includes('originCode')),
  );
});

test('qualification gate: cycles, battery basis, charging, hydrogen, bases', () => {
  assert.ok(
    validateQualifiedSpec({ consumption_combined_l_per_100km: 6.1 }).some((p) =>
      p.includes('consumption_cycle'),
    ),
  );
  assert.deepEqual(
    validateQualifiedSpec({ consumption_combined_l_per_100km: 6.1, consumption_cycle: 'wltp' }),
    [],
  );
  assert.ok(
    validateQualifiedSpec({ battery_capacity_kwh: 58 }).some((p) => p.includes('gross/usable')),
  );
  assert.deepEqual(validateQualifiedSpec({ battery_capacity_usable_kwh: 58 }), []);
  assert.ok(validateQualifiedSpec({ charge_time_dc_minutes: 28 }).some((p) => p.includes('SOC')));
  assert.ok(
    validateQualifiedSpec({
      charge_time_dc_minutes: 28,
      charge_dc_power_kw: 150,
      charge_dc_soc_from_pct: 80,
      charge_dc_soc_to_pct: 10,
    }).some((p) => p.includes('0 <= from')),
  );
  const hydrogen = validateQualifiedSpec({ electrification: 'fuel_cell' });
  assert.equal(hydrogen.filter((p) => p.includes('hydrogen field')).length, 7);
  assert.ok(validateQualifiedSpec({ power_hp: 150 }).some((p) => p.includes('power_basis')));
  assert.ok(
    validateQualifiedSpec({ fuel_type: 'electric', electrification: 'mild_hybrid' }).some((p) =>
      p.includes('conflicts'),
    ),
  );
  assert.ok(
    validateQualifiedSpec({ width_with_mirrors_mm: 2100 }).some((p) =>
      p.includes('width_mirrors_state'),
    ),
  );
  assert.ok(
    validateQualifiedSpec({ body_style: 'other_documented' }).some((p) =>
      p.includes('other_documented'),
    ),
  );
});

test('qualification gate: 0065 octane and equipment qualifiers', () => {
  assert.ok(
    validateQualifiedSpec({ fuel_type: 'diesel', octane_rating: 95 }).some((p) =>
      p.includes('documented petrol'),
    ),
  );
  assert.ok(
    validateQualifiedSpec({ fuel_type: 'petrol', octane_rating: 95 }).some((p) =>
      p.includes('octane_source_scale'),
    ),
  );
  assert.deepEqual(
    validateQualifiedSpec({
      fuel_type: 'petrol',
      octane_rating: 95,
      octane_source_value: 95,
      octane_source_scale: 'ron',
      octane_converted: false,
    }),
    [],
  );
  assert.deepEqual(
    validateQualifiedSpec({
      fuel_type: 'electric',
      electrification: 'range_extender',
      octane_rating: 98,
      octane_source_value: 93,
      octane_source_scale: 'aki',
      octane_converted: true,
    }),
    [],
  );
  assert.ok(
    validateQualifiedSpec({
      fuel_type: 'petrol',
      octane_rating: 98,
      octane_source_value: 94,
      octane_source_scale: 'aki',
      octane_converted: true,
    }).some((p) => p.includes('outside the defined table')),
  );
  assert.ok(
    validateQualifiedSpec({ parking_sensors: true }).some((p) =>
      p.includes('parking_sensors_position'),
    ),
  );
  assert.ok(
    validateQualifiedSpec({ parking_sensors: false, parking_sensors_position: 'rear' }).some((p) =>
      p.includes('requires parking_sensors'),
    ),
  );
  assert.deepEqual(
    validateQualifiedSpec({
      apple_carplay: true,
      apple_carplay_connection: 'wireless',
      power_seats: true,
      power_seats_scope: 'front_seats',
    }),
    [],
  );
  assert.ok(
    validateQualifiedSpec({
      battery_capacity_gross_kwh: 58,
      battery_capacity_usable_kwh: 60,
    }).some((p) => p.includes('larger than gross')),
  );
  assert.ok(
    validateQualifiedSpec({ airbag_count: 0, airbag_positions: ['curtain'] }).some((p) =>
      p.includes('airbag_count = 0'),
    ),
  );
  assert.ok(
    validateQualifiedSpec({ airbag_positions: ['curtain', 'curtain'] }).some((p) =>
      p.includes('repeats'),
    ),
  );
});

test('consumption conversion is same-cycle unit direction only, marked derived', () => {
  const out = convertConsumptionKmPerL(20);
  assert.equal(out.value, 5);
  assert.equal(out.derived, true);
});
