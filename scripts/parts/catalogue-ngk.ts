/**
 * Reads the NGK spark plug and glow plug catalogue into the two feeds WP44 imports:
 * the part numbers it lists, and the applications that say what each one fits.
 *
 * Why a parser and not a spreadsheet: the catalogue is the only free, citable
 * source of real part numbers this project has. Every row it produces names the
 * printed page it was read from, so a reviewer opens the PDF at that page and
 * sees the row. Nothing is inferred: a part number is the number the page prints,
 * a vehicle is the manufacturer and model series the page prints, and a year is
 * the first model year the page prints. What the page does not print is not
 * written - a plug whose application row lists several model series at once gets
 * no fitment, because the page does not say which engine belongs to which model.
 *
 * Input: the text `pdftotext -layout` extracts from the catalogue PDF. That is a
 * deliberate dependency on a tool that reads the document's own layout: the
 * columns are what makes a row a row, and a PDF library that guesses them would
 * put a part number next to the wrong vehicle.
 *
 *   pdftotext -layout ngk_catalogue_sparkplugglowplug_2026-2027_en.pdf ngk.txt
 *   tsx scripts/parts/catalogue-ngk.ts --text ngk.txt --write
 *   tsx scripts/parts/catalogue-ngk.ts --text ngk.txt --check
 *
 * `--write` regenerates the committed feeds; `--check` refuses a feed that the
 * committed text no longer produces, which is how CI keeps the two in step.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const CATALOGUE = {
  key: 'ngk-catalogue-2026',
  title: 'NGK Spark Plug & Glow Plug Catalogue 2026-2027 (Niterra)',
  url: 'https://www.ngkntk.com/fileadmin/general_content_all_countries/catalogues/2026/ngk_catalogue_sparkplugglowplug_2026-2027_en.pdf',
  retrievedAt: '2026-12-16',
  /** The PDF's own page 1 is a cover: printed page = extracted page index - 3. */
  pageOffset: 3,
  /** Printed pages of the two application sections, read from the catalogue's contents. */
  sparkPlugPages: [173, 634] as const,
  glowPlugPages: [635, 948] as const,
} as const;

export const SPARK_PLUG_CATEGORY = 'spark-plug';
export const BRAND = 'NGK';

export interface CatalogueRow {
  /** The page number printed on the page, so a reviewer can open the PDF at it. */
  printedPage: number;
  brand: string | null;
  model: string | null;
  variant: string;
  kw: number;
  cylinders: number;
  yearFrom: number;
  yearTo: number | null;
  plugType: string;
  /** The NGK stock number: the number a parts counter orders by. */
  stockNumber: string;
}

export interface ParsedCatalogue {
  rows: CatalogueRow[];
  brands: string[];
}

export interface FeedPart {
  sku: string;
  mpn: string;
  name: string;
  brand: string;
  category: string;
  description: string;
  sourceKey: string;
  sourceUrl: string;
  fetchedAt: string;
}

export interface FeedClaim {
  sku: string;
  brand: string;
  model: string;
  modelYear: number;
  note: string;
  sourceKey: string;
  sourceUrl: string;
  fetchedAt: string;
  /**
   * The row's own year starts before the model series does. The catalogue prints both,
   * so the row is kept as printed and flagged rather than corrected: a reviewer sees the
   * conflict instead of a number somebody quietly moved.
   */
  year_conflict?: true;
  /** Why the row is flagged, in the row's own numbers and the page they are printed on. */
  year_conflict_reason?: string;
}

/** `pdftotext` prints a backspace where the document kerns two runs together. */
const BACKSPACE = String.fromCharCode(8);
const normalise = (text: string): string => text.split(BACKSPACE).join(' ');

const ROW =
  /^(?<variant>\S.*?)\s{2,}(?<displacement>\d\.\d)\s+(?<kw>\d{1,3})\s+(?<cylinders>\d{1,2})\s+(?<from>\d{2}\.\d{2})\s*-\s*(?<to>\d{2}\.\d{2})?\s*(?<rest>.*)$/;
const PAIR =
  /(?<gap>\d+[.,]\d+)\s+(?<plugType>[A-Z][A-Z0-9-]{2,})\s+(?<stockNumber>\d{3,6})(?:\s|$)/;
const HEADER = /^[A-Z0-9][A-Z0-9 ËÉ&()./_+,-]{1,45}$/;

/** The manufacturers index, pages 2-3: the catalogue's own list of makes it covers. */
export function readBrands(pages: readonly string[]): string[] {
  const index = `${pages[2] ?? ''}\n${pages[3] ?? ''}`;
  const brands = new Set<string>();
  for (const line of index.split('\n')) {
    for (const match of line.matchAll(/([A-Z][A-Z0-9 ËÉ&().-]{1,25}?)\s*(\d{3})(?=\s{2,}|$)/g)) {
      const name = match[1]?.trim();
      if (name) brands.add(name);
    }
  }
  return [...brands].sort();
}

