/**
 * Order 056 / WP41 — the rules of the order, checked against the files that were committed.
 *
 *   tsx scripts/ingestion/validate-scale.ts           # human summary, exit 1 on any failure
 *   tsx scripts/ingestion/validate-scale.ts --json    # the same, as the report's numbers
 *   tsx scripts/ingestion/validate-scale.ts --check   # also prove the tree matches the sources
 *
 * The order's rules, one check each:
 *
 *   1. every row carries a source_id        -> the model and every configuration row state one, and
 *                                              every value's source_url is declared in `sources`;
 *   2. every row starts `unverified`        -> nothing in this wave says anything else;
 *   3. no fake data                         -> every value names the EPA record it was read from,
 *                                              and every field is one the schema declares;
 *   4. no `verified` except through fn_approve_verified -> no row, and no source record, carries it;
 *   5. a written migration plan             -> there is no migration in this wave (data only);
 *   6/8. no main, job names untouched       -> checked by the PR, not by this file.
 *
 * `--check` additionally regenerates every document from `data/scale/raw/` and compares it with the
 * committed file byte for byte. A hand-edited value, or a source that moved, fails there instead of
 * passing quietly.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MODEL_YEARS_PER_MODEL, MAX_CONFIGS_PER_MODEL } from './scale-configs.js';
import {
  REPO_ROOT,
  RETRIEVED_AT,
  loadFields,
  readEpaRows,
  readVpicModels,
  serialise,
} from './scale-sources.js';
import { buildAllDocuments } from './scale-models.js';

export interface ScaleCounts {
  manufacturers: number;
  brands: number;
  vehicle_models: number;
  vehicle_configurations: number;
  vehicle_specifications: number;
}

export interface BrandCounts {
  brand: string;
  models: number;
  configurations: number;
  specifications: number;
  vpic_confirmed_models: number;
}

export interface ScaleReport {
  retrieved_at: string;
  counts: ScaleCounts;
  brands: BrandCounts[];
  by_field: Record<string, number>;
  by_fuel_type: Record<string, number>;
  models_with_vpic_confirmation: number;
  models_without_vpic_confirmation: number;
  configs_per_model: { min: number; max: number; mean: number };
  failures: string[];
}

const MARKET = 'United States';

type FieldCell = {
  value?: unknown;
  source_url?: unknown;
  retrieved_at?: unknown;
  evidence?: unknown;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Everything the order asks a row to carry, plus everything the dataset gate asks for. */
