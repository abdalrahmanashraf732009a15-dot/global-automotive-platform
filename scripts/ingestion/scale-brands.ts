/**
 * Order 056 / WP41 — decide which manufacturers and brands this wave carries, and why.
 *
 *   tsx scripts/ingestion/scale-brands.ts          # write data/scale/brands.json
 *   tsx scripts/ingestion/scale-brands.ts --dry-run
 *
 * A brand is here only if both sources carry it: the EPA file has at least one configuration row
 * for the make, and vPIC publishes the make. Nothing is chosen by hand and nothing is dropped to
 * make a number work: every make that satisfies both, for model years 2019 and later, is kept.
 *
 * The manufacturer record follows the convention `ingest-nhtsa.ts` already uses and this repository
 * documents: a vPIC make becomes one manufacturer and one brand of the same name, because the
 * schema has no separate brand registry and inventing a corporate parent would be an unsourced
 * claim. The brand carries the make name as the EPA spells it, and the vPIC spelling beside it.
 *
 * A model that already exists in `data/vehicles/<brand>/` is adopted, not overwritten: the 35
 * hand-collected models in that tree are cited to manufacturer pages for Egypt and the Gulf, and a
 * U.S. federal row is not a replacement for them.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveVpicMake } from './scale-fetch.js';
import {
  EPA_SOURCE,
  RETRIEVED_AT,
  SCALE_DIR,
  VEHICLES_DIR,
  VPIC_MAKES_SOURCE,
  readEpaRows,
  readVpicMakes,
  readVpicModels,
  serialise,
  slug,
  tidyName,
  type EpaRow,
  type VpicMake,
} from './scale-sources.js';

export interface BrandModel {
  /** The model name as the EPA publishes it. */
  name: string;
  /** The file stem this model gets under data/vehicles/<brand>/. */
  id: string;
  /** Every model year the EPA file carries for this model, newest first. */
  model_years: number[];
  /** How many configuration rows the EPA publishes across those years. */
  epa_rows: number;
  /** True when vPIC publishes this model name for the make: the second, independent source. */
  vpic_confirmed: boolean;
}

export interface Brand {
  name: string;
  slug: string;
  manufacturer: {
    name: string;
    slug: string;
    vpic_make_id: number;
    vpic_make_name: string;
    match: 'exact' | 'alias';
  };
  source_id: string;
  verification_status: 'unverified';
  models: BrandModel[];
}

export interface ExistingModel {
  make: string;
  id: string;
  model: string;
  /**
   * True when this wave wrote the file (its provenance names a WP41 source). An owned file is
   * regenerated; a file the wave did not write is adopted and never overwritten, which is how the
   * hand-collected Egypt/Gulf models keep their own citations.
   */
  owned: boolean;
}