/** `08.08` is August 2008 and `02.97` is February 1997, as the catalogue prints them. */
export function monthYearToYear(value: string): number {
  const year = Number(value.slice(3));
  return year < 50 ? 2000 + year : 1900 + year;
}

/**
 * One row per printed application line. The brand and the model series are the
 * last header lines above the row, carried across a page break because a brand's
 * block continues onto the next page without repeating its name.
 */
export function parseCatalogue(text: string): ParsedCatalogue {
  const pages = normalise(text).split('\f');
  const brands = new Set(readBrands(pages));
  const rows: CatalogueRow[] = [];
  let brand: string | null = null;
  let model: string | null = null;

  pages.forEach((page, index) => {
    for (const line of page.split('\n')) {
      if (!line.trim()) continue;
      const row = ROW.exec(line);
      const pair = row ? PAIR.exec(row.groups?.rest ?? '') : null;
      if (row?.groups && pair?.groups) {
        rows.push({
          printedPage: index - CATALOGUE.pageOffset,
          brand,
          model,
          variant: row.groups.variant!.trim(),
          kw: Number(row.groups.kw),
          cylinders: Number(row.groups.cylinders),
          yearFrom: monthYearToYear(row.groups.from!),
          yearTo: row.groups.to ? monthYearToYear(row.groups.to) : null,
          plugType: pair.groups.plugType!,
          stockNumber: pair.groups.stockNumber!,
        });
        continue;
      }
      const header = line.replace(/\s+$/, '');
      if (header.length - header.trimStart().length > 2) continue;
      const name = header.trim();
      if (!HEADER.test(name) || /^\d+$/.test(name)) continue;
      if (brands.has(name)) {
        brand = name;
        model = null;
      } else if (brand) {
        model = name;
      }
    }
  });

  return { rows, brands: [...brands].sort() };
}

const inRange = (page: number, range: readonly [number, number]): boolean =>
  page >= range[0] && page <= range[1];

const pageUrl = (page: number): string => `${CATALOGUE.url}#page=${page}`;

const isSparkPlugRow = (row: CatalogueRow): boolean =>
  inRange(row.printedPage, CATALOGUE.sparkPlugPages);

/** `145 (930_)` is model series 145 on platform 930: the model is `145`. */
export function splitModelSeries(series: string): { model: string; platform: string | null } {
  const match = /^(?<model>[^(]+?)\s*\((?<platform>[^)]+)\)\s*$/.exec(series.trim());
  if (!match?.groups) return { model: series.trim(), platform: null };
  return { model: match.groups.model!.trim(), platform: match.groups.platform!.trim() };
}

/**
 * The part numbers the catalogue lists in its spark plug application section.
 * One row per stock number, on the first page that prints it. Glow plugs are in
 * the catalogue too, and are left out on purpose: the 100 categories the
 * taxonomy fixes (scripts/parts/categories.ts) has no glow plug, and a product
 * cannot be filed under a category that does not exist.
 */
export function sparkPlugProducts(rows: readonly CatalogueRow[]): FeedPart[] {
  const first = new Map<string, CatalogueRow>();
  for (const row of rows) {
    if (!isSparkPlugRow(row)) continue;
    const key = `${row.plugType}|${row.stockNumber}`;
    const seen = first.get(key);
    if (!seen || row.printedPage < seen.printedPage) first.set(key, row);
  }
  return [...first.values()]
    .map((row) => ({
      sku: `${BRAND}-${row.stockNumber}`,
      mpn: row.stockNumber,
      name: `${BRAND} ${row.plugType}`,
      brand: BRAND,
      category: SPARK_PLUG_CATEGORY,
      description:
        `Spark plug, ${BRAND} type ${row.plugType}, stock number ${row.stockNumber}. ` +
        `Read from the ${CATALOGUE.title}, printed page ${row.printedPage}.`,
      sourceKey: CATALOGUE.key,
      sourceUrl: pageUrl(row.printedPage),
      fetchedAt: CATALOGUE.retrievedAt,
    }))
    .sort((a, b) => a.sku.localeCompare(b.sku));
}

/**
 * The applications the catalogue prints for those parts.
 *
 * A row is claimed only when the page names one model series for it. A row whose
 * model line lists several series (`AYGO, CAMRY, C-HR`) says that at least one of
 * them takes the plug and not which engine belongs to which, so it is counted as
 * ambiguous and left out rather than written as several claims the page does not
 * make.
 */
