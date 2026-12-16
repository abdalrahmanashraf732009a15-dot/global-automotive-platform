/**
 * Order 056 / WP41 — the sources the scale-up reads, and the shapes it writes.
 *
 * Two public-domain U.S. Government datasets, and nothing else:
 *
 * - NHTSA vPIC (`GetAllMakes`) names the make. vPIC is the source the repository already uses for
 *   manufacturers (scripts/ingestion/ingest-nhtsa.ts), so the brand identity here is the same
 *   identity the database ingestion uses: one vPIC make becomes one manufacturer and one brand of
 *   the same name.
 * - The U.S. Department of Energy / EPA fuel-economy file (`vehicles.csv`, published by
 *   fueleconomy.gov) carries one row per certified configuration: model, model year, trim label,
 *   engine displacement, cylinders, transmission, drive and vehicle class. That is the honest way
 *   to reach real configurations instead of inventing generations and trims.
 *
 * Neither source is scraped. Both are downloaded once into `data/scale/raw/`, committed, and read
 * from there by every later step, so the generators are offline and reproducible and a reviewer can
 * check any value against the row it came from.
 *
 * A field a source does not publish is left out of the record and named in `unavailable`. Nothing
 * here estimates, interpolates or fills a gap: this pipeline writes `unverified` rows only.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const RAW_DIR = join(REPO_ROOT, 'data', 'scale', 'raw');
export const SCALE_DIR = join(REPO_ROOT, 'data', 'scale');
export const VEHICLES_DIR = join(REPO_ROOT, 'data', 'vehicles');
export const FIELDS_SCHEMA = join(REPO_ROOT, 'data', 'schema', 'fields.json');

/** The date every value in this wave was read from its source. One date, one wave. */
export const RETRIEVED_AT = '2026-12-16';

export interface TermsOfUse {
  /** What the source's own terms say about reuse, quoted or closely paraphrased. */
  position: string;
  /** Where those terms were read. */
  url: string;
}

export interface SourceRecord {
  /** The stable key a row cites. It is the `source_id` this wave writes on every row. */
  key: string;
  url: string;
  publisher: string;
  publisher_type: string;
  retrieved_at: string;
  terms_of_use: TermsOfUse;
  note?: string;
}

/**
 * The EPA/DOE file. `url` is the file's own address on fueleconomy.gov; the copy committed under
 * `data/scale/raw/` was fetched on `retrieved_at`. The site was serving a maintenance page to this
 * network on that date, so the bytes came from the Internet Archive's snapshot of 2026-11-29 of the
 * same URL - `note` says so, and the archive URL is recorded there rather than passed off as the
 * publisher's address.
 */
export const EPA_SOURCE: SourceRecord = {
  key: 'epa-fueleconomy-vehicles',
  url: 'https://www.fueleconomy.gov/feg/epadata/vehicles.csv.zip',
  publisher: 'U.S. Department of Energy and U.S. Environmental Protection Agency (fueleconomy.gov)',
  publisher_type: 'U.S. federal government dataset',
  retrieved_at: RETRIEVED_AT,
  terms_of_use: {
    position:
      'public domain: a U.S. Government work, published for reuse without permission or attribution',
    url: 'https://www.fueleconomy.gov/feg/download.shtml',
  },
  note: 'vehicles.csv from fueleconomy.gov (file dated 2026-11-20). fueleconomy.gov answered this network with a maintenance page on 2026-12-16, so the bytes were read from the Internet Archive snapshot https://web.archive.org/web/20261129155802/https://www.fueleconomy.gov/feg/epadata/vehicles.csv.zip of the same file; the committed extract is data/scale/raw/epa-vehicles.jsonl.',
};

export const VPIC_MAKES_SOURCE: SourceRecord = {
  key: 'nhtsa-vpic-makes',
  url: 'https://vpic.nhtsa.dot.gov/api/vehicles/GetAllMakes?format=json',
  publisher: 'National Highway Traffic Safety Administration (NHTSA), vPIC',
  publisher_type: 'U.S. federal government API',
  retrieved_at: RETRIEVED_AT,
  terms_of_use: {
    position: 'public domain: U.S. Government data, no licence required, no attribution required',
    url: 'https://vpic.nhtsa.dot.gov/api/',
  },
};