/** Every model file already in the tree, so a model this wave would overwrite can be adopted. */
export function readExistingModels(): ExistingModel[] {
  const out: ExistingModel[] = [];
  for (const dir of readdirSync(VEHICLES_DIR, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    for (const file of readdirSync(join(VEHICLES_DIR, dir.name)).sort()) {
      if (!file.endsWith('.json')) continue;
      const doc = JSON.parse(readFileSync(join(VEHICLES_DIR, dir.name, file), 'utf8')) as {
        id: string;
        make: string;
        model: string;
        provenance?: { source_id?: string };
      };
      out.push({
        make: dir.name,
        id: doc.id,
        model: doc.model,
        owned: doc.provenance?.source_id === EPA_SOURCE.key,
      });
    }
  }
  return out;
}

export function normaliseName(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export interface Selection {
  brands: Brand[];
  /** Makes the EPA carries that vPIC does not publish, with the reason, for the report. */
  skippedMakes: { make: string; reason: string }[];
  /** Models adopted from the existing tree rather than written by this wave. */
  adopted: { make: string; model: string; id: string }[];
  /** Model ids already taken in the tree, so a new id never collides. */
  usedIds: string[];
}

/**
 * Build the brand and model selection. Pure: the same inputs always give the same selection, so
 * `run-scale.ts --check` can prove the committed tree still matches what these rules produce.
 */
export function selectBrands(
  rows: EpaRow[],
  makes: VpicMake[],
  vpicModels: Map<number, string[]>,
  existing: ExistingModel[],
): Selection {
  const byMake = new Map<string, EpaRow[]>();
  for (const row of rows) {
    const list = byMake.get(row.make);
    if (list) list.push(row);
    else byMake.set(row.make, [row]);
  }

  const adopted: Selection['adopted'] = [];
  const skippedMakes: Selection['skippedMakes'] = [];
  const usedIds = existing.filter((entry) => !entry.owned).map((entry) => entry.id);
  const existingByMake = new Map<string, Set<string>>();
  for (const entry of existing) {
    if (entry.owned) continue;
    const set = existingByMake.get(entry.make) ?? new Set<string>();
    set.add(normaliseName(entry.model));
    existingByMake.set(entry.make, set);
  }

  const brands: Brand[] = [];
  const brandSlugs = new Set<string>();

  for (const make of [...byMake.keys()].sort()) {
    const resolved = resolveVpicMake(make, makes);
    if (!resolved) {
      skippedMakes.push({ make, reason: 'vPIC publishes no make of that name' });
      continue;
    }
    const brandSlug = slug(make);
    if (brandSlugs.has(brandSlug)) {
      skippedMakes.push({ make, reason: `another make already uses the slug "${brandSlug}"` });
      continue;
    }
    brandSlugs.add(brandSlug);

    const alreadyThere = existingByMake.get(brandSlug) ?? new Set<string>();
    const models: BrandModel[] = [];
    const byModel = new Map<string, EpaRow[]>();
    for (const row of byMake.get(make) ?? []) {
      const key = normaliseName(row.base_model);
      const list = byModel.get(key);
      if (list) list.push(row);
      else byModel.set(key, [row]);
    }
    const vpicNames = new Set(
      (vpicModels.get(resolved.make.make_id) ?? []).map((name) => normaliseName(name)),
    );

    for (const key of [...byModel.keys()].sort()) {
      const modelRows = byModel.get(key) ?? [];
      const name = tidyName(modelRows[0].base_model);
      const normalised = normaliseName(name);
      const existingEntry = existing.find(
        (entry) =>
          entry.make === brandSlug && normaliseName(entry.model) === normalised && !entry.owned,
      );
      if (alreadyThere.has(normalised) || existingEntry) {
        adopted.push({
          make: brandSlug,
          model: name,
          id: existingEntry?.id ?? normalised,
        });
        continue;
      }
      let id = slug(name);
      if (id === '') id = `${brandSlug}-${normalised.toLowerCase()}`;
      if (usedIds.includes(id)) id = `${brandSlug}-${id}`;
      let suffix = 2;
      const base = id;
      while (usedIds.includes(id)) {
        id = `${base}-${suffix}`;
        suffix += 1;
      }
      usedIds.push(id);
      models.push({
        name,
        id,
        model_years: [...new Set(modelRows.map((row) => row.year))].sort((a, b) => b - a),
        epa_rows: modelRows.length,
        vpic_confirmed: vpicNames.has(normalised),
      });
    }

    if (models.length === 0) {
      skippedMakes.push({ make, reason: 'every model the EPA carries is already in the tree' });
      continue;
    }

    brands.push({
      name: make,
      slug: brandSlug,
      manufacturer: {
        name: make,
        slug: brandSlug,
        vpic_make_id: resolved.make.make_id,
        vpic_make_name: resolved.make.make_name,
        match: resolved.match,
      },
      source_id: EPA_SOURCE.key,
      verification_status: 'unverified',
      models,
    });
  }

  return { brands, skippedMakes, adopted, usedIds };
}

/** The committed record of the selection, so a reviewer can read why each brand is here. */
export function buildBrandsDocument(selection: Selection): Record<string, unknown> {
  const models = selection.brands.reduce((total, brand) => total + brand.models.length, 0);
  return {
    generated_by: 'scripts/ingestion/scale-brands.ts',
    retrieved_at: RETRIEVED_AT,
    sources: [EPA_SOURCE, VPIC_MAKES_SOURCE],
    raw: {
      epa_rows: 'data/scale/raw/epa-vehicles.jsonl',
      vpic_makes: 'data/scale/raw/vpic-makes.json',
      vpic_models: 'data/scale/raw/vpic-models.json',
    },
    counts: {
      manufacturers: selection.brands.length,
      brands: selection.brands.length,
      models,
    },
    skipped_makes: selection.skippedMakes,
    adopted_models: selection.adopted,
    brands: selection.brands,
  };
}

function main(): void {
  const dryRun = process.argv.includes('--dry-run');
  const rows = readEpaRows();
  const makes = readVpicMakes();
  const selection = selectBrands(rows, makes, readVpicModels(), readExistingModels());

  const models = selection.brands.reduce((total, brand) => total + brand.models.length, 0);
  console.log(`manufacturers: ${selection.brands.length}`);
  console.log(`brands: ${selection.brands.length}`);
  console.log(`models: ${models} (adopted from the tree: ${selection.adopted.length})`);
  console.log(`makes skipped: ${selection.skippedMakes.length}`);
  for (const skipped of selection.skippedMakes)
    console.log(`  - ${skipped.make}: ${skipped.reason}`);
  if (dryRun) return;

  writeFileSync(join(SCALE_DIR, 'brands.json'), serialise(buildBrandsDocument(selection)), 'utf8');
  console.log('written: data/scale/brands.json');
}

if (process.argv[1]?.endsWith('scale-brands.ts') || process.argv[1]?.endsWith('scale-brands.js'))
  main();
