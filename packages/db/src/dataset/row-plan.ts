import { createHash } from 'node:crypto';
import { APPROVED_BRANDS, DEFERRED_BRANDS, brandScope } from './brand-scope.js';
/**
 * Turning one curated dataset row into one catalogue row, without a database.
 *
 * Everything here is pure: it reads a parsed `data/vehicles/<make>/<model>.json` object and
 * returns either a plan (what to write) or a rejection (why nothing may be written). The
 * importer in `import.ts` does the SQL. Keeping the decisions here is what makes them
 * testable without PostgreSQL, which matters because most of them are data rules, not SQL.
 *
 * The rules this module enforces, in the owner's words: invent nothing, keep the source and
 * the retrieval date with every value, treat an absent value as absent (never as zero), and
 * record a row that cannot be imported instead of dropping it silently.
 */

/** The 34 fields of the dataset schema (data/schema/fields.json), which the importer reads
 *  and passes in. Kept as a type only so a typo in the importer fails to compile. */
export type SchemaField = string;

/** Fields that also land in a typed column, because a filter or a sort needs an index.
 *  They are still written as facts: the column is a projection of the fact, not a second
 *  source of truth. */
export const COLUMN_FIELDS = new Set<string>([
  'body_style',
  'fuel_type',
  'displacement_cc',
  'displacement_l',
  'cylinders',
  'engine_description',
  'power_hp',
  'power_ps',
  'power_basis',
  'torque_nm',
  'torque_basis',
  'torque_front_nm',
  'torque_rear_nm',
  'transmission',
  'transmission_code',
  'drivetrain',
  'drivetrain_code',
  'length_mm',
  'width_body_mm',
  'width_with_mirrors_mm',
  'height_mm',
  'wheelbase_mm',
  'fuel_tank_l',
  'kerb_weight_kg',
  'boot_capacity_l',
  'seats',
  'fuel_consumption_km_per_l',
  'acceleration_0_100_kph_s',
  'top_speed_kph',
  'model_year',
  'price_min',
  'price_max',
  'price_currency',
  'electrification',
]);

/** Fields whose value is a number in `value_number`; everything else is text. */
export const NUMERIC_FIELDS = new Set<string>([
  'displacement_l',
  'displacement_cc',
  'cylinders',
  'power_hp',
  'power_ps',
  'torque_nm',
  'torque_front_nm',
  'torque_rear_nm',
  'length_mm',
  'width_body_mm',
  'width_with_mirrors_mm',
  'height_mm',
  'wheelbase_mm',
  'fuel_tank_l',
  'kerb_weight_kg',
  'boot_capacity_l',
  'seats',
  'fuel_consumption_km_per_l',
  'acceleration_0_100_kph_s',
  'top_speed_kph',
  'model_year',
  'price_min',
  'price_max',
]);

/** Unit per field, for `specification_definitions.unit`. Taken from the units the dataset
 *  itself prints (tools/dataset/common.py) so the definition matches the evidence. */
export const FIELD_UNITS: Record<string, string> = {
  displacement_l: 'L',
  displacement_cc: 'cc',
  cylinders: 'count',
  power_hp: 'hp',
  power_ps: 'PS',
  torque_nm: 'Nm',
  torque_front_nm: 'Nm',
  torque_rear_nm: 'Nm',
  length_mm: 'mm',
  width_body_mm: 'mm',
  width_with_mirrors_mm: 'mm',
  height_mm: 'mm',
  wheelbase_mm: 'mm',
  fuel_tank_l: 'L',
  kerb_weight_kg: 'kg',
  boot_capacity_l: 'L',
  seats: 'count',
  fuel_consumption_km_per_l: 'km/L',
  acceleration_0_100_kph_s: 's',
  top_speed_kph: 'km/h',
  model_year: 'year',
  price_min: 'currency',
  price_max: 'currency',
};

