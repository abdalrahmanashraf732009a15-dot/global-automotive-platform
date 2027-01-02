/**
 * The nine-decision car-spec schema contract (reviewer decisions, 2026-12-31).
 *
 * This module is the import gate's half of migration 0064: the database holds
 * the canonical columns and CHECKs, and this file holds the written mapping
 * from a source's own words onto those canonical values plus the qualification
 * rules a value must satisfy before it may be called complete. Nothing here
 * invents a value: a source word the mapping does not cover returns null and
 * the caller must stop that field and raise it for a decision, exactly as the
 * decision package requires. The raw source text always belongs in
 * field_provenance.raw_value_text.
 */

export const FUEL_TYPES = [
  'petrol',
  'diesel',
  'hybrid',
  'plug_in_hybrid',
  'electric',
  'hydrogen_fuel_cell',
];
export const ELECTRIFICATIONS = [
  'none',
  'mild_hybrid',
  'full_hybrid',
  'plug_in_hybrid',
  'battery_electric',
  'fuel_cell',
  'range_extender',
];
export const BODY_STYLES = [
  'hatchback',
  'sedan',
  'liftback',
  'coupe',
  'convertible',
  'roadster',
  'wagon',
  'suv',
  'mpv',
  'van',
  'pickup',
  'truck',
  'micro_kei',
  'other_documented',
];
export const SEGMENTS = [
  'city',
  'subcompact',
  'compact',
  'midsize',
  'full_size',
  'luxury',
  'sports',
  'supercar',
  'off_road',
  'commercial',
  'other_documented',
];
export const TRANSMISSION_CODES = [
  'manual',
  'automatic',
  'cvt',
  'dct',
  'amt',
  'single_speed',
  'other_documented',
];
export const DRIVETRAIN_CODES = ['fwd', 'rwd', 'awd', '4wd'];
export const AIRBAG_POSITIONS = [
  'driver_front',
  'passenger_front',
  'side_front',
  'side_rear',
  'curtain',
  'knee_driver',
  'knee_passenger',
  'center_front',
  'other_documented',
];
export const POWER_BASES = ['engine', 'electric_motor', 'combined_system', 'fuel_cell_system'];
export const TORQUE_BASES = [...POWER_BASES, 'front_rear_pair'];
export const MEASUREMENT_CYCLES = [
  'wltp',
  'cltc',
  'epa',
  'nedc',
  'jc08',
  'other_documented',
  'not_stated',
];
export const RESOLUTION_STATUSES = [
  'value_verified',
  'not_published_by_source',
  'not_applicable',
  'derived_value',
  'not_recorded',
  'conflict_open',
];
export const OCTANE_SOURCE_SCALES = ['ron', 'aki'];
export const PARKING_SENSORS_POSITIONS = ['front', 'rear', 'front_and_rear', 'not_stated'];
export const PHONE_CONNECTIONS = ['wired', 'wireless', 'wired_and_wireless', 'not_stated'];
export const POWER_SEATS_SCOPES = ['driver_only', 'front_seats', 'front_and_rear', 'not_stated'];
/** 0050's defined AKI -> RON table; any other pair needs documented conversion. */
export const OCTANE_AKI_TO_RON = { 87: 91, 91: 95, 93: 98 };
export const HYDROGEN_FIELDS = [
  'hydrogen_tank_capacity_kg',
  'hydrogen_tank_count',
  'hydrogen_storage_pressure_bar',
  'fuel_cell_power_kw',
  'hydrogen_range_km',
  'hydrogen_consumption_kg_per_100km',
  'hydrogen_refuel_time_minutes',
];

const fold = (raw) =>
  String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/\s+/g, ' ');

/** Written fuel mapping. "Hybrid" alone is hybrid fuel and nothing more. */
export function mapFuelType(raw) {
  const v = fold(raw);
  const map = {
    petrol: 'petrol',
    gasoline: 'petrol',
    gas: 'petrol',
    'petrol (gasoline)': 'petrol',
    'gasoline (petrol)': 'petrol',
    diesel: 'diesel',
    hybrid: 'hybrid',
    'petrol hybrid': 'hybrid',
    'hybrid petrol': 'hybrid',
    phev: 'plug_in_hybrid',
    'plug-in hybrid': 'plug_in_hybrid',
    'plug in hybrid': 'plug_in_hybrid',
    plug_in_hybrid: 'plug_in_hybrid',
    electric: 'electric',
    electricity: 'electric',
    bev: 'electric',
    ev: 'electric',
    'battery electric': 'electric',
    fcev: 'hydrogen_fuel_cell',
    'fuel cell': 'hydrogen_fuel_cell',
    hydrogen: 'hydrogen_fuel_cell',
    'hydrogen fuel cell': 'hydrogen_fuel_cell',
    hydrogen_fuel_cell: 'hydrogen_fuel_cell',
  };
  return map[v] ?? null;
}

