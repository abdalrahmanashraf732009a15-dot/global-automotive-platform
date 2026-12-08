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
    unavailable?: string[];
  }[];
};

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
            unavailable: variant.unavailable?.length ?? 0,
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