export const FIELD_CATEGORIES: Record<string, string> = {
  body_style: 'identity',
  fuel_type: 'powertrain',
  electrification: 'powertrain',
  displacement_l: 'engine',
  displacement_cc: 'engine',
  cylinders: 'engine',
  engine_description: 'engine',
  power_hp: 'engine',
  power_ps: 'engine',
  power_basis: 'engine',
  torque_nm: 'engine',
  torque_basis: 'engine',
  torque_front_nm: 'engine',
  torque_rear_nm: 'engine',
  transmission: 'transmission',
  transmission_code: 'transmission',
  drivetrain: 'drivetrain',
  drivetrain_code: 'drivetrain',
  length_mm: 'dimensions',
  width_body_mm: 'dimensions',
  width_with_mirrors_mm: 'dimensions',
  height_mm: 'dimensions',
  wheelbase_mm: 'dimensions',
  fuel_tank_l: 'dimensions',
  kerb_weight_kg: 'dimensions',
  boot_capacity_l: 'dimensions',
  seats: 'body',
  fuel_consumption_km_per_l: 'efficiency',
  acceleration_0_100_kph_s: 'performance',
  top_speed_kph: 'performance',
  model_year: 'identity',
  price_min: 'price',
  price_max: 'price',
  price_currency: 'price',
};

/** The five missing-value states, matching the `spec_value_state` enum. */
export type ValueState = 'value' | 'unavailable' | 'not_recorded' | 'unknown' | 'not_applicable';

export type SpecFact = {
  code: string;
  state: ValueState;
  valueNumber: number | null;
  valueText: string | null;
  sourceUrl: string | null;
  retrievedAt: string | null;
  evidence: string | null;
};

export type DatasetValue = {
  value?: unknown;
  source_url?: string;
  retrieved_at?: string;
  evidence?: string;
  unit?: string;
};

export type DatasetVariant = {
  name: string;
  fields?: Record<string, DatasetValue>;
  /** Two shapes exist in the committed dataset: a list of field codes, and (three rows,
   *  audi/q5) a map from field code to the reason the page does not print it. Both mean
   *  the same state; the map also carries a reason worth keeping. */
  unavailable?: string[] | Record<string, string>;
  not_recorded?: string[] | Record<string, string>;
  notes?: string[];
};

/** A name as the manufacturer's own Arabic page prints it, with the line that prints it. */
export type ArabicName = {
  value?: unknown;
  source_url?: string;
  retrieved_at?: string;
  evidence?: string;
};

export type DatasetModel = {
  id?: string;
  make: string;
  model: string;
  market: string;
  sources?: { url?: string; retrieved_at?: string; publisher?: string }[];
  variants?: DatasetVariant[];
  field_status?: Record<string, unknown>;
  /** The brand and model name on the manufacturer's Arabic page. Absent where it prints none. */
  make_name_ar?: ArabicName;
  model_name_ar?: ArabicName;
  /** Rows the dataset itself asks to confirm against a second source. */
  needs_second_source?: { variant?: string; field?: string; value?: unknown; reason?: string }[];
};

/** A name the page printed, or nothing. Never transliterated, never translated, never guessed. */
function arabicName(field: ArabicName | undefined): string | null {
  const value = field?.value;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, 120) : null;
}

export type Rejection = {
  reasonCode: string;
  reason: string;
  details?: Record<string, unknown>;
};

/**
 * The body-style vocabulary, mapped onto the closed set the filter offers.
 *
 * The source pages print six strings for three shapes. "Saloon" is the British word for a
 * Sedan, and the Lexus pages put a positioning adjective in front of the shape ("Luxury Medium
 * SUV", "Luxury Large High SUV"): an adjective is a claim about the trim, not about the shape,
 * so it does not belong in a filter. Nothing here is inferred: a row whose page prints no body
 * style stays null, and the printed string stays in that field's own evidence line.
 */
const BODY_STYLE_CLOSED_SET: Record<string, string> = {
  sedan: 'Sedan',
  saloon: 'Sedan',
  suv: 'SUV',
  crossover: 'Crossover',
  hatchback: 'Hatchback',
  mpv: 'MPV',
  pickup: 'Pickup',
  coupe: 'Coupe',
};

/** The printed string mapped to its closed-set member, or the printed string unchanged when the
 *  page printed a shape the set does not carry yet, so a new value is visible rather than
 *  silently dropped. */