export function inspectDocuments(
  documents: { path: string; document: Record<string, unknown> }[],
  schemaFields: string[],
): ScaleReport {
  const failures: string[] = [];
  const vocabulary = new Set(schemaFields);
  const byField: Record<string, number> = {};
  const byFuel: Record<string, number> = {};
  const brands = new Map<string, BrandCounts>();
  const counts: ScaleCounts = {
    manufacturers: 0,
    brands: 0,
    vehicle_models: 0,
    vehicle_configurations: 0,
    vehicle_specifications: 0,
  };
  let confirmed = 0;
  let unconfirmed = 0;
  const perModel: number[] = [];

  for (const { path, document } of documents) {
    const id = String(document.id ?? '');
    const make = String(document.make ?? '');
    const model = String(document.model ?? '');
    const stem =
      path
        .split('/')
        .pop()
        ?.replace(/\.json$/, '') ?? '';
    if (id === '' || id !== stem)
      failures.push(`${path}: id "${id}" is not the file name "${stem}"`);
    if (make === '') failures.push(`${path}: no make`);
    if (model === '') failures.push(`${path}: no model`);
    if (document.market !== MARKET) {
      failures.push(`${path}: market "${String(document.market)}" is not "${MARKET}"`);
    }

    const sources = Array.isArray(document.sources) ? document.sources : [];
    if (sources.length === 0) failures.push(`${path}: cites no source`);
    const declared = new Set(
      sources.map((source) => String((source as Record<string, unknown>).url ?? '')),
    );
    for (const source of sources) {
      const record = source as Record<string, unknown>;
      const terms = String(
        (record.terms_of_use as Record<string, unknown> | undefined)?.position ?? '',
      );
      if (record.retrieved_at !== RETRIEVED_AT) {
        failures.push(
          `${path}: source ${String(record.url)} has retrieved_at ${String(record.retrieved_at)}`,
        );
      }
      if (terms === '')
        failures.push(`${path}: source ${String(record.url)} has no terms position`);
      if (String(record.verification_status ?? 'unverified') === 'verified') {
        failures.push(`${path}: source ${String(record.url)} claims verified`);
      }
    }

    const provenance = isObject(document.provenance) ? document.provenance : {};
    if (typeof provenance.source_id !== 'string' || provenance.source_id === '') {
      failures.push(`${path}: the model row carries no source_id`);
    }
    if (provenance.verification_status !== 'unverified') {
      failures.push(
        `${path}: the model row says verification_status "${String(provenance.verification_status)}", not "unverified"`,
      );
    }
    if (provenance.model_name_confirmed_by) confirmed += 1;
    else unconfirmed += 1;

    const variants = Array.isArray(document.variants) ? document.variants : [];
    if (variants.length === 0) failures.push(`${path}: no configuration row`);
    if (variants.length > MAX_CONFIGS_PER_MODEL) {
      failures.push(
        `${path}: ${variants.length} rows, more than the cap of ${MAX_CONFIGS_PER_MODEL}`,
      );
    }
    perModel.push(variants.length);

    const brandCounts = brands.get(make) ?? {
      brand: make,
      models: 0,
      configurations: 0,
      specifications: 0,
      vpic_confirmed_models: 0,
    };
    brandCounts.models += 1;
    if (provenance.model_name_confirmed_by) brandCounts.vpic_confirmed_models += 1;

    const names = new Set<string>();
    for (const variant of variants) {
      const row = variant as Record<string, unknown>;
      const name = String(row.name ?? '').trim();
      if (name === '') failures.push(`${path}: a configuration row has no name`);
      if (names.has(name)) failures.push(`${path}: the name "${name}" appears twice`);
      names.add(name);
      if (row.source_id !== provenance.source_id) {
        failures.push(
          `${path} :: ${name}: source_id "${String(row.source_id)}" is not the model's`,
        );
      }
      if (row.verification_status !== 'unverified') {
        failures.push(`${path} :: ${name}: verification_status is not "unverified"`);
      }
      const fields = isObject(row.fields) ? row.fields : {};
      const unavailable = Array.isArray(row.unavailable) ? row.unavailable.map(String) : null;
      if (unavailable === null) {
        failures.push(
          `${path} :: ${name}: no unavailable list, so a partial row cannot be told from a full one`,
        );
      } else {
        const expected = schemaFields.filter((key) => !(key in fields)).sort();
        if (expected.join(',') !== [...unavailable].sort().join(',')) {
          failures.push(
            `${path} :: ${name}: unavailable does not match the fields that are missing`,
          );
        }
      }
      for (const [key, cell] of Object.entries(fields)) {
        if (!vocabulary.has(key)) {
          failures.push(`${path} :: ${name}: field "${key}" is not in data/schema/fields.json`);
          continue;
        }
        const value = cell as FieldCell;
        if (value.value === null || value.value === undefined || value.value === '') {
          failures.push(`${path} :: ${name}: field "${key}" holds no value`);
        }
        if (typeof value.source_url !== 'string' || !declared.has(value.source_url)) {
          failures.push(
            `${path} :: ${name}: field "${key}" cites a source the file does not declare`,
          );
        }
        if (value.retrieved_at !== RETRIEVED_AT) {
          failures.push(`${path} :: ${name}: field "${key}" was not read on ${RETRIEVED_AT}`);
        }
        if (typeof value.evidence !== 'string' || value.evidence.trim() === '') {
          failures.push(`${path} :: ${name}: field "${key}" carries no evidence line`);
        }
        byField[key] = (byField[key] ?? 0) + 1;
        counts.vehicle_specifications += 1;
        brandCounts.specifications += 1;
      }
      if (typeof fields.fuel_type === 'object' && fields.fuel_type !== null) {
        const fuel = String((fields.fuel_type as FieldCell).value ?? '');
        byFuel[fuel] = (byFuel[fuel] ?? 0) + 1;
      }
      counts.vehicle_configurations += 1;
      brandCounts.configurations += 1;
    }

    counts.vehicle_models += 1;
    brands.set(make, brandCounts);
  }

  counts.brands = brands.size;
  counts.manufacturers = brands.size;

  const sizes = perModel.length > 0 ? perModel : [0];
  return {
    retrieved_at: RETRIEVED_AT,
    counts,
    brands: [...brands.values()].sort((a, b) => a.brand.localeCompare(b.brand)),
    by_field: Object.fromEntries(Object.entries(byField).sort(([a], [b]) => a.localeCompare(b))),
    by_fuel_type: Object.fromEntries(Object.entries(byFuel).sort(([a], [b]) => a.localeCompare(b))),
    models_with_vpic_confirmation: confirmed,
    models_without_vpic_confirmation: unconfirmed,
    configs_per_model: {
      min: Math.min(...sizes),
      max: Math.max(...sizes),
      mean: Number((sizes.reduce((total, size) => total + size, 0) / sizes.length).toFixed(2)),
    },
    failures,
  };
}