export const VPIC_MODELS_SOURCE: SourceRecord = {
  key: 'nhtsa-vpic-models',
  url: 'https://vpic.nhtsa.dot.gov/api/vehicles/GetModelsForMakeId',
  publisher: 'National Highway Traffic Safety Administration (NHTSA), vPIC',
  publisher_type: 'U.S. federal government API',
  retrieved_at: RETRIEVED_AT,
  terms_of_use: {
    position: 'public domain: U.S. Government data, no licence required, no attribution required',
    url: 'https://vpic.nhtsa.dot.gov/api/',
  },
};

/** One row of the EPA file, reduced to the columns this wave reads. */
export interface EpaRow {
  /** The EPA record id: the address of this configuration inside vehicles.csv. */
  id: string;
  make: string;
  /** The trim label the EPA publishes for this configuration (e.g. "Camry LE"). */
  model: string;
  /** The model name the row belongs to (e.g. "Camry"). */
  base_model: string;
  year: number;
  transmission: string;
  drive: string;
  /** Litres, as the source prints them. Empty for a battery-electric configuration. */
  displacement_l: string;
  cylinders: string;
  fuel_type: string;
  /** EPA "atvType": EV, Hybrid, Plug-in Hybrid, FCV, eFCV, FFV, Diesel, or empty. */
  atv_type: string;
  vehicle_class: string;
}

export interface VpicMake {
  make_id: number;
  make_name: string;
}

export function readEpaRows(): EpaRow[] {
  const text = readFileSync(join(RAW_DIR, 'epa-vehicles.jsonl'), 'utf8');
  return text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as EpaRow);
}

export function readVpicMakes(): VpicMake[] {
  const doc = JSON.parse(readFileSync(join(RAW_DIR, 'vpic-makes.json'), 'utf8')) as {
    makes: VpicMake[];
  };
  return doc.makes;
}

/** The vPIC model names per make, as `GetModelsForMakeId` returned them. */
export function readVpicModels(): Map<number, string[]> {
  const doc = JSON.parse(readFileSync(join(RAW_DIR, 'vpic-models.json'), 'utf8')) as {
    makes: { make_id: number; models: string[] }[];
  };
  return new Map(doc.makes.map((entry) => [entry.make_id, entry.models]));
}

/** The schema's field vocabulary, so a generated field can never fall outside it. */
export function loadFields(): string[] {
  const doc = JSON.parse(readFileSync(FIELDS_SCHEMA, 'utf8')) as { fields: string[] };
  return doc.fields;
}

/**
 * A slug, in the shape the dataset gate requires: lowercase ASCII, digits and single hyphens.
 * Accents are folded rather than dropped so "Citroën" keeps its letters.
 */
export function slug(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** A name with its padding and repeated spaces collapsed, so the gate's formatting rule holds. */
export function tidyName(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** The dataset's own JSON shape: two-space indent and a trailing newline, as prettier writes it. */
export function serialise(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** The source record as a dataset file carries it (the shape the gates check). */
export function sourceEntry(source: SourceRecord): Record<string, unknown> {
  return {
    url: source.url,
    retrieved_at: source.retrieved_at,
    publisher: source.publisher,
    publisher_type: source.publisher_type,
    terms_of_use: { position: source.terms_of_use.position, url: source.terms_of_use.url },
    ...(source.note ? { note: source.note } : {}),
  };
}

/** One value, with the record it was read from. Every field in this wave is built with this. */
export function field(
  value: string | number,
  evidence: string,
  unit?: string,
): Record<string, unknown> {
  return {
    value,
    ...(unit ? { unit } : {}),
    source_url: EPA_SOURCE.url,
    retrieved_at: EPA_SOURCE.retrieved_at,
    evidence,
  };
}
