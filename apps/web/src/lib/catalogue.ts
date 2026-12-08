import { generatedFor } from './generated-images';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { VehicleSummary } from './api';
import { findDataDir } from './completeness';

/** The catalogue, read from the committed dataset instead of the API.
 *
 *  data/vehicles/<make>/<model>.json is the canonical source: 35 model files and
 *  every variant each one carries. The API path this page used before returned a
 *  slice, so the page and the repository disagreed about what the catalogue holds.
 *  Reading the dataset here means the site cannot drift from it again.
 *
 *  Nothing is invented. A field the dataset does not publish stays absent: the
 *  body style, for instance, is published for one model only, so a card without
 *  one renders without one rather than guessing. Trim strings keep the dataset's
 *  own spacing, odd or not, because that is the value on record. */
export interface CatalogueSignals {
  /** At least one field in this variant is flagged as needing a second source. */
  needsSecondSource: boolean;
  /** Every field this variant carries has a source URL recorded with it. */
  allSourced: boolean;
  /** Fields the dataset says the source does not publish for this variant. */
  unavailable: number;
}

export interface CatalogueItem extends VehicleSummary {
  makeSlug: string;
  market: string;
  signals: CatalogueSignals;
  photo?: string;
}

type ModelFile = {
  id?: string;
  make?: string;
  model?: string;
  market?: string;
  needs_second_source?: { variant?: string; field?: string }[];
  variants?: {
    name?: string;
    fields?: Record<string, { value?: unknown; source_url?: string | null }>;
    unavailable?: string[] | Record<string, string>;
  }[];
};

/* Model files written before the shape was settled stored `unavailable` as a
 * field-to-reason object; the schema and every tool since writes a list of field
 * names and keeps the reasons in `unavailable_reason`. Reading both means one
 * old file cannot take the build down, and normalising the files leaves one
 * shape in the repository. */
function unavailableFields(u?: string[] | Record<string, string> | null): string[] {
  if (!u) return [];
  return Array.isArray(u) ? u : Object.keys(u);
}

/** Brand spellings that are not title case of the slug. */
const MAKE_DISPLAY: Record<string, string> = {
  bmw: 'BMW',
  mg: 'MG',
  'mercedes-benz': 'Mercedes-Benz',
};

function displayMake(slug: string): string {
  const known = MAKE_DISPLAY[slug.toLowerCase()];
  if (known) return known;
  return slug
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('-');
}

/** The licensed photograph for a model, by dataset model id.
 *
 *  These five are the only licensed car photographs the repository holds. A model
 *  with no entry has no photograph, and the card says so instead of drawing a car. */
const MODEL_PHOTOS: Record<string, string> = {
  hilux: '/images/cars/toyota-hilux-double-cab.jpg',
  'land-cruiser-70-pickup': '/images/cars/toyota-land-cruiser-70-pickup.jpg',
  'c-class': '/images/cars/mercedes-benz-c-class.jpg',
  gle: '/images/cars/mercedes-benz-gle.jpg',
};

/** The single-cab Hilux is a different body from the double cab, so it takes its
 *  own photograph rather than the double cab's. */
function photoFor(modelId: string, trim: string): string | undefined {
  if (modelId === 'hilux' && /^SC[-\s]/i.test(trim)) {
    return '/images/cars/toyota-hilux-single-cab.jpg';
  }
  return MODEL_PHOTOS[modelId];
}