function main(): void {
  const asJson = process.argv.includes('--json');
  const check = process.argv.includes('--check');
  const schemaFields = loadFields();
  const rows = readEpaRows();
  const { documents } = buildAllDocuments(rows, readVpicModels(), schemaFields);

  const failures: string[] = [];
  if (check) {
    for (const { path, document } of documents) {
      const absolute = join(REPO_ROOT, path);
      if (!existsSync(absolute)) {
        failures.push(`${path}: the file this wave would write is not committed`);
        continue;
      }
      // `needs_second_source` is written by tools/dataset/validate.py, not by this wave: it records
      // the values that are waiting for an independent second source. Everything else in the file
      // must be exactly what the raw extract produces.
      const committed = JSON.parse(readFileSync(absolute, 'utf8')) as Record<string, unknown>;
      delete committed.needs_second_source;
      if (serialise(committed) !== serialise(document)) {
        failures.push(`${path}: the committed file is not what the sources produce`);
      }
    }
  }

  const report = inspectDocuments(documents, schemaFields);
  report.failures.push(...failures);
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`WP41 scale — ${documents.length} model file(s) regenerated from data/scale/raw`);
    console.log(`  manufacturers: ${report.counts.manufacturers}`);
    console.log(`  brands:        ${report.counts.brands}`);
    console.log(`  models:        ${report.counts.vehicle_models}`);
    console.log(
      `  configurations:${report.counts.vehicle_configurations} (per model ${report.configs_per_model.min}-${report.configs_per_model.max}, mean ${report.configs_per_model.mean})`,
    );
    console.log(`  specifications:${report.counts.vehicle_specifications}`);
    console.log(
      `  vPIC-confirmed model names: ${report.models_with_vpic_confirmation} of ${report.counts.vehicle_models}`,
    );
    console.log(
      `  rows per model year set: newest ${MODEL_YEARS_PER_MODEL} year(s), cap ${MAX_CONFIGS_PER_MODEL}`,
    );
    console.log(`  fields used: ${Object.keys(report.by_field).join(', ')}`);
  }
  if (report.failures.length > 0) {
    console.error(`\nFAILED — ${report.failures.length} problem(s):`);
    for (const failure of report.failures.slice(0, 50)) console.error(`  - ${failure}`);
    process.exitCode = 1;
    return;
  }
  if (!asJson) console.log('\nALL PASSED');
}

if (
  process.argv[1]?.endsWith('validate-scale.ts') ||
  process.argv[1]?.endsWith('validate-scale.js')
) {
  main();
}