/**
 * Written electrification mapping. A bare "hybrid" deliberately returns null:
 * it does not distinguish mild from full, and guessing would be a decision
 * nobody made.
 */
export function mapElectrification(raw) {
  const v = fold(raw).replace(/-/g, ' ');
  const map = {
    none: 'none',
    'mild hybrid': 'mild_hybrid',
    mild_hybrid: 'mild_hybrid',
    mhev: 'mild_hybrid',
    'full hybrid': 'full_hybrid',
    full_hybrid: 'full_hybrid',
    hev: 'full_hybrid',
    fhev: 'full_hybrid',
    'plug in hybrid': 'plug_in_hybrid',
    plug_in_hybrid: 'plug_in_hybrid',
    phev: 'plug_in_hybrid',
    'battery electric': 'battery_electric',
    battery_electric: 'battery_electric',
    bev: 'battery_electric',
    'fuel cell': 'fuel_cell',
    fuel_cell: 'fuel_cell',
    fcev: 'fuel_cell',
    'range extender': 'range_extender',
    range_extender: 'range_extender',
    erev: 'range_extender',
  };
  return map[v] ?? null;
}

/** Body mapping; crossover is an suv with a subtype, never a rival body. */
export function mapBodyStyle(raw) {
  const v = fold(raw);
  if (v === 'crossover' || v === 'cuv' || v === 'crossover utility vehicle') {
    return { bodyStyle: 'suv', bodySubtype: 'crossover' };
  }
  const map = {
    hatchback: 'hatchback',
    sedan: 'sedan',
    saloon: 'sedan',
    liftback: 'liftback',
    coupe: 'coupe',
    coupé: 'coupe',
    convertible: 'convertible',
    cabriolet: 'convertible',
    roadster: 'roadster',
    wagon: 'wagon',
    estate: 'wagon',
    'station wagon': 'wagon',
    'station wagon (estate)': 'wagon',
    suv: 'suv',
    'suv (sport utility vehicle)': 'suv',
    'sport utility vehicle': 'suv',
    mpv: 'mpv',
    minivan: 'mpv',
    'mini van': 'mpv',
    van: 'van',
    pickup: 'pickup',
    'pickup truck': 'pickup',
    'pick-up': 'pickup',
    truck: 'truck',
    micro: 'micro_kei',
    kei: 'micro_kei',
    'micro/kei': 'micro_kei',
    micro_kei: 'micro_kei',
    other_documented: 'other_documented',
  };
  const bodyStyle = map[v];
  return bodyStyle ? { bodyStyle, bodySubtype: null } : null;
}

/** Segment is editorial and separate: only its own canonical words map. */
export function mapSegment(raw) {
  const v = fold(raw).replace(/[-\s]+/g, '_');
  return SEGMENTS.includes(v) ? v : null;
}

export function mapDrivetrainCode(raw) {
  const v = fold(raw);
  const map = {
    fwd: 'fwd',
    'front wheel drive': 'fwd',
    'front-wheel drive': 'fwd',
    rwd: 'rwd',
    'rear wheel drive': 'rwd',
    'rear-wheel drive': 'rwd',
    awd: 'awd',
    'all wheel drive': 'awd',
    'all-wheel drive': 'awd',
    '4wd': '4wd',
    'four wheel drive': '4wd',
    'four-wheel drive': '4wd',
  };
  return map[v] ?? null;
}

/**
 * Alias normalisation, the same rule the database function applies: fold
 * case and Arabic letter variants, strip diacritics/tashkeel, then remove
 * every space and punctuation mark so spelling variants collide visibly
 * instead of creating a second model.
 */