export function fitmentClaims(rows: readonly CatalogueRow[]): {
  claims: FeedClaim[];
  ambiguous: number;
  unattributed: number;
} {
  const claims = new Map<string, FeedClaim>();
  let ambiguous = 0;
  let unattributed = 0;
  for (const row of rows) {
    if (!isSparkPlugRow(row)) continue;
    if (!row.brand || !row.model) {
      unattributed += 1;
      continue;
    }
    if (row.model.includes(',') || row.model.includes('/')) {
      ambiguous += 1;
      continue;
    }
    const { model, platform } = splitModelSeries(row.model);
    const key = [`${BRAND}-${row.stockNumber}`, row.brand, model, row.yearFrom].join('|');
    if (claims.has(key)) continue;
    const until = row.yearTo ? String(row.yearTo) : 'still in production at the print date';
    claims.set(key, {
      sku: `${BRAND}-${row.stockNumber}`,
      brand: row.brand,
      model,
      modelYear: row.yearFrom,
      note:
        `Application: ${row.variant}, ${row.kw} kW, ${row.cylinders} cylinders, model year ` +
        `${row.yearFrom} to ${until}${platform ? `, platform ${platform}` : ''}. ` +
        `Read from the ${CATALOGUE.title}, printed page ${row.printedPage}.`,
      sourceKey: CATALOGUE.key,
      sourceUrl: pageUrl(row.printedPage),
      fetchedAt: CATALOGUE.retrievedAt,
    });
  }
  const sorted = [...claims.values()].sort(
    (a, b) =>
      a.sku.localeCompare(b.sku) ||
      a.brand.localeCompare(b.brand) ||
      a.model.localeCompare(b.model) ||
      a.modelYear - b.modelYear,
  );
  return { claims: sorted, ambiguous, unattributed };
}

export interface FeedSummary {
  products: number;
  claims: number;
  vehicles: number;
  makes: number;
  ambiguousRows: number;
  unattributedRows: number;
}

export function summarise(parsed: ParsedCatalogue): FeedSummary {
  const products = sparkPlugProducts(parsed.rows);
  const { claims, ambiguous, unattributed } = fitmentClaims(parsed.rows);
  return {
    products: products.length,
    claims: claims.length,
    vehicles: new Set(claims.map((claim) => `${claim.brand}|${claim.model}`)).size,
    makes: new Set(claims.map((claim) => claim.brand)).size,
    ambiguousRows: ambiguous,
    unattributedRows: unattributed,
  };
}

const FEEDS = new URL('./feeds/', import.meta.url);
const PRODUCTS_PATH = new URL('ngk-2026-spark-plugs.json', FEEDS);
const CLAIMS_PATH = new URL('ngk-2026-fitments.json', FEEDS);

const render = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

function main(): void {
  const args = process.argv.slice(2);
  const index = args.indexOf('--text');
  const path = index === -1 ? null : args[index + 1];
  if (!path) {
    console.error(
      'usage: tsx scripts/parts/catalogue-ngk.ts --text <catalogue.txt> [--write|--check]',
    );
    process.exitCode = 1;
    return;
  }
  const parsed = parseCatalogue(readFileSync(path, 'utf8'));
  const products = sparkPlugProducts(parsed.rows);
  const { claims, ambiguous, unattributed } = fitmentClaims(parsed.rows);
  const summary = summarise(parsed);
  console.log(`rows: ${parsed.rows.length}  brands: ${parsed.brands.length}`);
  console.log(
    `products: ${summary.products}  claims: ${summary.claims}  vehicles: ${summary.vehicles}  makes: ${summary.makes}`,
  );
  console.log(`rows with several model series (no claim): ${ambiguous}`);
  console.log(`rows with no brand or model line (no claim): ${unattributed}`);

  if (args.includes('--write')) {
    mkdirSync(FEEDS, { recursive: true });
    writeFileSync(PRODUCTS_PATH, render(products));
    writeFileSync(CLAIMS_PATH, render(claims));
    console.log(`wrote ${fileURLToPath(PRODUCTS_PATH)} and ${fileURLToPath(CLAIMS_PATH)}`);
    return;
  }
  if (args.includes('--check')) {
    const committedProducts = readFileSync(PRODUCTS_PATH, 'utf8');
    const committedClaims = readFileSync(CLAIMS_PATH, 'utf8');
    const drift: string[] = [];
    if (committedProducts !== render(products)) drift.push(fileURLToPath(PRODUCTS_PATH));
    if (committedClaims !== render(claims)) drift.push(fileURLToPath(CLAIMS_PATH));
    if (drift.length) {
      console.error(`the committed feeds are not what the catalogue produces: ${drift.join(', ')}`);
      process.exitCode = 1;
      return;
    }
    console.log('the committed feeds match the catalogue');
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')) {
  main();
}
