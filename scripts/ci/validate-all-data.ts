/**
 * Whole-dataset quality gate (order 044, WP23).
 *
 * Fifteen checks over `data/vehicles/**\/*.json` and the files exported from it. Each one
 * answers a question the dataset can be wrong about while every single row still looks
 * fine: a value with no source, a source nobody cites, two files claiming one model, a
 * litre figure that is really millilitres, a market string no page knows, an export that
 * was never regenerated after the last edit.
 *
 * Two severities, the same split `tools/dataset/quality.py` uses:
 *   error   the repository contradicts itself or breaks its own schema. The gate fails.
 *   review  a question for a person (a thin make, a market written as prose). Printed,
 *           counted in the report, never a failure on its own.
 *
 * Nothing here decides what is true. It reports what is inconsistent inside this repository
 * and names the file, the variant and the field, so a person can go back to the source page.
 *
 * Usage:
 *   tsx scripts/ci/validate-all-data.ts                  human report, exit 1 on any error
 *   tsx scripts/ci/validate-all-data.ts --json           the same report as JSON
 *   tsx scripts/ci/validate-all-data.ts --write          write apps/web/src/data/data-quality-report.json
 *   tsx scripts/ci/validate-all-data.ts --check          fail when that committed report is stale
 *
 * The report is deterministic: it carries a fingerprint of the input files and no wall-clock
 * time, so `--check` can prove the committed copy still describes the dataset.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const VEHICLES = join(ROOT, 'data', 'vehicles');
const FIELDS_SCHEMA = join(ROOT, 'data', 'schema', 'fields.json');
const EXPORT_DATASET = join(ROOT, 'data', 'export', 'dataset.json');
const EXPORT_COVERAGE = join(ROOT, 'data', 'export', 'coverage.json');
const REPORT_FILE = join(ROOT, 'apps', 'web', 'src', 'data', 'data-quality-report.json');

/** A retrieval date after this is a typo or a broken clock, never a real fetch. Bump on purpose. */
const MAX_RETRIEVED_AT = '2026-12-31';
/** The project's first source was fetched in December 2026; nothing can predate its start. */
const MIN_RETRIEVED_AT = '2025-01-01';
/** Markets the platform launches in. A market string outside this set is a review item. */
const LAUNCH_MARKETS = ['Egypt', 'United Arab Emirates', 'Saudi Arabia', 'Kuwait', 'Qatar'];

/** The unit each measured field is allowed to carry, mirroring tools/dataset/quality.py. */
const ALLOWED_UNITS: Record<string, string[]> = {
  displacement_l: ['L', 'l', 'litre', 'litres', 'liter', 'liters'],
  displacement_cc: ['cc', 'cm3'],
  power_hp: ['hp', 'HP', 'bhp'],
  power_ps: ['PS', 'ps'],
  torque_nm: ['Nm', 'nm'],
  torque_front_nm: ['Nm', 'nm'],
  torque_rear_nm: ['Nm', 'nm'],
  length_mm: ['mm'],
  width_body_mm: ['mm'],
  width_with_mirrors_mm: ['mm'],
  height_mm: ['mm'],
  wheelbase_mm: ['mm'],
  fuel_tank_l: ['L', 'l'],
  kerb_weight_kg: ['kg'],
  boot_capacity_l: ['L', 'l'],
  top_speed_kph: ['km/h', 'kph'],
  acceleration_0_100_kph_s: ['s', 'sec', 'seconds'],
  fuel_consumption_km_per_l: ['km/l', 'km/L'],
};

/**
 * Plausible bounds per measured field. A number outside its bound is not a value the source
 * could have printed for a road car, so it is an error rather than a review item. Bounds are
 * deliberately wide: they catch unit mistakes and typos, they do not second-guess a source.
 */
const RANGES: Record<string, [number, number]> = {
  displacement_l: [0.5, 8.5],
  displacement_cc: [500, 8500],
  cylinders: [2, 16],
  power_hp: [30, 1600],
  power_ps: [30, 1600],
  torque_nm: [40, 2000],
  torque_front_nm: [0, 2000],
  torque_rear_nm: [0, 2000],
  length_mm: [2000, 6800],
  width_body_mm: [1200, 2300],
  width_with_mirrors_mm: [1400, 2600],
  height_mm: [900, 2300],
  wheelbase_mm: [1500, 4200],
  fuel_tank_l: [20, 250],
  seats: [1, 9],
  fuel_consumption_km_per_l: [1, 60],
  kerb_weight_kg: [500, 4000],
  boot_capacity_l: [50, 1500],
  acceleration_0_100_kph_s: [1.5, 30],
  top_speed_kph: [50, 500],
  model_year: [1990, 2028],
  price_min: [1, 100_000_000],
  price_max: [1, 100_000_000],
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** The reserved variant name for figures a source prints for the whole model. */
const MODEL_LEVEL = 'MODEL-LEVEL';
/** A price carries its currency as the unit, written as a three-letter code. */
const CURRENCY_CODE = /^[A-Z]{3}$/;
const PRICE_FIELDS = ['price_min', 'price_max'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/**
 * True when a name carries a character that cannot be seen: a C0 control, DEL, a bidi mark or an
 * isolate. One of those is either a copy-paste accident or an attempt to make the text read
 * differently from how it is stored, and either way it is an error rather than a review item.
 * Written as a loop over code points so the rule is readable without a control character in the
 * source of the check itself.
 */
function hasInvisible(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x1f || code === 0x7f) return true;
    if (code >= 0x200e && code <= 0x200f) return true;
    if (code >= 0x202a && code <= 0x202e) return true;
    if (code >= 0x2066 && code <= 0x2069) return true;
  }
  return false;
}

