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
  /**
   * The applications section only, from the catalogue's own table of contents:
   * "Fahrzeugverwendungen / Applications of vehicles" starts on printed page 359 and
   * the WVA cross-reference list starts on 956. A part number outside that range is
   * printed beside a drawing or in a cross-reference table, not on an application
   * row, so it is not a fitment claim.
   */
  applicationsFrom: 359,
  applicationsTo: 955,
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
  /** The years the model header prints, which describe the model series, not the row. */
  modelYearFrom: number;
  modelYearTo: number | null;
  /**
   * The years the engine row itself prints. A claim is dated by these, because the
   * row the part number is printed on is what the catalogue claims the part fits;
   * the header year is when the series started, which can be years earlier.
   */
  engineYearFrom: number | null;
  engineYearTo: number | null;
  component: string | null;
  engineVariant: string | null;
  kw: number | null;
  partNumber: string;
  shortCode: string;
}

export interface AteParse {
  rows: AteRow[];
  /** Header-shaped lines HEADER could not read: the run refuses to write while any exist. */
  unmatchedHeaders: { printedPage: number; line: string }[];
  /** Rows with no model header above them: no make, so nothing is claimed for them. */
  unlinked: number;
  /** Application rows in total, including the ones no category covers. */
  total: number;
}

const BACKSPACE = String.fromCharCode(8);
const normalise = (text: string): string => text.split(BACKSPACE).join(' ');

/**
 * `OPEL - ASTRA G CLASSIC Stufenheck (T98) 03/04→07/09`, and the open-ended form
 * `OPEL - COMBO Kasten/Großraumlimousine 10/01→` that the catalogue also prints.
 * Requiring an end date dropped every open-ended header, and the rows under it were
 * then read as the model above: a wrong vehicle, not just a wrong year.
 */
const HEADER =
  /^(\p{Lu}[\p{Lu}0-9 .&/+-]{1,40}?) - (.+?) (\d{2})\/(\d{2})\s*→\s*(?:(\d{2})\/(\d{2}))?\s*$/u;

/**
 * A line shaped like a header, used only to catch one that HEADER did not read.
 *
 * The catalogue prints makes with letters the old character class did not have —
 * `CITROËN` — and an unread header is not a small thing: its rows are given to the
 * model above it, so the feed claims a fitment for the wrong vehicle and nothing
 * says so. A near-miss now stops the run instead of passing quietly.
 */
const HEADER_LIKE =
  /^(\p{Lu}[\p{Lu} .&/+\u2013\u2014-]{1,40}?)\s[-\u2013\u2014]\s[^\n]*\d{2}\/\d{2}\s*→\s*\d{0,2}\/?\d{0,2}\s*$/u;
const PART = /\b(\d{2}\.\d{4}-\d{4}\.\d)\s+(\d{6})\b/;
const COMPONENT = /^[A-ZÄÖÜ][A-Za-zÄÖÜäöüß ,./&()-]{3,60}$/;
/** `1.4  114 07/07→06/10` — the variant, the kW and the years the row prints. */
const ENGINE = /^(.{1,42}?)\s+(\d{2,3})\s+(?:-\s+)?(\d{2})\/(\d{2})→\s*(?:(\d{2})\/(\d{2}))?/;

const twoDigitsToYear = (value: string): number => {
  const year = Number(value);
  return year < 50 ? 2000 + year : 1900 + year;
};

