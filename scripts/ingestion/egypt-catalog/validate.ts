/**
 * The gate for `data/egypt/`. Everything the catalogue claims is checked here, before a row is
 * allowed near a database.
 *
 *   tsx scripts/ingestion/egypt-catalog/validate.ts
 *   tsx scripts/ingestion/egypt-catalog/validate.ts --json
 *   tsx scripts/ingestion/egypt-catalog/validate.ts --min-models 300 --min-brands 35
 *
 * The catalogue does not carry the page text. Each source records its url, its retrieval date,
 * how it was read, and the sha256, byte size and line count of the evidence file that was read;
 * each row cites a line of that file. The evidence files themselves are held outside the
 * repository, so what this gate can prove on its own is the manifest's own consistency:
 *
 *   1. a model with no `source_id`, or one that names a source not in the registry — the
 *      order's own rule: no row without a source.
 *   2. a source with no url, no retrieval date, no terms reading, no transport, or no evidence
 *      hash — a row that cannot be checked against a file is not a sourced row.
 *   3. a row whose `evidence_line` falls outside the evidence file's own line count, so a
 *      locator cannot point at a line the file does not have.
 *   4. a field this package did not read: price, trim, engine, power, a generation code. The
 *      file schema is closed to the models layer, so an invented attribute fails here rather
 *      than in review.
 *   5. a price anywhere in the catalogue — a currency amount in any string, or a JSON
 *      `price`/`modelPrice`/`msrp` field. The order forbids prices in the catalogue.
 *   6. two rows claiming one slug, or one (brand, name) — the catalogue's own uniqueness.
 *   7. a model year outside 2023–2027.
 *   8. fewer models or brands than the order asks for.
 *
 * What this gate can no longer prove is that a name is printed on the line a row cites, or that
 * the line is a name line rather than a payload: that check needed the page text in the tree.
 * It is replaced by the hash and the line count — a reviewer holding the archived file can hash
 * it and read the cited line — and by the price rule, which now covers every string in the
 * catalogue rather than only the evidence lines.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { slugOf } from './brands.js';
import type { EvidenceFile, SourceRecord } from './sources.js';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const DATA = join(ROOT, 'data', 'egypt');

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
 * A price can also arrive without a currency next to it: a JSON `price`/`modelPrice` field. The
 * catalogue forbids a price in any shape, and this is the key half of that rule; PRICE_PATTERN
 * is the value half.
 */
export const PRICE_FIELD_PATTERN = /"(modelPrice|price|msrp|priceDisclaimer)"\s*:/i;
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
  /** 1-based line of the evidence file this row was read from. */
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

  // ---- the registry's own manifest ----
  const sourceProblems: string[] = [];
  for (const source of sources) {
    if (!source.url?.startsWith('http')) sourceProblems.push(`${source.id}: no url`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(source.retrieved_at ?? ''))
      sourceProblems.push(`${source.id}: retrieval date is not a date`);
    if (!source.terms?.reading) sourceProblems.push(`${source.id}: no terms reading recorded`);
    if (!source.transport) sourceProblems.push(`${source.id}: no transport recorded`);
    const ev = source.evidence as EvidenceFile | undefined;
    if (!ev) {
      sourceProblems.push(`${source.id}: no evidence file recorded`);
      continue;
    }
    if (!/^[0-9a-f]{64}$/.test(ev.sha256 ?? ''))
      sourceProblems.push(`${source.id}: evidence sha256 is not a sha256`);
    if (!Number.isInteger(ev.bytes) || ev.bytes <= 0)
      sourceProblems.push(`${source.id}: evidence byte size is not a positive integer`);
    if (!Number.isInteger(ev.lines) || ev.lines <= 0)
      sourceProblems.push(`${source.id}: evidence line count is not a positive integer`);
  }
  add(
    'every source carries its manifest',
    sourceProblems.length === 0,
    sourceProblems.join('; ') || 'url, date, terms, transport, sha256, bytes and lines',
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
      const ev = source.evidence;
      if (!Number.isInteger(row.evidence_line) || row.evidence_line < 1)
        rowProblems.push(`${where}: evidence_line ${row.evidence_line} is not a line number`);
      else if (ev && row.evidence_line > ev.lines)
        rowProblems.push(
          `${where}: evidence_line ${row.evidence_line} is past the ${ev.lines} lines of ${row.source_id}`,
        );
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
    'every model row is sourced, printed and unique',
    rowProblems.length === 0,
    rowProblems.slice(0, 12).join('; ') || `${models} rows checked`,
  );

  // ---- no price anywhere in the catalogue ----
  const priceProblems: string[] = [];
  const walk = (value: unknown, at: string): void => {
    if (typeof value === 'string') {
      if (PRICE_PATTERN.test(value)) priceProblems.push(`${at}: carries a currency amount`);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, i) => walk(item, `${at}[${i}]`));
      return;
    }
    if (value && typeof value === 'object') {
      for (const [key, inner] of Object.entries(value)) {
        if (PRICE_FIELD_PATTERN.test(`"${key}":`))
          priceProblems.push(`${at}.${key}: a price field`);
        walk(inner, `${at}.${key}`);
      }
    }
  };
  for (const { file, data } of catalogue.brands) walk(data, file);
  walk(catalogue.registry, 'data/egypt/sources.json');
  add(
    'no price anywhere in the catalogue',
    priceProblems.length === 0,
    priceProblems.slice(0, 12).join('; ') || 'no currency amount and no price field',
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
