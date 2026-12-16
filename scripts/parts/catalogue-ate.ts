/**
 * Reads the ATE brake catalogues into the two feeds the parts pipeline imports.
 *
 * Why ATE and not the Bosch catalogues this package started with: the Bosch
 * documents reachable from boschaftermarket.com are country editions for India
 * (GST/HSN tax tables in the front matter, application rows naming Tata and Tata
 * Cummins), and the Bosch sensor list has no make column at all. Filing those
 * rows would be the US-programme mistake in another flag: real data, wrong
 * market, and a count that serves nobody in Egypt. ATE (Continental) publishes
 * the European application catalogue as a document, and its makes are the ones
 * sold in Egypt. The finding is recorded in docs/reports/m2-wp44b-ate-brakes.md.
 *
 * What a row is: the catalogue prints a model header
 *
 *   OPEL - ASTRA G CLASSIC Stufenheck (T98) 03/04→07/09
 *
 * then a component line (`Bremsbackensatz`, `Bremstrommel`, …), then one row per
 * engine version carrying a part number. The make is on the header line, so it
 * is read and never inferred. A row above the first header has no make, and is
 * counted as unlinked instead of guessed.
 *
 * Categories: the 100 part types are the supervisor's, so a component is filed
 * only when the taxonomy already has its type. In the drum-brake catalogue that
 * is brake shoes and brake drums; handbrake cables, wheel cylinders, accessory
 * kits and TopKits have no category and are left out, counted in the report.
 *
 * Input: `pdftotext -layout` of the catalogue PDF.
 *   tsx scripts/parts/catalogue-ate.ts --text ate.txt --write
 *   tsx scripts/parts/catalogue-ate.ts --text ate.txt --check
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { FeedClaim, FeedPart } from './catalogue-ngk.js';

export const ATE_DRUM_BRAKES = {
  key: 'ate-drum-brakes-2026',
  title: 'ATE drum brakes catalogue 2026 (AUMOVIO Aftermarket / Continental)',
  url: 'https://www.ate-brakes.com/media/6559/catalogue-ate-drum-brakes-trommelbremsen-2026.pdf',
  retrievedAt: '2026-12-16',
  /** The PDF's page 1 prints "1" at the foot, so the printed page is the index plus one. */
  pageOffset: 1,
} as const;

export const BRAND = 'ATE';

/**
 * The closed list of components this package files, and the category each one is.
 * A component that is not here is not filed under something close: it is left out
 * and counted. The German is the catalogue's own word for the part.
 */
export const CATEGORY_BY_COMPONENT: Readonly<Record<string, string>> = {
  Bremsbackensatz: 'brake-shoe',
  'Bremsbackensatz, Feststellbremse': 'brake-shoe',
  Bremstrommel: 'brake-drum',
};

export interface AteRow {
  printedPage: number;
  brand: string | null;
  model: string;
  platform: string | null;
  /** The model year the model header starts at, which is what a claim is dated by. */
  modelYearFrom: number;
  modelYearTo: number | null;
  component: string | null;
  engineVariant: string | null;
  kw: number | null;
  partNumber: string;
  shortCode: string;
}

export interface AteParse {
  rows: AteRow[];
  /** Rows with no model header above them: no make, so nothing is claimed for them. */
  unlinked: number;
  /** Application rows in total, including the ones no category covers. */
  total: number;
}

const BACKSPACE = String.fromCharCode(8);
const normalise = (text: string): string => text.split(BACKSPACE).join(' ');

/** `OPEL - ASTRA G CLASSIC Stufenheck (T98) 03/04→07/09` */
const HEADER =
  /^([A-ZÄÖÜ][A-ZÄÖÜ0-9 .&/+-]{1,40}?) - (.+?) (\d{2})\/(\d{2})\s*→\s*(\d{2})\/(\d{2})\s*$/;
const PART = /\b(\d{2}\.\d{4}-\d{4}\.\d)\s+(\d{6})\b/;
const COMPONENT = /^[A-ZÄÖÜ][A-Za-zÄÖÜäöüß ,./&()-]{3,60}$/;
const ENGINE = /^(.{1,42}?)\s+(\d{2,3})\s+(?:-\s+)?(\d{2})\/(\d{2})→/;

const twoDigitsToYear = (value: string): number => {
  const year = Number(value);
  return year < 50 ? 2000 + year : 1900 + year;
};