function readCatalogue(): CatalogueItem[] {
  const datasetDir = join(findDataDir(), 'vehicles');
  const items: CatalogueItem[] = [];
  for (const make of readdirSync(datasetDir, { withFileTypes: true })) {
    if (!make.isDirectory()) continue;
    const dir = join(datasetDir, make.name);
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      let model: ModelFile;
      try {
        model = JSON.parse(readFileSync(join(dir, file), 'utf8')) as ModelFile;
      } catch {
        continue;
      }
      const makeSlug = (model.make ?? make.name).toLowerCase();
      const modelId = model.id ?? file.replace(/\.json$/, '');
      const variants = model.variants ?? [];
      for (const [index, variant] of variants.entries()) {
        const fields = variant.fields ?? {};
        const values = Object.entries(fields).filter(
          ([, f]) => f?.value !== null && f?.value !== undefined,
        );
        const year = fields.model_year?.value;
        const bodyStyle = fields.body_style?.value;
        const trim = variant.name ?? '';
        const needsSecond = (model.needs_second_source ?? []).some((n) => n.variant === trim);
        const allSourced = values.length > 0 && values.every(([, f]) => Boolean(f.source_url));
        items.push({
          id: `${makeSlug}-${modelId}-${index}`,
          make: displayMake(makeSlug),
          model: model.model ?? modelId,
          year: typeof year === 'number' ? year : 0,
          trim,
          bodyStyle: typeof bodyStyle === 'string' ? bodyStyle : null,
          /* The dataset carries no content level and no verification verdict; both
             were constants in the stub. Nothing here pretends otherwise. */
          contentLevel: 0,
          verificationStatus: allSourced && !needsSecond ? 'sourced' : 'partial',
          makeSlug,
          market: model.market ?? '',
          signals: {
            needsSecondSource: needsSecond,
            allSourced,
            unavailable: unavailableFields(variant.unavailable).length,
          },
          photo: photoFor(modelId, trim),
        });
      }
    }
  }
  items.sort(
    (a, b) =>
      a.make.localeCompare(b.make) ||
      a.model.localeCompare(b.model) ||
      a.trim.localeCompare(b.trim),
  );
  return items;
}

let cache: CatalogueItem[] | null = null;

/** Every variant in the dataset. Never throws: a deployment built without the
 *  dataset beside the app renders an empty catalogue rather than a 500. */
export function catalogueItems(): CatalogueItem[] {
  if (cache) return cache;
  try {
    cache = readCatalogue();
  } catch {
    cache = [];
  }
  return cache;
}

/* ---------------------------------------------------------------------------
 * The catalogue shows one card per model, and the trims are chosen inside it.
 * The owner's decision: a model keeps one card, and the trim is picked within
 * it. So the grid is 35 models, a photograph appears once per model and never
 * repeats across cards, and the filters and the result count count models. */

export interface CatalogueTrim {
  /** The dataset's own trim string, spacing and all. */
  name: string;
  /** Position in the model file; the model page selects a trim by this. */
  index: number;
  /** Every field this trim carries has a source URL recorded with it. */
  sourced: boolean;
  /** The dataset flags at least one field of this trim for a second source. */
  needsSecondSource: boolean;
  unavailable: number;
}

export interface CatalogueModel {
  /** makeSlug plus the dataset model id: toyota-hilux, mercedes-benz-c-class. */
  id: string;
  makeSlug: string;
  make: string;
  model: string;
  /** The model year the dataset records, or 0 when it records none. */
  year: number;
  market: string;
  bodyStyle: string | null;
  photo?: string;
  /** Set when the picture is a generated illustration rather than a photograph. */
  photoGenerated?: { generatedAs: string; createdAt: string };
  trims: CatalogueTrim[];
  trimCount: number;
  /** How many of the model's trims have every field sourced. */
  trimsFullySourced: number;
  /** sourced when every trim is fully sourced and none needs a second source. */
  verificationStatus: 'sourced' | 'partial';
}