type Severity = 'error' | 'review';

interface Finding {
  check: string;
  severity: Severity;
  message: string;
}

interface FieldValue {
  value?: unknown;
  source_url?: unknown;
  retrieved_at?: unknown;
  evidence?: unknown;
  unit?: unknown;
}

interface Variant {
  name?: unknown;
  fields?: Record<string, FieldValue>;
}

interface Source {
  url?: unknown;
  retrieved_at?: unknown;
  publisher?: unknown;
  terms_of_use?: { position?: unknown } | unknown;
}

interface Vehicle {
  /** Path relative to the repository root, so a finding is reproducible. */
  file: string;
  /** The make directory the file sits in. */
  dir: string;
  id: unknown;
  make: unknown;
  model: unknown;
  market: unknown;
  sources: Source[];
  variants: Variant[];
}

interface CheckResult {
  id: string;
  title: string;
  /** What the check measured, printed whether it passed or failed. */
  measured: string;
  errors: Finding[];
  review: Finding[];
}

interface Dataset {
  vehicles: Vehicle[];
  /** sha256 over every input file, in sorted path order, so a stale report is provable. */
  fingerprint: string;
  /** Parse failures are errors of their own: a file that does not parse is never silently skipped. */
  unreadable: Finding[];
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir).sort()) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (entry.endsWith('.json')) out.push(path);
  }
  return out;
}

function loadDataset(): Dataset {
  const hash = createHash('sha256');
  const vehicles: Vehicle[] = [];
  const unreadable: Finding[] = [];
  const files = walk(VEHICLES).sort();

  for (const path of files) {
    const file = relative(ROOT, path).split('\\').join('/');
    const raw = readFileSync(path, 'utf8');
    hash.update(`${file}\u0000${raw}\u0000`);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      unreadable.push({
        check: 'files-parse',
        severity: 'error',
        message: `${file} is not valid JSON: ${(error as Error).message}`,
      });
      continue;
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      unreadable.push({
        check: 'files-parse',
        severity: 'error',
        message: `${file} does not hold a JSON object`,
      });
      continue;
    }
    const record = parsed as Record<string, unknown>;
    vehicles.push({
      file,
      dir: basename(dirname(path)),
      id: record.id,
      make: record.make,
      model: record.model,
      market: record.market,
      sources: Array.isArray(record.sources) ? (record.sources as Source[]) : [],
      variants: Array.isArray(record.variants) ? (record.variants as Variant[]) : [],
    });
  }

  // The exported dataset is an input too: a report that ignores it cannot notice a stale export.
  for (const path of [EXPORT_DATASET, EXPORT_COVERAGE]) {
    if (!existsSync(path)) continue;
    hash.update(
      `${relative(ROOT, path).split('\\').join('/')}\u0000${readFileSync(path, 'utf8')}\u0000`,
    );
  }

  return { vehicles, fingerprint: hash.digest('hex'), unreadable };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function fieldEntries(
  vehicle: Vehicle,
): { variant: Variant; name: string; key: string; field: FieldValue }[] {
  const rows: { variant: Variant; name: string; key: string; field: FieldValue }[] = [];
  for (const variant of vehicle.variants) {
    const name = typeof variant?.name === 'string' ? variant.name : '(unnamed variant)';
    const fields = isPlainObject(variant?.fields) ? variant.fields : {};
    for (const key of Object.keys(fields).sort()) {
      rows.push({ variant, name, key, field: fields[key] });
    }
  }
  return rows;
}

function loadFieldVocabulary(): string[] {
  const schema = JSON.parse(readFileSync(FIELDS_SCHEMA, 'utf8')) as { fields?: unknown };
  if (!Array.isArray(schema.fields)) {
    throw new Error(`${relative(ROOT, FIELDS_SCHEMA)} has no "fields" array`);
  }
  return schema.fields.map(String);
}

function isRealDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return false;
  return date.toISOString().slice(0, 10) === value;
}

type Check = (dataset: Dataset) => CheckResult;

const checkFilesParse: Check = (dataset) => {
  const result: CheckResult = {
    id: 'files-parse',
    title: 'every vehicle file parses and holds an object',
    measured: `${walk(VEHICLES).length} file(s) read under data/vehicles`,
    errors: [...dataset.unreadable],
    review: [],
  };
  return result;
};

const checkEnvelope: Check = (dataset) => {
  const errors: Finding[] = [];
  const required = ['id', 'make', 'model', 'market', 'sources', 'variants'] as const;
  for (const vehicle of dataset.vehicles) {
    for (const key of required) {
      const value = (vehicle as unknown as Record<string, unknown>)[key];
      if (value === undefined || value === null || value === '') {
        errors.push({
          check: 'envelope',
          severity: 'error',
          message: `${vehicle.file} has no "${key}"`,
        });
      }
    }
    if (vehicle.make !== vehicle.dir) {
      errors.push({
        check: 'envelope',
        severity: 'error',
        message: `${vehicle.file}: make "${String(vehicle.make)}" is not its directory "${vehicle.dir}"`,
      });
    }
    const stem = basename(vehicle.file, '.json');
    if (vehicle.id !== stem) {
      errors.push({
        check: 'envelope',
        severity: 'error',
        message: `${vehicle.file}: id "${String(vehicle.id)}" is not the file name "${stem}"`,
      });
    }
    if (!Array.isArray(vehicle.sources) || vehicle.sources.length === 0) {
      errors.push({
        check: 'envelope',
        severity: 'error',
        message: `${vehicle.file} cites no source`,
      });
    }
    if (!Array.isArray(vehicle.variants)) {
      errors.push({
        check: 'envelope',
        severity: 'error',
        message: `${vehicle.file} has a "variants" value that is not an array`,
      });
    }
  }
  return {
    id: 'envelope',
    title: 'id, make, model, market, sources and variants exist and agree with the path',
    measured: `${dataset.vehicles.length} model file(s) checked against the required envelope`,
    errors,
    review: [],
  };
};