export function parseAte(text: string): AteParse {
  const pages = normalise(text).split('\f');
  const rows: AteRow[] = [];
  let total = 0;
  let unlinked = 0;
  let brand: string | null = null;
  let model: string | null = null;
  let platform: string | null = null;
  let modelYearFrom: number | null = null;
  let modelYearTo: number | null = null;
  let component: string | null = null;

  pages.forEach((page, index) => {
    for (const raw of page.split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (!line.trim()) continue;
      const header = HEADER.exec(line.trim());
      if (header) {
        brand = header[1]!.trim();
        const series = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(header[2]!.trim());
        model = series ? series[1]!.trim() : header[2]!.trim();
        platform = series ? series[2]!.trim() : null;
        // Group 3 and 5 are the month; 4 and 6 are the year. Reading the month as the
        // year would date every claim to 2001-2012 whatever the catalogue printed.
        modelYearFrom = twoDigitsToYear(header[4]!);
        modelYearTo = twoDigitsToYear(header[6]!);
        component = null;
        continue;
      }
      const part = PART.exec(line);
      if (part) {
        total += 1;
        if (!brand || !model || modelYearFrom === null) {
          unlinked += 1;
          continue;
        }
        const engine = ENGINE.exec(line.trim());
        rows.push({
          printedPage: index + ATE_DRUM_BRAKES.pageOffset,
          brand,
          model,
          platform,
          modelYearFrom,
          modelYearTo,
          component,
          engineVariant: engine ? engine[1]!.trim() : null,
          kw: engine ? Number(engine[2]) : null,
          partNumber: part[1]!,
          shortCode: part[2]!,
        });
        continue;
      }
      const candidate = line.trim();
      if (
        COMPONENT.test(candidate) &&
        !/\d/.test(candidate) &&
        candidate.length > 3 &&
        !/^(ATE|TopKit|Hybrid|Easy Quick)$/.test(candidate)
      ) {
        component = candidate;
      }
    }
  });

  return { rows, unlinked, total };
}

const pageUrl = (page: number): string => `${ATE_DRUM_BRAKES.url}#page=${page}`;

const ENGLISH: Readonly<Record<string, string>> = {
  Bremsbackensatz: 'brake shoe set',
  'Bremsbackensatz, Feststellbremse': 'parking brake shoe set',
  Bremstrommel: 'brake drum',
};

/**
 * The part numbers the catalogue lists for the components the taxonomy covers.
 * One product per part number, on the first page that prints it, with the
 * catalogue's own German component name kept in the description so a reviewer can
 * match the row to the page.
 */
export function ateProducts(rows: readonly AteRow[]): FeedPart[] {
  const first = new Map<string, AteRow>();
  for (const row of rows) {
    if (!row.component || !CATEGORY_BY_COMPONENT[row.component]) continue;
    const seen = first.get(row.partNumber);
    if (!seen || row.printedPage < seen.printedPage) first.set(row.partNumber, row);
  }
  return [...first.values()]
    .map((row) => {
      const category = CATEGORY_BY_COMPONENT[row.component!]!;
      const english = ENGLISH[row.component!] ?? row.component!;
      return {
        sku: `${BRAND}-${row.partNumber}`,
        mpn: row.partNumber,
        name: `${BRAND} ${english} ${row.partNumber}`,
        brand: BRAND,
        category,
        description:
          `${english.charAt(0).toUpperCase()}${english.slice(1)}, ${BRAND} ${row.partNumber} ` +
          `(short code ${row.shortCode}). The catalogue names it "${row.component}". ` +
          `Read from the ${ATE_DRUM_BRAKES.title}, printed page ${row.printedPage}.`,
        sourceKey: ATE_DRUM_BRAKES.key,
        sourceUrl: pageUrl(row.printedPage),
        fetchedAt: ATE_DRUM_BRAKES.retrievedAt,
      } satisfies FeedPart;
    })
    .sort((a, b) => a.sku.localeCompare(b.sku));
}

export interface AteClaims {
  claims: FeedClaim[];
  /** Rows whose component no category covers, so they produce no claim. */
  withoutCategory: number;
  /** Rows for a component the taxonomy covers, merged because they repeat a fitment. */
  merged: number;
}

/**
 * One claim per part, make, model and model year. The model year is the year the
 * model header starts at; the row's own engine dates stay in the note, where a
 * reviewer reads them.
 */