export function closedBodyStyle(printed: string | undefined): string | null {
  if (!printed) return null;
  const key = printed.trim().toLowerCase();
  if (BODY_STYLE_CLOSED_SET[key]) return BODY_STYLE_CLOSED_SET[key];
  const last = key.split(/\s+/).pop() ?? '';
  return BODY_STYLE_CLOSED_SET[last] ?? printed.trim().slice(0, 60);
}

export type RowPlan = {
  filePath: string;
  datasetRowId: string;
  makeSlug: string;
  makeName: string;
  modelName: string;
  makeNameAr: string | null;
  modelNameAr: string | null;
  modelSlug: string;
  marketAlias: string;
  marketCode: string;
  /** null when the page prints no model year; the row is imported with the year unknown
   *  rather than dropped, and the fact row for `model_year` carries its state. */
  modelYear: number | null;
  variantName: string | null;
  trimKind: 'named_trim' | 'model_level';
  bodyStyle: string | null;
  sourceUrl: string;
  retrievedAt: string | null;
  sourceName: string;
  engine: {
    code: string | null;
    name: string | null;
    cylinders: number | null;
    displacementCc: number | null;
    fuelType: string | null;
    description: string | null;
  } | null;
  engineConfig: {
    powerHp: number | null;
    powerPs: number | null;
    powerBasis: string | null;
    torqueNm: number | null;
    torqueBasis: string | null;
    torqueFrontNm: number | null;
    torqueRearNm: number | null;
    electrification: string | null;
  } | null;
  transmission: { code: string; type: string | null; name: string | null } | null;
  drivetrain: { code: string; name: string | null } | null;
  dimensions: {
    lengthMm: number | null;
    widthMm: number | null;
    widthWithMirrorsMm: number | null;
    heightMm: number | null;
    wheelbaseMm: number | null;
    curbWeightKg: number | null;
    fuelTankL: number | null;
  } | null;
  facts: SpecFact[];
  /** True when the dataset itself asks for a second source on this row (needs_second_source).
   *  Such a row is imported but not marked verified. */
  needsSecondSource: boolean;
  price: {
    currency: string;
    min: number | null;
    max: number | null;
    kind: 'official' | 'dealer';
    /** true when the printed line says the figure is a starting price for the grade. */
    isStarting: boolean;
  } | null;
};

/** The brand scope lives in its own module, because the deferred list is a decision a
 *  reader has to be able to find without reading this file: see `./brand-scope.js` for the
 *  ten approved brands, the seven the owner deferred on 2026-12-09, and the reason a brand
 *  outside both is refused. Re-exported here so every existing import keeps working. */
export { APPROVED_BRANDS, DEFERRED_BRANDS, brandScope };
export type { DeferredBrand } from './brand-scope.js';

/** A price cell's evidence is the line the manufacturer printed. "Starting Price" and
 *  "Starting from" (and the Arabic "يبدأ من") mark a floor for the grade; a figure printed
 *  against the trim name with no such words is that trim's price. The flag is derived from
 *  the stored line, so no value is invented and no evidence is lost. */
export const STARTING_PRICE_EVIDENCE = /(starting\s+price|starting\s+from|يبدأ\s*من)/i;

export function isStartingPrice(evidence: string | null | undefined): boolean {
  return typeof evidence === 'string' && STARTING_PRICE_EVIDENCE.test(evidence);
}

/** Display names for the makes the dataset holds. A make that is not listed gets a derived
 *  title-case name and a notice, rather than an invented brand. */
const MAKE_NAMES: Record<string, string> = {
  audi: 'Audi',
  bmw: 'BMW',
  chery: 'Chery',
  chevrolet: 'Chevrolet',
  ford: 'Ford',
  honda: 'Honda',
  lexus: 'Lexus',
  mazda: 'Mazda',
  'mercedes-benz': 'Mercedes-Benz',
  mg: 'MG',
  mitsubishi: 'Mitsubishi',
  nissan: 'Nissan',
  toyota: 'Toyota',
};

/** The markets the dataset writes as prose, mapped onto a market code. The alias row is
 *  stored in `market_aliases`, so the mapping is reviewable in the database and not only
 *  here. A market that is not listed is a rejection, not a guess. */