const checkIdsUnique: Check = (dataset) => {
  const errors: Finding[] = [];
  const byId = new Map<string, string[]>();
  const byModel = new Map<string, string[]>();
  for (const vehicle of dataset.vehicles) {
    const id = String(vehicle.id);
    const model = `${String(vehicle.make)}\u0000${String(vehicle.model).toLowerCase()}`;
    byId.set(id, [...(byId.get(id) ?? []), vehicle.file]);
    byModel.set(model, [...(byModel.get(model) ?? []), vehicle.file]);
  }
  for (const [id, files] of byId) {
    if (files.length > 1) {
      errors.push({
        check: 'ids-unique',
        severity: 'error',
        message: `id "${id}" is used by ${files.length} files: ${files.join(', ')}`,
      });
    }
  }
  for (const [model, files] of byModel) {
    if (files.length > 1) {
      errors.push({
        check: 'ids-unique',
        severity: 'error',
        message: `make/model "${model.split('\u0000').join(' ')}" appears in ${files.length} files: ${files.join(', ')}`,
      });
    }
  }
  return {
    id: 'ids-unique',
    title: 'no two files claim the same id or the same make and model',
    measured: `${byId.size} distinct id(s), ${byModel.size} distinct make/model pair(s)`,
    errors,
    review: [],
  };
};

const checkVariants: Check = (dataset) => {
  const errors: Finding[] = [];
  let total = 0;
  for (const vehicle of dataset.vehicles) {
    if (vehicle.variants.length === 0) {
      errors.push({
        check: 'variants',
        severity: 'error',
        message: `${vehicle.file} has no variant: a model with no trim carries nothing a page can show`,
      });
    }
    const seen = new Map<string, number>();
    for (const variant of vehicle.variants) {
      total += 1;
      const name = typeof variant.name === 'string' ? variant.name.trim() : '';
      if (name === '') {
        errors.push({
          check: 'variants',
          severity: 'error',
          message: `${vehicle.file} has a variant with no name`,
        });
        continue;
      }
      // "MODEL-LEVEL" is the dataset's reserved name for figures a source prints for the whole
      // model rather than one trim, so several blocks in one file may carry it. Every other
      // name is a trim and must be unique.
      if (name !== MODEL_LEVEL) seen.set(name, (seen.get(name) ?? 0) + 1);
      if (!isPlainObject(variant.fields) || Object.keys(variant.fields).length === 0) {
        errors.push({
          check: 'variants',
          severity: 'error',
          message: `${vehicle.file} variant "${name}" carries no field`,
        });
      }
    }
    for (const [name, count] of seen) {
      if (count > 1) {
        errors.push({
          check: 'variants',
          severity: 'error',
          message: `${vehicle.file} names the variant "${name}" ${count} times`,
        });
      }
    }
  }
  return {
    id: 'variants',
    title: 'every model has at least one named, non-empty variant and no name repeats',
    measured: `${total} variant(s) across ${dataset.vehicles.length} model file(s)`,
    errors,
    review: [],
  };
};

const checkProvenanceComplete: Check = (dataset) => {
  const errors: Finding[] = [];
  let fields = 0;
  for (const vehicle of dataset.vehicles) {
    for (const row of fieldEntries(vehicle)) {
      fields += 1;
      const missing = (['source_url', 'retrieved_at', 'evidence'] as const).filter((key) => {
        const value = row.field?.[key];
        return typeof value !== 'string' || value.trim() === '';
      });
      if (missing.length > 0) {
        errors.push({
          check: 'provenance-complete',
          severity: 'error',
          message: `${vehicle.file} variant "${row.name}" field "${row.key}" has no ${missing.join(', ')}`,
        });
      }
    }
  }
  return {
    id: 'provenance-complete',
    title: 'every value carries a source URL, a retrieval date and the evidence it was read from',
    measured: `${fields} field value(s) checked`,
    errors,
    review: [],
  };
};

const checkProvenanceResolves: Check = (dataset) => {
  const errors: Finding[] = [];
  let citations = 0;
  for (const vehicle of dataset.vehicles) {
    const declared = new Set(vehicle.sources.map((source) => String(source?.url ?? '')));
    for (const row of fieldEntries(vehicle)) {
      const url = row.field?.source_url;
      if (typeof url !== 'string' || url === '') continue;
      citations += 1;
      if (!declared.has(url)) {
        errors.push({
          check: 'provenance-resolves',
          severity: 'error',
          message: `${vehicle.file} variant "${row.name}" field "${row.key}" cites ${url}, which is not in its sources list`,
        });
      }
    }
  }
  return {
    id: 'provenance-resolves',
    title: 'every cited source URL is declared in the same file',
    measured: `${citations} citation(s) resolved against ${dataset.vehicles.length} sources list(s)`,
    errors,
    review: [],
  };
};