export function normalizeAlias(raw) {
  return String(raw ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

const blank = (v) => v == null || (typeof v === 'string' && v.trim() === '');

/** One field_provenance record, judged by decision 1. Returns problems[]. */
export function validateProvenance(p) {
  const problems = [];
  if (!p || typeof p !== 'object') return ['provenance record is required'];
  if (blank(p.entityType)) problems.push('entityType is required');
  if (blank(p.entityId)) problems.push('entityId is required');
  if (blank(p.fieldCode)) problems.push('fieldCode is required');
  if (!RESOLUTION_STATUSES.includes(p.resolutionStatus)) {
    problems.push(`resolutionStatus must be one of ${RESOLUTION_STATUSES.join(', ')}`);
    return problems;
  }
  const sourced = ['value_verified', 'not_published_by_source'].includes(p.resolutionStatus);
  if (sourced) {
    if (blank(p.sourceId)) problems.push(`${p.resolutionStatus} requires sourceId`);
    if (blank(p.sourceUrl)) problems.push(`${p.resolutionStatus} requires sourceUrl`);
    if (blank(p.retrievedAt)) problems.push(`${p.resolutionStatus} requires retrievedAt`);
    if (blank(p.evidenceText)) problems.push(`${p.resolutionStatus} requires evidenceText`);
  }
  if (p.resolutionStatus === 'derived_value') {
    if (blank(p.derivationRule)) problems.push('derived_value requires derivationRule');
    if (blank(p.derivationSourceProvenanceId)) {
      problems.push('derived_value requires a documented source value');
    }
  }
  if (p.resolutionStatus === 'not_applicable' && blank(p.notApplicableReason)) {
    problems.push('not_applicable requires notApplicableReason');
  }
  if (p.fieldCode === 'model_name_ar' && p.resolutionStatus === 'value_verified') {
    if (!['official_arabic', 'editorial_transliteration'].includes(p.originCode)) {
      problems.push(
        'model_name_ar requires originCode official_arabic or editorial_transliteration',
      );
    }
  }
  return problems;
}

const qualifiedCycle = (v) => MEASUREMENT_CYCLES.includes(v) && v !== 'not_stated';

/**
 * Qualification gate for one configuration-shaped record (snake_case fields,
 * as stored). A value can be stored unqualified (cycle not_stated, a charge
 * time with no conditions) but it is then reported here and may not be
 * counted complete or compared. Returns problems[]; empty means qualified.
 */
export function validateQualifiedSpec(r) {
  const problems = [];
  const has = (k) => r[k] != null && r[k] !== '';

  for (const [field, set] of [
    ['fuel_type', FUEL_TYPES],
    ['electrification', ELECTRIFICATIONS],
    ['body_style', BODY_STYLES],
    ['segment', SEGMENTS],
    ['transmission_code', TRANSMISSION_CODES],
    ['drivetrain_code', DRIVETRAIN_CODES],
    ['power_basis', POWER_BASES],
    ['torque_basis', TORQUE_BASES],
  ]) {
    if (has(field) && !set.includes(r[field])) {
      problems.push(`${field}=${JSON.stringify(r[field])} is outside the canonical set`);
    }
    if (
      r[field] === 'other_documented' &&
      (blank(r.other_documented_reason) || blank(r.approved_by))
    ) {
      problems.push(`${field}=other_documented requires a documented reason and reviewer approval`);
    }
  }
  if (Array.isArray(r.airbag_positions)) {
    for (const pos of r.airbag_positions) {
      if (!AIRBAG_POSITIONS.includes(pos)) problems.push(`airbag_positions contains ${pos}`);
    }
  }
  // Fuel and electrification must not contradict each other.
  const conflicts = [
    ['electric', ['none', 'mild_hybrid', 'full_hybrid', 'plug_in_hybrid', 'fuel_cell']],
    ['hydrogen_fuel_cell', ['none', 'mild_hybrid', 'full_hybrid', 'battery_electric']],
    ['petrol', ['battery_electric', 'fuel_cell']],
    ['diesel', ['battery_electric', 'fuel_cell']],
  ];
  for (const [fuel, bad] of conflicts) {
    if (r.fuel_type === fuel && bad.includes(r.electrification)) {
      problems.push(`fuel_type=${fuel} conflicts with electrification=${r.electrification}`);
    }
  }

  if (has('width_with_mirrors_mm') && blank(r.width_mirrors_state)) {
    problems.push(
      'width_with_mirrors_mm requires width_mirrors_state (open, folded or not_stated)',
    );
  }
  const consumption = [
    'consumption_city_l_per_100km',
    'consumption_highway_l_per_100km',
    'consumption_combined_l_per_100km',
    'fuel_consumption_km_per_l',
  ].some(has);
  if (consumption && !qualifiedCycle(r.consumption_cycle)) {
    problems.push('consumption value has no qualified consumption_cycle');
  }
  if (has('electric_range_km') && !qualifiedCycle(r.electric_range_cycle)) {
    problems.push('electric_range_km has no qualified electric_range_cycle');
  }
  if (
    has('battery_capacity_kwh') &&
    !has('battery_capacity_gross_kwh') &&
    !has('battery_capacity_usable_kwh')
  ) {
    problems.push('legacy battery_capacity_kwh has no gross/usable basis');
  }
  for (const side of ['ac', 'dc']) {
    if (has(`charge_time_${side}_${side === 'ac' ? 'hours' : 'minutes'}`)) {
      if (
        !has(`charge_${side}_power_kw`) ||
        !has(`charge_${side}_soc_from_pct`) ||
        !has(`charge_${side}_soc_to_pct`)
      ) {
        problems.push(`charge_time_${side} has no documented power and SOC window`);
      }
    }
    const from = r[`charge_${side}_soc_from_pct`];
    const to = r[`charge_${side}_soc_to_pct`];
    if (from != null && to != null && !(from >= 0 && to <= 100 && from < to)) {
      problems.push(`charge_${side} SOC window must satisfy 0 <= from < to <= 100`);
    }
  }
  if (r.electrification === 'fuel_cell' || r.fuel_type === 'hydrogen_fuel_cell') {
    for (const field of HYDROGEN_FIELDS) {
      const resolved = r.resolutions?.[field];
      if (!has(field) && !['not_published_by_source', 'not_applicable'].includes(resolved)) {
        problems.push(`hydrogen field ${field} is unresolved`);
      }
    }
    if (has('hydrogen_range_km') && !qualifiedCycle(r.hydrogen_range_cycle)) {
      problems.push('hydrogen_range_km has no qualified hydrogen_range_cycle');
    }
    if (has('hydrogen_consumption_kg_per_100km') && !qualifiedCycle(r.hydrogen_consumption_cycle)) {
      problems.push('hydrogen consumption has no qualified hydrogen_consumption_cycle');
    }
  }
  if ((has('power_hp') || has('power_kw') || has('power_ps')) && blank(r.power_basis)) {
    problems.push('power value has no power_basis');
  }
  if (has('torque_nm') && blank(r.torque_basis)) {
    problems.push('torque value has no torque_basis');
  }
  // 0065, closing 0050: octane only beside a documented petrol fuel, with
  // its raw figure, scale and conversion structured beside the rating.
  if (has('octane_rating')) {
    const petrol =
      ['petrol', 'hybrid', 'plug_in_hybrid'].includes(r.fuel_type) ||
      (r.electrification === 'range_extender' && ['petrol', 'electric'].includes(r.fuel_type));
    if (!petrol) {
      problems.push('octane_rating requires a documented petrol fuel');
    }
    if (!has('octane_source_scale')) {
      problems.push('octane_rating has no octane_source_scale (legacy unqualified)');
    } else if (!OCTANE_SOURCE_SCALES.includes(r.octane_source_scale)) {
      problems.push(
        `octane_source_scale=${JSON.stringify(r.octane_source_scale)} is outside the canonical set`,
      );
    } else if (r.octane_source_scale === 'ron') {
      if (
        r.octane_converted !== false ||
        Number(r.octane_source_value) !== Number(r.octane_rating)
      ) {
        problems.push('a RON octane figure is quoted unconverted and equals octane_rating');
      }
    } else if (r.octane_converted !== true) {
      problems.push('an AKI octane figure must be marked converted');
    } else if (OCTANE_AKI_TO_RON[Number(r.octane_source_value)] !== Number(r.octane_rating)) {
      problems.push(
        'AKI octane conversion is outside the defined table and needs individually documented conversion',
      );
    }
  } else if (has('octane_source_value') || has('octane_source_scale') || has('octane_converted')) {
    problems.push('octane qualifier without octane_rating');
  }
  // Equipment qualifiers sit beside a true boolean only, and a true
  // boolean with a NULL/not_stated qualifier is unqualified (0065).
  for (const [flag, qualifier, set] of [
    ['parking_sensors', 'parking_sensors_position', PARKING_SENSORS_POSITIONS],
    ['apple_carplay', 'apple_carplay_connection', PHONE_CONNECTIONS],
    ['android_auto', 'android_auto_connection', PHONE_CONNECTIONS],
    ['power_seats', 'power_seats_scope', POWER_SEATS_SCOPES],
  ]) {
    if (has(qualifier) && !set.includes(r[qualifier])) {
      problems.push(`${qualifier}=${JSON.stringify(r[qualifier])} is outside the canonical set`);
    }
    if (has(qualifier) && r[flag] !== true) {
      problems.push(`${qualifier} requires ${flag} = true`);
    }
    if (r[flag] === true && (!has(qualifier) || r[qualifier] === 'not_stated')) {
      problems.push(`${flag} has no qualified ${qualifier}`);
    }
  }
  if (
    has('battery_capacity_gross_kwh') &&
    has('battery_capacity_usable_kwh') &&
    Number(r.battery_capacity_usable_kwh) > Number(r.battery_capacity_gross_kwh)
  ) {
    problems.push('usable battery capacity is larger than gross capacity');
  }
  if (Array.isArray(r.airbag_positions)) {
    if (r.airbag_count === 0) {
      problems.push('airbag_positions beside airbag_count = 0');
    }
    if (new Set(r.airbag_positions).size !== r.airbag_positions.length) {
      problems.push('airbag_positions repeats a position code');
    }
  }
  return problems;
}

/** The one allowed consumption conversion: same cycle, unit direction only. */
export function convertConsumptionKmPerL(kmPerL) {
  if (!(kmPerL > 0)) throw new Error('kmPerL must be positive');
  return { value: 100 / kmPerL, derived: true, rule: 'l_per_100km = 100 / km_per_l, same cycle' };
}
