/**
 * Order 056 / WP41 — write `data/vehicles/<brand>/<model>.json` for every selected model.
 *
 *   tsx scripts/ingestion/scale-models.ts            # write the model files
 *   tsx scripts/ingestion/scale-models.ts --dry-run  # report, write nothing
 *
 * One file per model, in the dataset's own shape, so the existing gates (tools/dataset/quality.py,
 * scripts/ci/validate-all-data.ts, tools/dataset/export.py) read these files exactly like the 35
 * hand-collected ones: envelope, per-value source url and evidence, `unavailable` naming the fields
 * the source does not publish.
 *
 * Two things this file states and the older files do not, because order 056 asks for them:
 *   - `source_id` on the model and on every configuration row, naming the dataset the row came from;
 *   - `verification_status: "unverified"` on the model and on every row. Nothing here is verified:
 *     one source agreeing with itself is not a check, and only fn_approve_verified may say otherwise.
 *
 * `market` is "United States" because that is the market the source certifies. These are U.S.
 * federal rows, not Egyptian or Gulf specification, and the file says so in `provenance.note`
 * rather than letting a reader assume otherwise.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { join } from 'node:path';
import { buildConfigurations } from './scale-configs.js';
import {
  EPA_SOURCE,
  REPO_ROOT,
  RETRIEVED_AT,
  VPIC_MODELS_SOURCE,
  loadFields,
  readEpaRows,
  readVpicMakes,
  readVpicModels,
  serialise,
  sourceEntry,
  type EpaRow,
} from './scale-sources.js';
import {
  normaliseName,
  readExistingModels,
  selectBrands,
  type Brand,
  type BrandModel,
} from './scale-brands.js';

export const MARKET = 'United States';

export interface ModelDocument {
  /** Repository path the document is written to. */
  path: string;
  document: Record<string, unknown>;
}

/** The vPIC spelling of a model name, when vPIC publishes one for the make. */
function vpicSpelling(names: string[] | undefined, modelName: string): string | null {
  const wanted = normaliseName(modelName);
  return (names ?? []).find((name) => normaliseName(name) === wanted) ?? null;
}

export function buildModelDocument(
  brand: Brand,
  model: BrandModel,
  rows: EpaRow[],
  schemaFields: string[],
  vpicModels: Map<number, string[]>,
): ModelDocument {
  const variants = buildConfigurations(rows, schemaFields, model.name);
  const spelling = vpicSpelling(vpicModels.get(brand.manufacturer.vpic_make_id), model.name);
  return {
    path: join('data', 'vehicles', brand.slug, `${model.id}.json`),
    document: {
      id: model.id,
      make: brand.slug,
      model: model.name,
      market: MARKET,
      sources: [sourceEntry(EPA_SOURCE)],
      provenance: {
        source_id: EPA_SOURCE.key,
        source_ids: spelling ? [EPA_SOURCE.key, VPIC_MODELS_SOURCE.key] : [EPA_SOURCE.key],
        verification_status: 'unverified',
        retrieved_at: RETRIEVED_AT,
        model_name_confirmed_by: spelling
          ? {
              source_id: VPIC_MODELS_SOURCE.key,
              vpic_make_id: brand.manufacturer.vpic_make_id,
              vpic_make_name: brand.manufacturer.vpic_make_name,
              vpic_model_name: spelling,
            }
          : null,
        note:
          'U.S. federal data: every value in this file was read from the U.S. Department of Energy / ' +
          'EPA fuel-economy file for the market the source certifies, which is the United States. ' +
          'It is not Egyptian or Gulf specification, and no value here was estimated to fill a gap.',
      },
      variants,
    },
  };
}

/** Every document this wave would write, in a stable order. Pure, so `--check` can compare it. */
export function buildAllDocuments(
  rows: EpaRow[],
  vpicModels: Map<number, string[]>,
  schemaFields: string[],
): { documents: ModelDocument[]; brands: Brand[] } {
  const makes = readVpicMakes();
  const selection = selectBrands(rows, makes, vpicModels, readExistingModels());
  const byModel = new Map<string, EpaRow[]>();
  for (const row of rows) {
    const key = `${row.make}\u0000${normaliseName(row.base_model)}`;
    const list = byModel.get(key);
    if (list) list.push(row);
    else byModel.set(key, [row]);
  }
  const documents: ModelDocument[] = [];
  for (const brand of selection.brands) {
    for (const model of brand.models) {
      const modelRows = byModel.get(`${brand.name}\u0000${normaliseName(model.name)}`) ?? [];
      documents.push(buildModelDocument(brand, model, modelRows, schemaFields, vpicModels));
    }
  }
  return { documents, brands: selection.brands };
}

/**
 * Remove a file this wave wrote on an earlier run and no longer produces (a model that moved, or an
 * id that changed). Only files whose provenance names this wave's source are touched: a
 * hand-collected model is never deleted by a generator.
 */
export function pruneOwned(keep: Set<string>): number {
  let removed = 0;
  for (const entry of readExistingModels()) {
    if (!entry.owned) continue;
    const path = join('data', 'vehicles', entry.make, `${entry.id}.json`);
    if (keep.has(path)) continue;
    rmSync(join(REPO_ROOT, path));
    removed += 1;
  }
  return removed;
}

function main(): void {
  const dryRun = process.argv.includes('--dry-run');
  const rows = readEpaRows();
  const vpicModels = readVpicModels();
  const { documents } = buildAllDocuments(rows, vpicModels, loadFields());
  let configurations = 0;
  let specifications = 0;
  for (const { document } of documents) {
    const variants = document.variants as { fields: Record<string, unknown> }[];
    configurations += variants.length;
    for (const variant of variants) specifications += Object.keys(variant.fields).length;
  }
  console.log(`model files: ${documents.length}`);
  console.log(`configurations: ${configurations}`);
  console.log(`specification values: ${specifications}`);
  if (dryRun) return;
  for (const { path, document } of documents) {
    const target = join(REPO_ROOT, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, serialise(document), 'utf8');
  }
  const removed = pruneOwned(new Set(documents.map((entry) => entry.path)));
  console.log(
    `written under data/vehicles/ (removed ${removed} file(s) this wave no longer produces)`,
  );
}

if (process.argv[1]?.endsWith('scale-models.ts') || process.argv[1]?.endsWith('scale-models.js'))
  main();