const checkSourcesAttributed: Check = (dataset) => {
  const errors: Finding[] = [];
  const review: Finding[] = [];
  let sources = 0;
  for (const vehicle of dataset.vehicles) {
    const cited = new Set(
      fieldEntries(vehicle)
        .map((row) => row.field?.source_url)
        .filter((url): url is string => typeof url === 'string'),
    );
    for (const source of vehicle.sources) {
      sources += 1;
      const url = typeof source?.url === 'string' ? source.url : '';
      const missing: string[] = [];
      if (!/^https:\/\/\S+$/.test(url)) missing.push('an https url');
      if (typeof source?.publisher !== 'string' || source.publisher.trim() === '') {
        missing.push('a publisher');
      }
      if (typeof source?.retrieved_at !== 'string' || source.retrieved_at.trim() === '') {
        missing.push('a retrieved_at');
      }
      const terms = isPlainObject(source?.terms_of_use) ? source.terms_of_use : null;
      if (terms && (typeof terms.position !== 'string' || terms.position.trim() === '')) {
        missing.push('a terms_of_use position');
      } else if (!terms) {
        // Nothing published from this source can be cleared for display until its terms are
        // recorded, but the dataset is allowed to carry the figures before that decision.
        review.push({
          check: 'sources-attributed',
          severity: 'review',
          message: `${vehicle.file} source ${url || '(no url)'} has no terms_of_use record`,
        });
      }
      if (missing.length > 0) {
        errors.push({
          check: 'sources-attributed',
          severity: 'error',
          message: `${vehicle.file} source ${url || '(no url)'} is missing ${missing.join(', ')}`,
        });
      }
      if (url !== '' && !cited.has(url)) {
        review.push({
          check: 'sources-attributed',
          severity: 'review',
          message: `${vehicle.file} lists ${url}, which no field in that file cites`,
        });
      }
    }
  }
  return {
    id: 'sources-attributed',
    title: 'every source has an https URL, a publisher, a date and a terms position',
    measured: `${sources} source record(s) checked; unused sources are reported, not failed`,
    errors,
    review,
  };
};

const checkFieldVocabulary: Check = (dataset) => {
  const vocabulary = new Set(loadFieldVocabulary());
  const errors: Finding[] = [];
  const used = new Set<string>();
  for (const vehicle of dataset.vehicles) {
    for (const row of fieldEntries(vehicle)) {
      used.add(row.key);
      if (!vocabulary.has(row.key)) {
        errors.push({
          check: 'field-vocabulary',
          severity: 'error',
          message: `${vehicle.file} variant "${row.name}" uses the field "${row.key}", which data/schema/fields.json does not define`,
        });
      }
    }
  }
  return {
    id: 'field-vocabulary',
    title: 'every field name is one the schema declares',
    measured: `${used.size} distinct field(s) used, ${vocabulary.size} declared in data/schema/fields.json`,
    errors,
    review: [],
  };
};

const checkFieldShape: Check = (dataset) => {
  const errors: Finding[] = [];
  let values = 0;
  for (const vehicle of dataset.vehicles) {
    for (const row of fieldEntries(vehicle)) {
      values += 1;
      const value = row.field?.value;
      const numeric = Object.prototype.hasOwnProperty.call(RANGES, row.key);
      if (value === null || value === undefined) {
        errors.push({
          check: 'field-shape',
          severity: 'error',
          message: `${vehicle.file} variant "${row.name}" field "${row.key}" has no value`,
        });
      } else if (numeric && (typeof value !== 'number' || !Number.isFinite(value))) {
        errors.push({
          check: 'field-shape',
          severity: 'error',
          message: `${vehicle.file} variant "${row.name}" field "${row.key}" is measured but holds ${JSON.stringify(value)}`,
        });
      } else if (!numeric && (typeof value !== 'string' || value.trim() === '')) {
        errors.push({
          check: 'field-shape',
          severity: 'error',
          message: `${vehicle.file} variant "${row.name}" field "${row.key}" is text but holds ${JSON.stringify(value)}`,
        });
      }
    }
  }
  return {
    id: 'field-shape',
    title: 'a measured field holds a finite number and a text field holds a non-empty string',
    measured: `${values} field value(s) checked against the field type`,
    errors,
    review: [],
  };
};

const checkUnits: Check = (dataset) => {
  const errors: Finding[] = [];
  let withUnit = 0;
  for (const vehicle of dataset.vehicles) {
    for (const row of fieldEntries(vehicle)) {
      const unit = row.field?.unit;
      if (unit === undefined || unit === null) continue;
      withUnit += 1;
      const allowed = ALLOWED_UNITS[row.key];
      const isPrice = PRICE_FIELDS.includes(row.key);
      if (typeof unit !== 'string' || unit.trim() === '') {
        errors.push({
          check: 'units',
          severity: 'error',
          message: `${vehicle.file} variant "${row.name}" field "${row.key}" carries an empty unit`,
        });
      } else if (isPrice) {
        if (!CURRENCY_CODE.test(unit)) {
          errors.push({
            check: 'units',
            severity: 'error',
            message: `${vehicle.file} variant "${row.name}" field "${row.key}" carries the unit "${unit}", not a three-letter currency code`,
          });
        }
        const declared = row.variant.fields?.price_currency?.value;
        if (typeof declared === 'string' && declared !== unit) {
          errors.push({
            check: 'units',
            severity: 'error',
            message: `${vehicle.file} variant "${row.name}" field "${row.key}" is in ${unit} but price_currency says ${declared}`,
          });
        }
      } else if (allowed && !allowed.includes(unit)) {
        errors.push({
          check: 'units',
          severity: 'error',
          message: `${vehicle.file} variant "${row.name}" field "${row.key}" carries the unit "${unit}", not one of ${allowed.join(' / ')}`,
        });
      } else if (!allowed) {
        errors.push({
          check: 'units',
          severity: 'error',
          message: `${vehicle.file} variant "${row.name}" field "${row.key}" carries a unit but the field is not measured`,
        });
      }
    }
  }
  return {
    id: 'units',
    title: 'a unit is one the field allows, and only a measured field carries one',
    measured: `${withUnit} value(s) carry a unit, of ${dataset.vehicles.reduce((total, vehicle) => total + fieldEntries(vehicle).length, 0)} field value(s)`,
    errors,
    review: [],
  };
};

