/**
 * The gate for `data/egypt/`. Everything the catalogue claims is checked here, against the
 * snapshots on disk, before a row is allowed near a database.
 *
 *   tsx scripts/ingestion/egypt-catalog/validate.ts
 *   tsx scripts/ingestion/egypt-catalog/validate.ts --json
 *   tsx scripts/ingestion/egypt-catalog/validate.ts --min-models 300 --min-brands 35
 *
 * What it refuses, and why:
 *
 *   1. a model with no `source_id`, or one that names a source not in the registry — the
 *      order's own rule: no row without a source.
 *   2. a name that is not printed in the snapshot its source points at. The evidence line has
 *      to be in the snapshot verbatim, and the name has to sit inside that line, so a name
 *      cannot be typed in from memory or corrected to what it "should" be.
 *   3. a snapshot whose header disagrees with the registry (url or retrieval date), so a page
 *      cannot be re-dated or re-pointed without being read again.
 *   4. a field this package did not read: price, trim, engine, power, a generation code. The
 *      file schema is closed to the models layer, so an invented attribute fails here rather
 *      than in review.
 *   5. a price anywhere in an evidence line — a currency amount or a JSON `price`/`modelPrice`
 *      field — and a line that is a data payload rather than the page printing a name. The order forbids prices in the catalogue, and an evidence line is the one place a
 *      price could slip in from the page without being a price column.
 *   6. two rows claiming one slug, or one (brand, name) — the catalogue's own uniqueness.
 *   7. a model year outside 2023–2027, or a year on a row whose evidence does not print it.
 *   8. fewer models or brands than the order asks for.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { slugOf } from './brands.js';
import { readSnapshotHeader, type SourceRecord } from './sources.js';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const DATA = join(ROOT, 'data', 'egypt');

export const MODEL_KEYS = new Set([
  'name',
  'slug',
  'body_style',
  'source_id',
  'evidence_kind',
  'evidence',
  'model_year',
]);
export const BRAND_KEYS = new Set(['brand', 'manufacturer', 'market', 'models']);
export const EVIDENCE_KINDS = new Set(['page_heading', 'page_line', 'page_title']);
export const PRICE_PATTERN = /(\d[\d,.]*\s*(EGP|USD|EUR|SAR|AED)|\b(EGP|USD|EUR|SAR|AED)\s*\d)/i;
/**
 * A price can also arrive without a currency next to it: the Nissan Egypt page publishes one
 * JSON blob per model whose `modelPrice` is the dealer's number, and a naive evidence pick
 * landed on that blob for three rows. A line carrying a price field is refused for the same
 * reason a line carrying "EGP" is.
 */
export const PRICE_FIELD_PATTERN = /"(modelPrice|price|msrp|priceDisclaimer)"\s*:/i;
/**
 * A line that opens a JSON object is a data payload, not the page printing a model name: the
 * Nissan Egypt blob starts `{"new-juke":{...`. This is the rule the price rule cannot cover on
 * its own, because a payload can carry data other than prices.
 */