export function parseAte(text: string): AteParse {
  const pages = normalise(text).split('\f');
  const rows: AteRow[] = [];
  const unmatchedHeaders: { printedPage: number; line: string }[] = [];
  let total = 0;
  let unlinked = 0;
  let brand: string | null = null;
  let model: string | null = null;
  let platform: string | null = null;
  let modelYearFrom: number | null = null;
  let modelYearTo: number | null = null;
  let component: string | null = null;
  // The engine row the part numbers below it belong to: ATE prints the number once,
  // on the first row of a group, and the rows under it carry the same application.
  let engine: {
    variant: string | null;
    kw: number | null;
    from: number | null;
    to: number | null;
  } = { variant: null, kw: null, from: null, to: null };

  pages.forEach((page, index) => {
    const printedPage = index + ATE_DRUM_BRAKES.pageOffset;
    if (
      printedPage < ATE_DRUM_BRAKES.applicationsFrom ||
      printedPage > ATE_DRUM_BRAKES.applicationsTo
    )
      return;
    for (const raw of page.split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (!line.trim()) continue;
      const trimmed = line.trim();
      const header = HEADER.exec(trimmed);
      if (!header && HEADER_LIKE.test(trimmed))
        unmatchedHeaders.push({ printedPage, line: trimmed });
      if (header) {
        brand = header[1]!.trim();
        const series = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(header[2]!.trim());
        model = series ? series[1]!.trim() : header[2]!.trim();
        platform = series ? series[2]!.trim() : null;
        // Group 3 and 5 are the month; 4 and 6 are the year. Reading the month as the
        // year would date every claim to 2001-2012 whatever the catalogue printed.
        modelYearFrom = twoDigitsToYear(header[4]!);
        modelYearTo = header[6] ? twoDigitsToYear(header[6]) : null;
        component = null;
        engine = { variant: null, kw: null, from: null, to: null };
        continue;
      }
      // An engine row starts at the left margin; the rows under it are indented. Reading
      // the indented ones as engine rows would date a claim from a column of numbers
      // that is not a date.
      const row = line.length - line.trimStart().length === 0 ? ENGINE.exec(line.trim()) : null;
      if (row && twoDigitsToYear(row[4]!) >= 1950 && twoDigitsToYear(row[4]!) <= 2027) {
        engine = {
          variant: row[1]!.trim(),
          kw: Number(row[2]),
          from: twoDigitsToYear(row[4]!),
          to: row[6] ? twoDigitsToYear(row[6]) : null,
        };
      }
      const part = PART.exec(line);
      if (part) {
        total += 1;
        if (!brand || !model || modelYearFrom === null) {
          unlinked += 1;
          continue;
        }
        rows.push({
          printedPage,
          brand,
          model,
          platform,
          modelYearFrom,
          modelYearTo,
          engineYearFrom: engine.from,
          engineYearTo: engine.to,
          component,
          engineVariant: engine.variant,
          kw: engine.kw,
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

  return { rows, unlinked, total, unmatchedHeaders };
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
 * One claim per part, make and model, dated by the row that prints the part number.
 *
 * That row is the catalogue's own statement about the fitment: ATE prints the number
 * once, on the first engine row of a group, and the rows under it are the same
 * application. Dating the claim by the model header instead (the year the series
 * started) dates it earlier than the row whenever a later engine version is the one
 * the part is listed for, which is what order 062 asked to be fixed. The model
 * series range stays in the note, where a reviewer reads it against the page.
 */
export function ateClaims(rows: readonly AteRow[]): AteClaims {
  const claims = new Map<string, { row: AteRow; year: number; brand: string }>();
  let withoutCategory = 0;
  let merged = 0;
  for (const row of rows) {
    if (!row.component || !CATEGORY_BY_COMPONENT[row.component]) {
      withoutCategory += 1;
      continue;
    }
    if (!row.brand) continue;
    const key = [`${BRAND}-${row.partNumber}`, row.brand, row.model].join('|');
    const year = row.engineYearFrom ?? row.modelYearFrom;
    const seen = claims.get(key);
    if (!seen) {
      claims.set(key, { row, year, brand: row.brand });
      continue;
    }
    merged += 1;
    // The row that prints the number is the earliest one; it is the one that dates the claim.
    if (row.printedPage < seen.row.printedPage) claims.set(key, { row, year, brand: row.brand });
  }
  const built = [...claims.values()].map(({ row, year, brand }) => {
    const engineUntil = row.engineYearTo ? String(row.engineYearTo) : 'the row prints no end year';
    const seriesUntil = row.modelYearTo
      ? String(row.modelYearTo)
      : 'still in production at the print date';
    const engine = row.engineVariant
      ? `${row.engineVariant}${row.kw === null ? '' : `, ${row.kw} kW`}`
      : 'engine variant not printed on the row';
    return {
      sku: `${BRAND}-${row.partNumber}`,
      brand,
      model: row.model,
      modelYear: year,
      note:
        `Application: ${row.component}, ${engine}, fitted model year ${year} to ${engineUntil}` +
        `, the model series ${row.modelYearFrom} to ${seriesUntil}` +
        `${row.platform ? `, platform ${row.platform}` : ''}. ` +
        `Read from the ${ATE_DRUM_BRAKES.title}, printed page ${row.printedPage}.`,
      sourceKey: ATE_DRUM_BRAKES.key,
      sourceUrl: pageUrl(row.printedPage),
      fetchedAt: ATE_DRUM_BRAKES.retrievedAt,
      ...(row.engineYearFrom !== null && row.engineYearFrom < row.modelYearFrom
        ? {
            year_conflict: true as const,
            year_conflict_reason:
              `the row prints ${row.engineYearFrom}, the model series starts ${row.modelYearFrom}` +
              ` (printed page ${row.printedPage})`,
          }
        : {}),
    } satisfies FeedClaim;
  });
  built.sort(
    (a, b) =>
      a.sku.localeCompare(b.sku) ||
      a.brand.localeCompare(b.brand) ||
      a.model.localeCompare(b.model) ||
      a.modelYear - b.modelYear,
  );
  return { claims: built, withoutCategory, merged };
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
  if (parsed.unmatchedHeaders.length) {
    console.error(
      `${parsed.unmatchedHeaders.length} header-shaped line(s) the parser could not read. ` +
        'Their rows would be given to the model above them, so nothing is written:',
    );
    for (const header of parsed.unmatchedHeaders.slice(0, 20))
      console.error(`  printed page ${header.printedPage}: ${header.line}`);
    process.exitCode = 1;
    return;
  }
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