const checkRanges: Check = (dataset) => {
  const errors: Finding[] = [];
  let measured = 0;
  for (const vehicle of dataset.vehicles) {
    for (const row of fieldEntries(vehicle)) {
      const bounds = RANGES[row.key];
      const value = row.field?.value;
      if (!bounds || typeof value !== 'number') continue;
      measured += 1;
      const [min, max] = bounds;
      if (value < min || value > max) {
        errors.push({
          check: 'ranges',
          severity: 'error',
          message: `${vehicle.file} variant "${row.name}" field "${row.key}" is ${value}, outside ${min}..${max}`,
        });
      }
    }
    // A price range that reads upside down is two values that contradict each other.
    for (const variant of vehicle.variants) {
      const fields = isPlainObject(variant?.fields) ? variant.fields : {};
      const low = fields.price_min?.value;
      const high = fields.price_max?.value;
      if (typeof low === 'number' && typeof high === 'number' && low > high) {
        errors.push({
          check: 'ranges',
          severity: 'error',
          message: `${vehicle.file} variant "${String(variant.name)}" has price_min ${low} above price_max ${high}`,
        });
      }
    }
  }
  return {
    id: 'ranges',
    title: 'every measured value sits inside a plausible bound, and a price range is not inverted',
    measured: `${measured} measured value(s) compared with ${Object.keys(RANGES).length} bounds`,
    errors,
    review: [],
  };
};

const checkDates: Check = (dataset) => {
  const errors: Finding[] = [];
  const dates: string[] = [];
  for (const vehicle of dataset.vehicles) {
    for (const source of vehicle.sources) {
      const value = source?.retrieved_at;
      if (typeof value !== 'string') continue;
      dates.push(value);
      if (!isRealDate(value)) {
        errors.push({
          check: 'dates',
          severity: 'error',
          message: `${vehicle.file} source ${String(source.url)} has retrieved_at "${value}", which is not a real YYYY-MM-DD date`,
        });
      } else if (value < MIN_RETRIEVED_AT || value > MAX_RETRIEVED_AT) {
        errors.push({
          check: 'dates',
          severity: 'error',
          message: `${vehicle.file} source ${String(source.url)} was retrieved on ${value}, outside ${MIN_RETRIEVED_AT}..${MAX_RETRIEVED_AT}`,
        });
      }
    }
    for (const row of fieldEntries(vehicle)) {
      const value = row.field?.retrieved_at;
      if (typeof value !== 'string') continue;
      dates.push(value);
      if (!isRealDate(value) || value < MIN_RETRIEVED_AT || value > MAX_RETRIEVED_AT) {
        errors.push({
          check: 'dates',
          severity: 'error',
          message: `${vehicle.file} variant "${row.name}" field "${row.key}" was retrieved on "${value}", which is not a date in ${MIN_RETRIEVED_AT}..${MAX_RETRIEVED_AT}`,
        });
      }
    }
  }
  const span =
    dates.length > 0 ? `${[...dates].sort()[0]}..${[...dates].sort()[dates.length - 1]}` : 'none';
  return {
    id: 'dates',
    title: 'every retrieval date is a real calendar date inside the project window',
    measured: `${dates.length} retrieval date(s), spanning ${span}`,
    errors,
    review: [],
  };
};

const checkFormatting: Check = (dataset) => {
  const errors: Finding[] = [];
  for (const vehicle of dataset.vehicles) {
    const id = String(vehicle.id);
    if (!SLUG.test(id)) {
      errors.push({
        check: 'formatting',
        severity: 'error',
        message: `${vehicle.file}: id "${id}" is not a lowercase ASCII slug`,
      });
    }
    if (!SLUG.test(vehicle.dir)) {
      errors.push({
        check: 'formatting',
        severity: 'error',
        message: `${vehicle.file}: directory "${vehicle.dir}" is not a lowercase ASCII slug`,
      });
    }
    const model = String(vehicle.model ?? '');
    if (model !== model.trim() || /\s{2,}/.test(model) || hasInvisible(model)) {
      errors.push({
        check: 'formatting',
        severity: 'error',
        message: `${vehicle.file}: model name ${JSON.stringify(model)} has padding, a double space or an invisible character`,
      });
    }
    const market = String(vehicle.market ?? '');
    if (market === '' || hasInvisible(market)) {
      errors.push({
        check: 'formatting',
        severity: 'error',
        message: `${vehicle.file}: market ${JSON.stringify(market)} is empty or holds an invisible character`,
      });
    }
    for (const variant of vehicle.variants) {
      const name = String(variant.name ?? '');
      if (name !== name.trim() || /\s{2,}/.test(name) || hasInvisible(name)) {
        errors.push({
          check: 'formatting',
          severity: 'error',
          message: `${vehicle.file}: variant name ${JSON.stringify(name)} has padding, a double space or an invisible character`,
        });
      }
    }
  }
  return {
    id: 'formatting',
    title:
      'ids and directories are slugs, names are trimmed, and no invisible characters hide in text',
    measured: `${dataset.vehicles.length} model file(s) and their variant names checked`,
    errors,
    review: [],
  };
};