export const DATA_BLOB_PATTERN = /\{"/;
/**
 * A name line is a line: a heading, a nav label, a sentence of prose. This is a backstop far
 * above the longest such line in the catalogue (548 characters, a Mercedes paragraph naming
 * three saloons) and far below any payload.
 */
export const MAX_EVIDENCE_LENGTH = 1000;
export const YEAR_MIN = 2023;
export const YEAR_MAX = 2027;

export interface Check {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ModelRow {
  name: string;
  slug: string;
  body_style: string | null;
  source_id: string;
  evidence_kind: string;
  evidence: string;
  model_year?: number;
}

export interface BrandFile {
  brand: string;
  manufacturer: string;
  market: string;
  models: ModelRow[];
}

export interface Catalogue {
  registry: { sources: SourceRecord[]; market?: { code: string; name: string } };
  brands: { file: string; data: BrandFile }[];
}

export function loadCatalogue(): Catalogue {
  const registry = JSON.parse(readFileSync(join(DATA, 'sources.json'), 'utf8'));
  const brands = readdirSync(join(DATA, 'models'))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((file) => ({
      file: `data/egypt/models/${file}`,
      data: JSON.parse(readFileSync(join(DATA, 'models', file), 'utf8')) as BrandFile,
    }));
  return { registry, brands };
}

/** The page text of a source, split from its header. */
export function snapshotBody(snapshotPath: string): string {
  const raw = readFileSync(join(ROOT, snapshotPath), 'utf8');
  const at = raw.indexOf('--- page text ---');
  if (at < 0) throw new Error(`snapshot has no page-text marker: ${snapshotPath}`);
  return raw.slice(at + '--- page text ---'.length).replace(/^\n/, '');
}

function normalise(value: string): string {
  return value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function validate(
  catalogue: Catalogue,
  options: { minModels: number; minBrands: number },
): { checks: Check[]; models: number; brands: number; sources: number } {
  const checks: Check[] = [];
  const add = (name: string, passed: boolean, detail: string) =>
    checks.push({ name, passed, detail });

  const sources = catalogue.registry.sources ?? [];
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  add('the registry has sources', sources.length > 0, `${sources.length} sources`);

  // ---- the registry against the snapshots ----
  const headerProblems: string[] = [];
  const bodies = new Map<string, Set<string>>();
  for (const source of sources) {
    const path = join(ROOT, source.snapshot);
    if (!existsSync(path)) {
      headerProblems.push(`${source.id}: snapshot missing (${source.snapshot})`);
      continue;
    }
    const header = readSnapshotHeader(path);
    if (header.url !== source.url)
      headerProblems.push(`${source.id}: header url ${header.url} != registry ${source.url}`);
    if (header.retrieved_at !== source.retrieved_at)
      headerProblems.push(
        `${source.id}: header date ${header.retrieved_at} != registry ${source.retrieved_at}`,
      );
    if (!source.terms?.reading) headerProblems.push(`${source.id}: no terms reading recorded`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(source.retrieved_at ?? ''))
      headerProblems.push(`${source.id}: retrieval date is not a date`);
    const body = snapshotBody(source.snapshot);
    bodies.set(
      source.id,
      new Set(
        body
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      ),
    );
  }
  add(
    'every snapshot agrees with the registry',
    headerProblems.length === 0,
    headerProblems.join('; ') || 'url, date and terms match',
  );

  // ---- the models ----
  const rowProblems: string[] = [];
  const slugs = new Map<string, string>();
  const names = new Map<string, string>();
  let models = 0;
  for (const { file, data } of catalogue.brands) {
    for (const key of Object.keys(data)) {
      if (!BRAND_KEYS.has(key)) rowProblems.push(`${file}: unknown brand key ${key}`);
    }
    if (!data.brand?.trim()) rowProblems.push(`${file}: brand is empty`);
    if (!data.manufacturer?.trim()) rowProblems.push(`${file}: manufacturer is empty`);
    if (data.market !== 'Egypt')
      rowProblems.push(`${file}: market is ${data.market}, and Egypt is the only market`);
    for (const row of data.models ?? []) {
      models += 1;
      const where = `${file}: ${row.name ?? '(no name)'}`;
      for (const key of Object.keys(row)) {
        if (!MODEL_KEYS.has(key)) rowProblems.push(`${where}: unknown key ${key}`);
      }
      if (!row.name?.trim()) rowProblems.push(`${where}: empty name`);
      if (row.slug !== `${slugOf(data.brand)}-${slugOf(row.name ?? '')}`)
        rowProblems.push(`${where}: slug ${row.slug} is not brand + name`);
      if (!row.source_id) rowProblems.push(`${where}: no source_id`);
      const source = sourceById.get(row.source_id);
      if (!source) {
        rowProblems.push(`${where}: source ${row.source_id} is not in the registry`);
        continue;
      }
      if (source.brand !== data.brand)
        rowProblems.push(`${where}: source belongs to ${source.brand}`);
      if (!EVIDENCE_KINDS.has(row.evidence_kind))
        rowProblems.push(`${where}: evidence_kind ${row.evidence_kind}`);
      if (row.body_style !== null)
        rowProblems.push(`${where}: body_style ${row.body_style} was never read from a page`);
      const lines = bodies.get(row.source_id);
      if (!lines?.has(row.evidence?.trim() ?? '')) {
        rowProblems.push(`${where}: evidence line is not in ${row.source_id}`);
        continue;
      }
      if (!normalise(row.evidence).includes(normalise(row.name)))
        rowProblems.push(`${where}: the evidence line does not print the name`);
      if (PRICE_PATTERN.test(row.evidence) || PRICE_FIELD_PATTERN.test(row.evidence))
        rowProblems.push(`${where}: the evidence line carries a price`);
      if (DATA_BLOB_PATTERN.test(row.evidence))
        rowProblems.push(`${where}: the evidence line is a data payload, not a printed name line`);
      if ((row.evidence ?? '').length > MAX_EVIDENCE_LENGTH)
        rowProblems.push(
          `${where}: the evidence line is ${row.evidence.length} characters, too long to be a name line`,
        );
      if (row.evidence_kind === 'page_heading' && !row.evidence.startsWith('#'))
        rowProblems.push(`${where}: a heading evidence line has to be a heading`);
      if (row.model_year !== undefined) {
        if (
          !Number.isInteger(row.model_year) ||
          row.model_year < YEAR_MIN ||
          row.model_year > YEAR_MAX
        )
          rowProblems.push(
            `${where}: model_year ${row.model_year} is outside ${YEAR_MIN}-${YEAR_MAX}`,
          );
        if (
          !row.evidence.includes(String(row.model_year)) &&
          !normalise(row.evidence).includes(String(row.model_year))
        )
          rowProblems.push(
            `${where}: model_year ${row.model_year} is not printed on the evidence line`,
          );
      }
      const slugOwner = slugs.get(row.slug);
      if (slugOwner) rowProblems.push(`${where}: slug ${row.slug} already used by ${slugOwner}`);
      slugs.set(row.slug, where);
      const nameKey = `${normalise(data.brand)}|${normalise(row.name)}`;
      const nameOwner = names.get(nameKey);
      if (nameOwner)
        rowProblems.push(`${where}: the same brand already lists ${row.name} (${nameOwner})`);
      names.set(nameKey, where);
    }
  }
  add(
    'every model row is sourced, printed and unique',
    rowProblems.length === 0,
    rowProblems.slice(0, 12).join('; ') || `${models} rows checked`,
  );

  // ---- the package's own size ----
  const brandsWithModels = catalogue.brands.filter((b) => (b.data.models ?? []).length > 0).length;
  add(
    `at least ${options.minModels} models`,
    models >= options.minModels,
    `${models} models from ${brandsWithModels} brands`,
  );
  add(
    `at least ${options.minBrands} brands with a model`,
    brandsWithModels >= options.minBrands,
    `${brandsWithModels} brands`,
  );

  // ---- what the package promises about verification ----
  add(
    'no row claims a verification level',
    !catalogue.brands.some((b) => (b.data.models ?? []).some((m) => 'verification_status' in m)),
    'the importer writes every row as unverified; the file layer does not set a level',
  );

  return { checks, models, brands: brandsWithModels, sources: sources.length };
}

function main(): void {
  const argv = process.argv.slice(2);
  const value = (flag: string, fallback: number) => {
    const at = argv.indexOf(flag);
    return at >= 0 ? Number(argv[at + 1]) : fallback;
  };
  const result = validate(loadCatalogue(), {
    minModels: value('--min-models', 300),
    minBrands: value('--min-brands', 35),
  });
  if (argv.includes('--json')) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const check of result.checks) {
      console.log(`${check.passed ? 'PASS' : 'FAIL'}  ${check.name} — ${check.detail}`);
    }
    console.log(`\n${result.models} models · ${result.brands} brands · ${result.sources} sources`);
    console.log(result.checks.every((c) => c.passed) ? 'ALL PASSED' : 'FAILED');
  }
  if (!result.checks.every((c) => c.passed)) process.exit(1);
}

if (process.argv[1] && process.argv[1].endsWith('validate.ts')) main();