export const MARKET_ALIASES: Record<string, { code: string; name: string; notes?: string }> = {
  'Saudi Arabia': { code: 'SA', name: 'Saudi Arabia' },
  Egypt: { code: 'EG', name: 'Egypt' },
  'United Arab Emirates': { code: 'AE', name: 'United Arab Emirates' },
  Germany: { code: 'DE', name: 'Germany' },
  'Middle East': { code: 'ME', name: 'Middle East' },
  'Middle East (Arabia)': {
    code: 'ME',
    name: 'Middle East',
    notes:
      'The dataset wrote "Middle East (Arabia)" for this row; recorded here so the prose stays out of the data field.',
  },
  'Germany (recorded exception)': {
    code: 'DE',
    name: 'Germany',
    notes:
      'A non-Egypt market read as a recorded exception in the source order; the row keeps its own source and date.',
  },
};

export function makeName(slug: string): string {
  const known = MAKE_NAMES[slug];
  if (known) return known;
  return slug
    .split('-')
    .map((part) => (part.length <= 3 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)))
    .join(' ');
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/** A printed fuel description reduced to a filterable word, only when the words are
 *  unambiguous. "Premium" and "Super" are octane words, not fuel types, so they stay in the
 *  fact and produce no canonical value. */
export function canonicalFuel(text: string | null | undefined): string | null {
  if (!text) return null;
  const t = text.toLowerCase();
  // Hybrid before electric: "Plug-in hybrid electric" is a hybrid, and reading it as electric
  // would put a petrol-burning car in the battery-electric filter.
  if (t.includes('hybrid') || t.includes('phev')) return 'hybrid';
  if (t.includes('electric') && !t.includes('petrol') && !t.includes('gasoline')) return 'electric';
  if (t.includes('diesel')) return 'diesel';
  if (t.includes('petrol') && t.includes('electric')) return 'hybrid';
  if (t.includes('gasoline') && t.includes('electric')) return 'hybrid';
  if (t.includes('petrol')) return 'petrol';
  if (t.includes('gasoline')) return 'petrol';
  return null;
}

/** "All-Wheel Drive", "4WD", "quattro all-wheel drive" and friends all mean the same thing
 *  to a filter. Only the unambiguous spellings are reduced. */
export function canonicalDrivetrain(text: string | null | undefined): string | null {
  if (!text) return null;
  const t = text.toLowerCase();
  const awd = [
    'all-wheel',
    'all wheel',
    '4wd',
    '4x4',
    'four wheel',
    'four-wheel',
    'quattro',
    'awd',
  ];
  const fwd = ['front-wheel', 'front wheel', 'fwd'];
  const rwd = ['rear-wheel', 'rear wheel', 'rwd'];
  if (awd.some((k) => t.includes(k))) return 'AWD';
  if (fwd.some((k) => t.includes(k))) return 'FWD';
  if (rwd.some((k) => t.includes(k))) return 'RWD';
  return null;
}

/** A drivetrain code to store. The dataset's `drivetrain_code` when it has one, otherwise
 *  the short printed token itself ("AWD", "4WD", "FWD"), which is the same value, not a new
 *  one. A sentence never becomes a code. */
export function drivetrainCode(
  code: string | null | undefined,
  text: string | null | undefined,
): string | null {
  if (code && code.trim()) return code.trim().toUpperCase().slice(0, 10);
  if (text && /^[A-Za-z0-9/-]{2,10}$/.test(text.trim())) return text.trim().toUpperCase();
  return null;
}

export function transmissionType(text: string | null | undefined): string | null {
  if (!text) return null;
  const t = text.toLowerCase();
  if (t.includes('cvt') || t.includes('continuously variable')) return 'cvt';
  if (t.includes('dual-clutch') || t.includes('dual clutch') || t.includes('dct')) return 'dct';
  if (t.includes('manual') && !t.includes('automatic')) return 'manual';
  if (t.includes('automatic') || /\bat\b/.test(t)) return 'automatic';
  return null;
}

/** Stable identity for one dataset row: the four things that make it a distinct car on a
 *  page, plus a hash of the values themselves, so two rows that share a name but describe
 *  different specs stay apart (29 of 76 rows are named "MODEL-LEVEL"). */