const checkCoverage: Check = (dataset) => {
  const review: Finding[] = [];
  const byMake = new Map<string, number>();
  const byMarket = new Map<string, number>();
  for (const vehicle of dataset.vehicles) {
    byMake.set(vehicle.dir, (byMake.get(vehicle.dir) ?? 0) + 1);
    const market = String(vehicle.market ?? '');
    byMarket.set(market, (byMarket.get(market) ?? 0) + 1);
  }
  for (const [make, count] of [...byMake].sort()) {
    if (count < 2) {
      review.push({
        check: 'coverage',
        severity: 'review',
        message: `make "${make}" carries ${count} model; a brand page with one model is a thin page`,
      });
    }
  }
  for (const [market, count] of [...byMarket].sort()) {
    if (!LAUNCH_MARKETS.includes(market)) {
      review.push({
        check: 'coverage',
        severity: 'review',
        message: `market "${market}" (${count} model(s)) is outside the launch vocabulary ${LAUNCH_MARKETS.join(' / ')}`,
      });
    }
  }
  const makes = [...byMake.keys()].sort().join(', ');
  const markets = [...byMarket.entries()].map(([m, c]) => `${m} ${c}`).join(', ');
  return {
    id: 'coverage',
    title:
      'each make and each market has enough behind it, and market strings are ones a page knows',
    measured: `${byMake.size} make(s): ${makes}; ${byMarket.size} market string(s): ${markets}`,
    errors: [],
    review,
  };
};

const checkExportConsistency: Check = (dataset) => {
  const errors: Finding[] = [];
  const variants = dataset.vehicles.reduce((total, vehicle) => total + vehicle.variants.length, 0);
  const values = dataset.vehicles.reduce(
    (total, vehicle) => total + fieldEntries(vehicle).length,
    0,
  );
  let exportedModels: number | null = null;
  let exportedVariants: number | null = null;
  let exportedValues: number | null = null;
  let exportedUnsupported: number | null = null;

  if (!existsSync(EXPORT_DATASET) || !existsSync(EXPORT_COVERAGE)) {
    errors.push({
      check: 'export-consistency',
      severity: 'error',
      message:
        'data/export/dataset.json or data/export/coverage.json is missing: nothing was exported',
    });
  } else {
    const exported = JSON.parse(readFileSync(EXPORT_DATASET, 'utf8')) as { models?: unknown };
    const coverage = JSON.parse(readFileSync(EXPORT_COVERAGE, 'utf8')) as Record<string, unknown>;
    const models = Array.isArray(exported.models) ? exported.models : [];
    exportedModels = models.length;
    exportedVariants = models.reduce((total, model) => {
      const record = model as { variants?: unknown };
      return total + (Array.isArray(record.variants) ? record.variants.length : 0);
    }, 0);
    exportedValues = typeof coverage.values_present === 'number' ? coverage.values_present : null;
    exportedUnsupported =
      typeof coverage.values_without_source === 'number' ? coverage.values_without_source : null;
    const exportedIds = new Set(
      models.map((model) => String((model as { id?: unknown }).id ?? '')),
    );
    for (const vehicle of dataset.vehicles) {
      if (!exportedIds.has(String(vehicle.id))) {
        errors.push({
          check: 'export-consistency',
          severity: 'error',
          message: `${vehicle.file} (id "${String(vehicle.id)}") is missing from data/export/dataset.json: the export is stale`,
        });
      }
    }
    if (exportedModels !== dataset.vehicles.length) {
      errors.push({
        check: 'export-consistency',
        severity: 'error',
        message: `the export holds ${exportedModels} model(s), the source files ${dataset.vehicles.length}: run tools/dataset/export.py`,
      });
    }
    if (exportedVariants !== variants) {
      errors.push({
        check: 'export-consistency',
        severity: 'error',
        message: `the export holds ${exportedVariants} variant(s), the source files ${variants}: run tools/dataset/export.py`,
      });
    }
    if (exportedValues !== null && exportedValues !== values) {
      errors.push({
        check: 'export-consistency',
        severity: 'error',
        message: `coverage.json counts ${exportedValues} value(s), the source files ${values}: run tools/dataset/export.py`,
      });
    }
    if (exportedUnsupported !== null && exportedUnsupported !== 0) {
      errors.push({
        check: 'export-consistency',
        severity: 'error',
        message: `coverage.json reports ${exportedUnsupported} value(s) without a source`,
      });
    }
  }
  return {
    id: 'export-consistency',
    title: 'the committed export still describes the committed source files',
    measured: `${dataset.vehicles.length} model(s) / ${variants} variant(s) / ${values} value(s) compared with data/export`,
    errors,
    review: [],
  };
};

const CHECKS: Check[] = [
  checkFilesParse,
  checkEnvelope,
  checkIdsUnique,
  checkVariants,
  checkProvenanceComplete,
  checkProvenanceResolves,
  checkSourcesAttributed,
  checkFieldVocabulary,
  checkFieldShape,
  checkUnits,
  checkRanges,
  checkDates,
  checkFormatting,
  checkCoverage,
  checkExportConsistency,
];

interface Report {
  schemaVersion: 1;
  generatedBy: string;
  dataset: { files: number; models: number; variants: number; values: number; fingerprint: string };
  coverage: { byMake: Record<string, number>; byMarket: Record<string, number> };
  checks: {
    id: string;
    /** `fail` when the check found an error, `review` when it only has questions, else `pass`. */
    status: 'pass' | 'review' | 'fail';
    measured: string;
    errors: number;
    review: number;
    samples: string[];
  }[];
  totals: { checks: number; failed: number; errors: number; review: number };
}