function readModels(): CatalogueModel[] {
  const datasetDir = join(findDataDir(), 'vehicles');
  const models: CatalogueModel[] = [];
  for (const make of readdirSync(datasetDir, { withFileTypes: true })) {
    if (!make.isDirectory()) continue;
    const dir = join(datasetDir, make.name);
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      let parsed: ModelFile;
      try {
        parsed = JSON.parse(readFileSync(join(dir, file), 'utf8')) as ModelFile;
      } catch {
        continue;
      }
      const makeSlug = (parsed.make ?? make.name).toLowerCase();
      const modelId = parsed.id ?? file.replace(/\.json$/, '');
      const variants = parsed.variants ?? [];
      if (variants.length === 0) continue;
      const trims: CatalogueTrim[] = variants.map((variant, index) => {
        const fields = variant.fields ?? {};
        const values = Object.entries(fields).filter(
          ([, f]) => f?.value !== null && f?.value !== undefined,
        );
        const name = variant.name ?? '';
        const needsSecond = (parsed.needs_second_source ?? []).some((n) => n.variant === name);
        return {
          name,
          index,
          sourced: values.length > 0 && values.every(([, f]) => Boolean(f.source_url)),
          needsSecondSource: needsSecond,
          unavailable: unavailableFields(variant.unavailable).length,
        };
      });
      /* A year or a body style is published per trim. The card speaks for the
         model, so it takes the year the file records and shows a body style only
         when every trim agrees on one. */
      const years = variants
        .map((v) => v.fields?.model_year?.value)
        .filter((y): y is number => typeof y === 'number');
      const bodies = variants
        .map((v) => v.fields?.body_style?.value)
        .filter((b): b is string => typeof b === 'string' && b.length > 0);
      const oneBody = bodies.length > 0 && new Set(bodies).size === 1 ? bodies[0] : null;
      const trimsFullySourced = trims.filter((t) => t.sourced && !t.needsSecondSource).length;
      /* A generated illustration wins over the licensed set for that model, and
         the card takes the small file. */
      const generated = generatedFor(`${makeSlug}-${modelId}`, 'small');
      models.push({
        id: `${makeSlug}-${modelId}`,
        makeSlug,
        make: displayMake(makeSlug),
        model: parsed.model ?? modelId,
        year: years.length ? Math.max(...years) : 0,
        market: parsed.market ?? '',
        bodyStyle: oneBody,
        /* One photograph per model: the model's own picture, never the same file
           on two cards and never a variant's. */
        photo: generated?.src ?? MODEL_PHOTOS[modelId],
        photoGenerated: generated
          ? { generatedAs: generated.generatedAs, createdAt: generated.createdAt }
          : undefined,
        trims,
        trimCount: trims.length,
        trimsFullySourced,
        verificationStatus:
          trimsFullySourced === trims.length && trims.length > 0 ? 'sourced' : 'partial',
      });
    }
  }
  models.sort((a, b) => a.make.localeCompare(b.make) || a.model.localeCompare(b.model));
  return models;
}

let modelCache: CatalogueModel[] | null = null;

/** Every model in the dataset, one entry each. Never throws: a deployment built
 *  without the dataset beside the app renders an empty catalogue rather than a 500. */
export function catalogueModels(): CatalogueModel[] {
  if (modelCache) return modelCache;
  try {
    modelCache = readModels();
  } catch {
    modelCache = [];
  }
  return modelCache;
}

/** One model by its catalogue id, for the model page. */
export function modelById(id: string): CatalogueModel | undefined {
  return catalogueModels().find((m) => m.id === id);
}

/** The spec fields a model file carries, for the model page's table.
 *  Field names stay as the dataset writes them; the page labels them. */
export type ModelSpec = {
  field: string;
  value: string;
  unit?: string;
  source?: string;
  missing: boolean;
};

export function modelSpecs(id: string, trimIndex: number): ModelSpec[] {
  const datasetDir = join(findDataDir(), 'vehicles');
  for (const make of readdirSync(datasetDir, { withFileTypes: true })) {
    if (!make.isDirectory()) continue;
    const dir = join(datasetDir, make.name);
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      let parsed: ModelFile;
      try {
        parsed = JSON.parse(readFileSync(join(dir, file), 'utf8')) as ModelFile;
      } catch {
        continue;
      }
      const makeSlug = (parsed.make ?? make.name).toLowerCase();
      const modelId = parsed.id ?? file.replace(/\.json$/, '');
      if (`${makeSlug}-${modelId}` !== id) continue;
      const variant = parsed.variants?.[trimIndex] ?? parsed.variants?.[0];
      if (!variant) return [];
      const fields = variant.fields ?? {};
      const missing = new Set(unavailableFields(variant.unavailable));
      const rows: ModelSpec[] = [];
      /* `*_basis` records how a figure was derived ("engine", "combined") and
         `*_code` repeats the row above it in shorthand ("4wd", "5mt"). Neither is
         a specification, so neither is a row: printing the basis as a value told
         the reader the power basis was "engine". */
      const isProvenance = (field: string): boolean =>
        field.endsWith('_basis') || field.endsWith('_code');
      for (const [field, f] of Object.entries(fields)) {
        if (isProvenance(field)) continue;
        if (f?.value === null || f?.value === undefined) continue;
        rows.push({
          field,
          value: String(f.value),
          unit: (f as { unit?: string }).unit,
          source: f.source_url ?? undefined,
          missing: false,
        });
      }
      for (const field of missing) {
        if (fields[field] || isProvenance(field)) continue;
        rows.push({ field, value: '', missing: true });
      }
      return rows;
    }
  }
  return [];
}
