/**
 * The gate for `data/egypt/`. Everything the catalogue claims is checked here, against the
 * manifest, before a row is allowed near a database.
 *
 * The page text is no longer part of this package (order 066: the supervisor's decision on
 * #235 and #245 was that page text, prices and HTML leave the tree). What a row keeps is the
 * page's url, the day it was read, the sha256 of the text that was read, and the line of that
 * text the fact came from. The text itself lives outside the repository, in the archive the
 * manifest names, so a reviewer can re-read the page and compare its hash — and the tree holds
 * facts and their provenance, not other people's pages.
 *
 *   tsx scripts/ingestion/egypt-catalog/validate.ts
 *   tsx scripts/ingestion/egypt-catalog/validate.ts --json
 *   tsx scripts/ingestion/egypt-catalog/validate.ts --min-models 300 --min-brands 35
 *
 * What it refuses, and why:
 *
 *   1. a model with no `source_id`, or one that names a source not in the registry — the
 *      order's own rule: no row without a source.
 *   2. a row whose `evidence_line` is not a line of the text the source's `snapshot_sha256`
 *      names: past the end of it, or not a line number at all.
 *   3. a source with no manifest — no sha256, no size, no line count, no retrieval date, no
 *      terms reading, or one that still points at a page file inside the tree.
 *   4. a field this package did not read: price, trim, engine, power, a generation code. The
 *      file schema is closed to the models layer, so an invented attribute fails here rather
 *      than in review.
 *   5. a price anywhere in a row — a currency amount or a JSON `price`/`modelPrice` field. The
 *      order forbids prices in the catalogue, and the row is now the only place one could sit.
 *   6. two rows claiming one slug, or one (brand, name) — the catalogue's own uniqueness.
 *   7. a model year outside 2023–2027.
 *   8. fewer models or brands than the order asks for.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { slugOf } from './brands.js';
import type { SourceRecord } from './sources.js';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const DATA = join(ROOT, 'data', 'egypt');

export const SNAPSHOTS_DIR = join(ROOT, 'data', 'egypt', 'snapshots');
export const MODEL_KEYS = new Set([
  'name',
  'slug',
  'body_style',
  'source_id',
  'evidence_kind',
  'evidence_line',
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
  /** The line of the archived page text the fact was read from. */
  evidence_line: number;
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

  // ---- the manifest: a source is a page we no longer keep ----
  const manifestProblems: string[] = [];
  for (const source of sources) {
    if (!/^[0-9a-f]{64}$/.test(source.snapshot_sha256 ?? ''))
      manifestProblems.push(`${source.id}: no sha256 of the page text`);
    if (!(source.snapshot_bytes > 0)) manifestProblems.push(`${source.id}: no size recorded`);
    if (!(source.snapshot_lines > 0)) manifestProblems.push(`${source.id}: no line count recorded`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(source.retrieved_at ?? ''))
      manifestProblems.push(`${source.id}: retrieval date is not a date`);
    if (!source.terms?.reading) manifestProblems.push(`${source.id}: no terms reading recorded`);
    if (!source.archive) manifestProblems.push(`${source.id}: no archive path for the text`);
    if ('snapshot' in source)
      manifestProblems.push(`${source.id}: still points at a page file inside the tree`);
  }
  add(
    'every source carries its manifest: url, date, sha256, size, line count, archive',
    manifestProblems.length === 0,
    manifestProblems.slice(0, 12).join('; ') || `${sources.length} sources hashed`,
  );

  const snapshotsOnDisk = existsSync(SNAPSHOTS_DIR) ? readdirSync(SNAPSHOTS_DIR) : [];
  add(
    'no page text is kept in the tree',
    snapshotsOnDisk.length === 0,
    snapshotsOnDisk.length === 0
      ? 'data/egypt/snapshots is absent or empty'
      : `${snapshotsOnDisk.length} files are still in data/egypt/snapshots`,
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
      if (!Number.isInteger(row.evidence_line) || row.evidence_line < 1) {
        rowProblems.push(`${where}: evidence_line is not a line number`);
      } else if (row.evidence_line > source.snapshot_lines) {
        rowProblems.push(
          `${where}: evidence_line ${row.evidence_line} is past the end of ${source.id} ` +
            `(${source.snapshot_lines} lines)`,
        );
      }
      // A price can no longer hide in an evidence line, because there is no evidence line:
      // a row is a name, a slug, a source, a line number and a year. Any field that still
      // carries a currency amount is refused here.
      for (const value of Object.values(row)) {
        if (
          typeof value === 'string' &&
          (PRICE_PATTERN.test(value) || PRICE_FIELD_PATTERN.test(value))
        )
          rowProblems.push(`${where}: a field carries a price`);
      }
      if (row.model_year !== undefined) {
        if (
          !Number.isInteger(row.model_year) ||
          row.model_year < YEAR_MIN ||
          row.model_year > YEAR_MAX
        )
          rowProblems.push(
            `${where}: model_year ${row.model_year} is outside ${YEAR_MIN}-${YEAR_MAX}`,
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
    'every model row is sourced, referenced and unique',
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