function buildReport(dataset: Dataset, results: CheckResult[]): Report {
  const byMake: Record<string, number> = {};
  const byMarket: Record<string, number> = {};
  let variants = 0;
  let values = 0;
  for (const vehicle of dataset.vehicles) {
    byMake[vehicle.dir] = (byMake[vehicle.dir] ?? 0) + 1;
    const market = String(vehicle.market ?? '');
    byMarket[market] = (byMarket[market] ?? 0) + 1;
    variants += vehicle.variants.length;
    values += fieldEntries(vehicle).length;
  }
  const checks = results.map((result) => {
    const samples = [...result.errors, ...result.review]
      .slice(0, 3)
      .map((finding) => finding.message);
    return {
      id: result.id,
      status: (result.errors.length > 0 ? 'fail' : result.review.length > 0 ? 'review' : 'pass') as
        'pass' | 'review' | 'fail',
      measured: result.measured,
      errors: result.errors.length,
      review: result.review.length,
      samples,
    };
  });
  return {
    schemaVersion: 1,
    generatedBy: 'scripts/ci/validate-all-data.ts',
    dataset: {
      files: walk(VEHICLES).length,
      models: dataset.vehicles.length,
      variants,
      values,
      fingerprint: dataset.fingerprint,
    },
    coverage: {
      byMake: Object.fromEntries(Object.entries(byMake).sort(([a], [b]) => a.localeCompare(b))),
      byMarket: Object.fromEntries(Object.entries(byMarket).sort(([a], [b]) => a.localeCompare(b))),
    },
    checks,
    totals: {
      checks: results.length,
      failed: results.filter((result) => result.errors.length > 0).length,
      errors: results.reduce((total, result) => total + result.errors.length, 0),
      review: results.reduce((total, result) => total + result.review.length, 0),
    },
  };
}

function serialize(report: Report): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

function printReport(results: CheckResult[]): void {
  for (const result of results) {
    const status = result.errors.length > 0 ? 'FAIL' : result.review.length > 0 ? 'rev ' : 'ok  ';
    console.log(`[${status}] ${result.id}: ${result.title}`);
    console.log(`         ${result.measured}`);
    for (const finding of result.errors.slice(0, 10))
      console.log(`         ERROR ${finding.message}`);
    for (const finding of result.review.slice(0, 10))
      console.log(`         REVIEW ${finding.message}`);
    const hidden = Math.max(0, result.errors.length - 10) + Math.max(0, result.review.length - 10);
    if (hidden > 0) console.log(`         (+${hidden} more; --json carries the same cap)`);
  }
}

/* ---- Self-test: the gate has to refuse what it claims to refuse ----
 * Every check is run twice: once on a record that is correct, where it must stay silent, and
 * once on the same record with one fault injected, where it must report an error. A gate that
 * passes because it looked at nothing is the failure mode this file exists to avoid.
 */
function sampleVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  const source = 'https://example.test/spec';
  return {
    file: 'data/vehicles/test/sample.json',
    dir: 'test',
    id: 'sample',
    make: 'test',
    model: 'Sample',
    market: 'Egypt',
    sources: [
      {
        url: source,
        retrieved_at: '2026-12-04',
        publisher: 'Example',
        terms_of_use: { position: 'permitted' },
      },
    ],
    variants: [
      {
        name: 'Base',
        fields: {
          power_hp: {
            value: 200,
            source_url: source,
            retrieved_at: '2026-12-04',
            evidence: '200 hp',
            unit: 'hp',
          },
          body_style: {
            value: 'Sedan',
            source_url: source,
            retrieved_at: '2026-12-04',
            evidence: 'Sedan',
          },
        },
      },
    ],
    ...overrides,
  };
}

function datasetOf(...vehicles: Vehicle[]): Dataset {
  return { vehicles, fingerprint: 'self-test', unreadable: [] };
}

interface SelfTestCase {
  id: string;
  check: Check;
  /** A dataset the check must accept with no error. */
  clean: Dataset;
  /** A dataset with one fault, which the check must reject. */
  faulted: Dataset;
  /** Some checks only raise questions; for those the fault must produce a review item. */
  expects?: 'error' | 'review';
}