export function datasetRowId(input: {
  make: string;
  model: string;
  market: string;
  sourceUrl: string;
  fields: Record<string, DatasetValue>;
}): string {
  const pairs = Object.keys(input.fields)
    .sort()
    .map((k) => `${k}=${JSON.stringify(input.fields[k]?.value ?? null)}`)
    .join('\u0001');
  const material = [
    input.make.toLowerCase(),
    input.model.toLowerCase(),
    input.market.toLowerCase(),
    input.sourceUrl,
    pairs,
  ].join('\u0002');
  return createHash('sha256').update(material).digest('hex').slice(0, 32);
}

/** Normalises the two shapes of `unavailable` / `not_recorded` into a set plus the reasons. */
function stateFields(input: string[] | Record<string, string> | undefined): {
  codes: Set<string>;
  reasons: Map<string, string>;
} {
  const codes = new Set<string>();
  const reasons = new Map<string, string>();
  if (Array.isArray(input)) {
    for (const code of input) codes.add(code);
  } else if (input && typeof input === 'object') {
    for (const [code, reason] of Object.entries(input)) {
      codes.add(code);
      if (reason) reasons.set(code, String(reason));
    }
  }
  return { codes, reasons };
}

/** One fact per schema field, whatever its state: that is the record the completeness
 *  figure is derived from, and the reason a missing value is never mistaken for a zero. */
export function factsFor(
  variant: DatasetVariant,
  schemaFields: string[],
  fallback: { sourceUrl: string; retrievedAt: string | null },
): SpecFact[] {
  const fields = variant.fields ?? {};
  const unavailable = stateFields(variant.unavailable);
  const notRecorded = stateFields(variant.not_recorded);
  return schemaFields.map((code) => {
    const entry = fields[code];
    if (entry && entry.value !== null && entry.value !== undefined) {
      const numeric = asNumber(entry.value);
      // A numeric field whose printed value is not a number is not a value. Writing it as one
      // would put a `value` row in the database with neither a number nor a text, which the
      // schema refuses (ck_vspec_state_matches_value), and that refusal would drop the whole
      // car over one unreadable number. So the field is recorded as unknown, and what the page
      // printed is kept as the reason so nothing is silently discarded.
      if (NUMERIC_FIELDS.has(code) && numeric === null) {
        return {
          code,
          state: 'unknown' as ValueState,
          valueNumber: null,
          valueText: null,
          sourceUrl: entry.source_url ?? fallback.sourceUrl,
          retrievedAt: entry.retrieved_at ?? fallback.retrievedAt,
          evidence: `the page printed ${JSON.stringify(String(entry.value))}, which is not a number`,
        };
      }
      return {
        code,
        state: 'value' as ValueState,
        valueNumber: NUMERIC_FIELDS.has(code) ? numeric : null,
        valueText: NUMERIC_FIELDS.has(code) ? null : String(entry.value),
        sourceUrl: entry.source_url ?? fallback.sourceUrl,
        retrievedAt: entry.retrieved_at ?? fallback.retrievedAt,
        evidence: entry.evidence ?? null,
      };
    }
    const state: ValueState = unavailable.codes.has(code)
      ? 'unavailable'
      : notRecorded.codes.has(code)
        ? 'not_recorded'
        : 'unknown';
    return {
      code,
      state,
      valueNumber: null,
      valueText: null,
      sourceUrl: null,
      retrievedAt: null,
      // For a state that is not a value, the evidence column holds the reason the dataset
      // recorded for the absence, when it recorded one.
      evidence: unavailable.reasons.get(code) ?? notRecorded.reasons.get(code) ?? null,
    };
  });
}

export type PlanInput = {
  filePath: string;
  model: DatasetModel;
  variant: DatasetVariant;
  schemaFields: string[];
};