export function ateClaims(rows: readonly AteRow[]): AteClaims {
  const claims = new Map<string, FeedClaim>();
  let withoutCategory = 0;
  let merged = 0;
  for (const row of rows) {
    if (!row.component || !CATEGORY_BY_COMPONENT[row.component]) {
      withoutCategory += 1;
      continue;
    }
    if (!row.brand) continue;
    const key = [`${BRAND}-${row.partNumber}`, row.brand, row.model, row.modelYearFrom].join('|');
    if (claims.has(key)) {
      merged += 1;
      continue;
    }
    const until = row.modelYearTo
      ? String(row.modelYearTo)
      : 'still in production at the print date';
    const engine = row.engineVariant
      ? `${row.engineVariant}${row.kw === null ? '' : `, ${row.kw} kW`}`
      : 'engine variant not printed on the row';
    claims.set(key, {
      sku: `${BRAND}-${row.partNumber}`,
      brand: row.brand,
      model: row.model,
      modelYear: row.modelYearFrom,
      note:
        `Application: ${row.component}, ${engine}, model year ${row.modelYearFrom} to ${until}` +
        `${row.platform ? `, platform ${row.platform}` : ''}. ` +
        `Read from the ${ATE_DRUM_BRAKES.title}, printed page ${row.printedPage}.`,
      sourceKey: ATE_DRUM_BRAKES.key,
      sourceUrl: pageUrl(row.printedPage),
      fetchedAt: ATE_DRUM_BRAKES.retrievedAt,
    });
  }
  const sorted = [...claims.values()].sort(
    (a, b) =>
      a.sku.localeCompare(b.sku) ||
      a.brand.localeCompare(b.brand) ||
      a.model.localeCompare(b.model) ||
      a.modelYear - b.modelYear,
  );
  return { claims: sorted, withoutCategory, merged };
}

export interface AteSummary {
  applicationRows: number;
  unlinkedRows: number;
  products: number;
  claims: number;
  vehicles: number;
  makes: number;
  withoutCategory: number;
  merged: number;
}

export function summariseAte(parsed: AteParse): AteSummary {
  const products = ateProducts(parsed.rows);
  const { claims, withoutCategory, merged } = ateClaims(parsed.rows);
  return {
    applicationRows: parsed.total,
    unlinkedRows: parsed.unlinked,
    products: products.length,
    claims: claims.length,
    vehicles: new Set(claims.map((claim) => `${claim.brand}|${claim.model}`)).size,
    makes: new Set(claims.map((claim) => claim.brand)).size,
    withoutCategory,
    merged,
  };
}

const FEEDS = new URL('./feeds/', import.meta.url);
const PRODUCTS_PATH = new URL('ate-2026-drum-brakes-products.json', FEEDS);
const CLAIMS_PATH = new URL('ate-2026-drum-brakes-fitments.json', FEEDS);

const render = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

function main(): void {
  const args = process.argv.slice(2);
  const index = args.indexOf('--text');
  const path = index === -1 ? null : args[index + 1];
  if (!path) {
    console.error(
      'usage: tsx scripts/parts/catalogue-ate.ts --text <catalogue.txt> [--write|--check]',
    );
    process.exitCode = 1;
    return;
  }
  const parsed = parseAte(readFileSync(path, 'utf8'));
  const products = ateProducts(parsed.rows);
  const { claims, withoutCategory, merged } = ateClaims(parsed.rows);
  const summary = summariseAte(parsed);
  console.log(`application rows: ${summary.applicationRows}  unlinked: ${summary.unlinkedRows}`);
  console.log(
    `products: ${summary.products}  claims: ${summary.claims}  vehicles: ${summary.vehicles}  makes: ${summary.makes}`,
  );
  console.log(
    `rows for a component with no category: ${withoutCategory}  merged repeats: ${merged}`,
  );

  if (args.includes('--write')) {
    mkdirSync(FEEDS, { recursive: true });
    writeFileSync(PRODUCTS_PATH, render(products));
    writeFileSync(CLAIMS_PATH, render(claims));
    console.log(`wrote ${fileURLToPath(PRODUCTS_PATH)} and ${fileURLToPath(CLAIMS_PATH)}`);
    return;
  }
  if (args.includes('--check')) {
    const drift: string[] = [];
    if (readFileSync(PRODUCTS_PATH, 'utf8') !== render(products))
      drift.push(fileURLToPath(PRODUCTS_PATH));
    if (readFileSync(CLAIMS_PATH, 'utf8') !== render(claims))
      drift.push(fileURLToPath(CLAIMS_PATH));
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