function selfTestCases(): SelfTestCase[] {
  const clean = datasetOf(sampleVehicle());
  const twoOfOneMake = datasetOf(
    sampleVehicle(),
    sampleVehicle({ file: 'data/vehicles/test/other.json', id: 'other' }),
  );
  const badField = (fields: Record<string, FieldValue>): Dataset =>
    datasetOf(sampleVehicle({ variants: [{ name: 'Base', fields }] }));
  return [
    {
      id: 'files-parse',
      check: checkFilesParse,
      clean,
      faulted: {
        ...clean,
        unreadable: [
          { check: 'files-parse', severity: 'error', message: 'x.json is not valid JSON' },
        ],
      },
    },
    {
      id: 'envelope',
      check: checkEnvelope,
      clean,
      faulted: datasetOf(sampleVehicle({ make: 'other' })),
    },
    {
      id: 'ids-unique',
      check: checkIdsUnique,
      clean,
      faulted: datasetOf(sampleVehicle(), sampleVehicle({ file: 'data/vehicles/test/copy.json' })),
    },
    {
      id: 'variants',
      check: checkVariants,
      clean,
      faulted: datasetOf(sampleVehicle({ variants: [{ name: '  ', fields: {} }] })),
    },
    {
      id: 'provenance-complete',
      check: checkProvenanceComplete,
      clean,
      faulted: badField({
        body_style: { value: 'Sedan', source_url: 'https://example.test/spec' },
      }),
    },
    {
      id: 'provenance-resolves',
      check: checkProvenanceResolves,
      clean,
      faulted: badField({
        body_style: {
          value: 'Sedan',
          source_url: 'https://elsewhere.test/x',
          retrieved_at: '2026-12-04',
          evidence: 'Sedan',
        },
      }),
    },
    {
      id: 'sources-attributed',
      check: checkSourcesAttributed,
      clean,
      faulted: datasetOf(
        sampleVehicle({
          sources: [{ url: 'https://example.test/spec', retrieved_at: '2026-12-04' }],
        }),
      ),
    },
    {
      id: 'field-vocabulary',
      check: checkFieldVocabulary,
      clean,
      faulted: badField({
        invented_field: {
          value: 'x',
          source_url: 'https://example.test/spec',
          retrieved_at: '2026-12-04',
          evidence: 'x',
        },
      }),
    },
    {
      id: 'field-shape',
      check: checkFieldShape,
      clean,
      faulted: badField({
        power_hp: {
          value: '200',
          source_url: 'https://example.test/spec',
          retrieved_at: '2026-12-04',
          evidence: '200 hp',
        },
      }),
    },
    {
      id: 'units',
      check: checkUnits,
      clean,
      faulted: badField({
        power_hp: {
          value: 200,
          source_url: 'https://example.test/spec',
          retrieved_at: '2026-12-04',
          evidence: '200 kW',
          unit: 'kW',
        },
      }),
    },
    {
      id: 'ranges',
      check: checkRanges,
      clean,
      faulted: badField({
        power_hp: {
          value: 20000,
          source_url: 'https://example.test/spec',
          retrieved_at: '2026-12-04',
          evidence: '20000 hp',
          unit: 'hp',
        },
      }),
    },
    {
      id: 'dates',
      check: checkDates,
      clean,
      faulted: datasetOf(
        sampleVehicle({
          sources: [
            { url: 'https://example.test/spec', retrieved_at: '2026-02-30', publisher: 'Example' },
          ],
        }),
      ),
    },
    {
      id: 'formatting',
      check: checkFormatting,
      clean,
      faulted: datasetOf(sampleVehicle({ model: 'Sample  Sedan ' })),
    },
    {
      id: 'coverage',
      check: checkCoverage,
      clean: twoOfOneMake,
      faulted: clean,
      expects: 'review',
    },
    {
      id: 'export-consistency',
      check: checkExportConsistency,
      // The export is a real file: a record the export cannot know about must be reported.
      clean: datasetOf(sampleVehicle({ id: 'not-in-the-export' })),
      faulted: datasetOf(sampleVehicle({ id: 'not-in-the-export' })),
      expects: 'error',
    },
  ];
}

function runSelfTest(): boolean {
  const cases = selfTestCases();
  const failures: string[] = [];
  for (const testCase of cases) {
    const expects = testCase.expects ?? 'error';
    if (testCase.id === 'export-consistency') {
      // Only the faulted side is meaningful here; the clean side is the same unknown id.
      const result = testCase.check(testCase.faulted);
      if (result.errors.length === 0)
        failures.push(`${testCase.id}: did not reject an id the export lacks`);
      continue;
    }
    const good = testCase.check(testCase.clean);
    if (good.errors.length > 0) {
      failures.push(`${testCase.id}: rejected a correct record (${good.errors[0].message})`);
    }
    const bad = testCase.check(testCase.faulted);
    const caught = expects === 'error' ? bad.errors.length > 0 : bad.review.length > 0;
    if (!caught) failures.push(`${testCase.id}: accepted a record it must refuse`);
  }
  for (const failure of failures) console.error(`SELF-TEST FAILED ${failure}`);
  console.log(
    `self-test: ${cases.length - failures.length}/${cases.length} case(s) behaved as specified`,
  );
  return failures.length === 0;
}

function main(argv: string[]): number {
  const json = argv.includes('--json');
  const write = argv.includes('--write');
  const check = argv.includes('--check');

  if (argv.includes('--self-test')) return runSelfTest() ? 0 : 1;
  if (!runSelfTest()) return 1;

  const dataset = loadDataset();
  const results = CHECKS.map((run) => run(dataset));
  const report = buildReport(dataset, results);

  if (dataset.vehicles.length === 0) {
    console.error(`no vehicle file under ${relative(ROOT, VEHICLES)}: the gate measured nothing`);
    return 1;
  }

  if (json) {
    console.log(serialize(report).trimEnd());
  } else {
    console.log('data quality: fifteen checks over data/vehicles and the export built from it');
    console.log('');
    printReport(results);
    console.log('');
    console.log(
      `${report.dataset.models} model(s), ${report.dataset.variants} variant(s), ${report.dataset.values} value(s); ` +
        `fingerprint ${report.dataset.fingerprint.slice(0, 16)}`,
    );
    console.log(
      `totals: ${report.totals.checks} check(s), ${report.totals.failed} failed, ` +
        `${report.totals.errors} error(s), ${report.totals.review} review item(s)`,
    );
  }

  if (write) {
    writeFileSync(REPORT_FILE, serialize(report));
    if (!json) console.log(`wrote ${relative(ROOT, REPORT_FILE)}`);
  }

  if (check) {
    if (!existsSync(REPORT_FILE)) {
      console.error(
        `--check: ${relative(ROOT, REPORT_FILE)} does not exist; run with --write to create it`,
      );
      return 1;
    }
    const committed = readFileSync(REPORT_FILE, 'utf8');
    if (committed !== serialize(report)) {
      console.error(
        `--check: ${relative(ROOT, REPORT_FILE)} is stale; run \`pnpm validate:all-data --write\` and commit the result`,
      );
      return 1;
    }
    if (!json) console.log(`the committed report matches this run`);
  }

  if (report.totals.errors > 0) {
    if (!json) console.log(`\nFAILED: ${report.totals.errors} error(s)`);
    return 1;
  }
  if (!json)
    console.log(
      `\nALL PASSED (${report.totals.checks} checks, ${report.totals.review} review item(s))`,
    );
  return 0;
}

process.exitCode = main(process.argv.slice(2));