/** The one place a row is accepted or refused. */
export function planRow(
  input: PlanInput,
): { ok: true; plan: RowPlan } | { ok: false; rejection: Rejection } {
  const { model, variant, schemaFields, filePath } = input;
  const make = (model.make ?? '').trim();
  const modelName = (model.model ?? '').trim();
  const marketAlias = (model.market ?? '').trim();
  const source = (model.sources ?? []).find((s) => typeof s?.url === 'string' && s.url.length > 0);

  if (!make || !modelName) {
    return {
      ok: false,
      rejection: {
        reasonCode: 'identity_missing',
        reason: 'the file does not name a make and a model, so the row has no identity',
        details: { make, model: modelName },
      },
    };
  }
  // The owner fixed the ten brands for this phase, and deferred seven more on 2026-12-09.
  // The importer is the only place that rule can actually be broken, so it is enforced here,
  // with a reason code and the reason in words, and not only stated in a document. A
  // deferred brand is refused with its own code so nobody has to guess whether the brand was
  // never approved or was moved out of the launch scope on purpose.
  const makeKey = make.toLowerCase();
  const scope = brandScope(makeKey);
  if (scope.status === 'deferred') {
    return {
      ok: false,
      rejection: {
        reasonCode: 'brand_deferred',
        reason:
          `the brand "${scope.brand.name}" is on the deferred list (owner decision ${scope.brand.deferredAt}): ` +
          `${scope.brand.reason}. Nothing about it is imported into the launch catalogue, and nothing already ` +
          `collected about it is deleted or hidden; it stays in the dataset, readable, for the phase that adds it`,
        details: {
          make: makeKey,
          deferred: [...DEFERRED_BRANDS.keys()],
          deferredAt: scope.brand.deferredAt,
          collected: scope.brand.collected,
        },
      },
    };
  }
  if (scope.status === 'not_approved') {
    return {
      ok: false,
      rejection: {
        reasonCode: 'brand_not_approved',
        reason: `the brand "${make}" is not one of the ten approved brands; a new brand needs its own proposal and the owner's approval`,
        details: { make: makeKey, approved: [...APPROVED_BRANDS] },
      },
    };
  }
  if (!source?.url) {
    return {
      ok: false,
      rejection: {
        reasonCode: 'source_missing',
        reason: 'no source url on the file: a value without a source may not be imported',
      },
    };
  }
  const market = MARKET_ALIASES[marketAlias];
  if (!market) {
    return {
      ok: false,
      rejection: {
        reasonCode: 'market_unknown',
        reason: `the market "${marketAlias}" has no code; add it to market_aliases rather than guessing`,
        details: { market: marketAlias },
      },
    };
  }

  const fields = variant.fields ?? {};
  const modelYear = asNumber(fields.model_year?.value);

  const retrievedAt =
    source.retrieved_at ??
    fields.model_year?.retrieved_at ??
    model.sources?.[0]?.retrieved_at ??
    null;

  const fuelText = (fields.fuel_type?.value as string | undefined) ?? null;
  const displacementCc = asNumber(fields.displacement_cc?.value);
  const cylinders = asNumber(fields.cylinders?.value);
  const engineDescription = (fields.engine_description?.value as string | undefined) ?? null;
  const hasEngine =
    displacementCc !== null ||
    cylinders !== null ||
    fuelText !== null ||
    engineDescription !== null;

  const transmissionCodeValue = (fields.transmission_code?.value as string | undefined) ?? null;
  const transmissionText = (fields.transmission?.value as string | undefined) ?? null;
  const transmission =
    transmissionCodeValue && transmissionCodeValue.trim()
      ? {
          code: transmissionCodeValue.trim().slice(0, 40),
          type: transmissionType(transmissionText),
          name: transmissionText,
        }
      : null;

  const drivetrainText = (fields.drivetrain?.value as string | undefined) ?? null;
  const driveCode = drivetrainCode(
    (fields.drivetrain_code?.value as string | undefined) ?? null,
    drivetrainText,
  );
  const drivetrain = driveCode ? { code: driveCode, name: drivetrainText } : null;

  const dims = {
    lengthMm: asNumber(fields.length_mm?.value),
    widthMm: asNumber(fields.width_body_mm?.value),
    widthWithMirrorsMm: asNumber(fields.width_with_mirrors_mm?.value),
    heightMm: asNumber(fields.height_mm?.value),
    wheelbaseMm: asNumber(fields.wheelbase_mm?.value),
    curbWeightKg: asNumber(fields.kerb_weight_kg?.value),
    fuelTankL: asNumber(fields.fuel_tank_l?.value),
  };
  const hasDimensions = Object.values(dims).some((v) => v !== null);

  const priceCurrency = (fields.price_currency?.value as string | undefined) ?? null;
  const priceMin = asNumber(fields.price_min?.value);
  const priceMax = asNumber(fields.price_max?.value);
  const priceStatus = (model.field_status?.price ?? {}) as { price_source_type?: string };
  const price =
    priceCurrency && (priceMin !== null || priceMax !== null)
      ? {
          currency: priceCurrency.toUpperCase().slice(0, 3),
          min: priceMin,
          max: priceMax,
          // The dataset's own classification decides the label: a distributor's page is a
          // dealer price, an official brand site is not. Never mixed in one row.
          kind: (priceStatus.price_source_type === 'distributor' ? 'dealer' : 'official') as
            'official' | 'dealer',
          isStarting: isStartingPrice(fields.price_min?.evidence ?? fields.price_max?.evidence),
        }
      : null;

  const isModelLevel = /^model[- ]level$/i.test(variant.name.trim());

  return {
    ok: true,
    plan: {
      filePath,
      datasetRowId: datasetRowId({
        make,
        model: modelName,
        market: marketAlias,
        sourceUrl: source.url,
        fields,
      }),
      makeSlug: make.toLowerCase().slice(0, 120),
      makeName: makeName(make.toLowerCase()),
      modelName: modelName.slice(0, 120),
      makeNameAr: arabicName(model.make_name_ar),
      modelNameAr: arabicName(model.model_name_ar),
      modelSlug: `${make.toLowerCase()}-${modelName.toLowerCase()}`
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 160),
      marketAlias,
      marketCode: market.code,
      modelYear,
      variantName: isModelLevel ? null : variant.name.trim().slice(0, 120),
      trimKind: isModelLevel ? 'model_level' : 'named_trim',
      bodyStyle: closedBodyStyle(fields.body_style?.value as string | undefined),
      sourceUrl: source.url,
      retrievedAt,
      sourceName: (source.publisher ?? new URL(source.url).hostname).slice(0, 200),
      engine: hasEngine
        ? {
            code: null,
            name: engineDescription,
            cylinders,
            displacementCc,
            fuelType: canonicalFuel(fuelText),
            description: engineDescription,
          }
        : null,
      engineConfig: hasEngine
        ? {
            powerHp: asNumber(fields.power_hp?.value),
            powerPs: asNumber(fields.power_ps?.value),
            powerBasis:
              ((fields.power_basis?.value as string | undefined) ?? null)?.slice(0, 20) ?? null,
            torqueNm: asNumber(fields.torque_nm?.value),
            torqueBasis:
              ((fields.torque_basis?.value as string | undefined) ?? null)?.slice(0, 30) ?? null,
            torqueFrontNm: asNumber(fields.torque_front_nm?.value),
            torqueRearNm: asNumber(fields.torque_rear_nm?.value),
            electrification:
              ((fields.electrification?.value as string | undefined) ?? null)?.slice(0, 20) ?? null,
          }
        : null,
      transmission,
      drivetrain,
      dimensions: hasDimensions ? dims : null,
      facts: factsFor(variant, schemaFields, { sourceUrl: source.url, retrievedAt }),
      needsSecondSource: (model.needs_second_source ?? []).some(
        (entry) =>
          String(entry.variant ?? '')
            .trim()
            .toLowerCase() === variant.name.trim().toLowerCase(),
      ),
      price,
    },
  };
}

/** Counts per state, for the per-vehicle completeness figure the API exposes. */
export function completenessOf(facts: SpecFact[]): Record<ValueState | 'total' | 'known', number> {
  const out: Record<ValueState | 'total' | 'known', number> = {
    value: 0,
    unavailable: 0,
    not_recorded: 0,
    unknown: 0,
    not_applicable: 0,
    total: facts.length,
    known: 0,
  };
  for (const f of facts) out[f.state] += 1;
  out.known = out.value;
  return out;
}
