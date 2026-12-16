/**
 * Reads the ATE wear-parts catalogue (2017) into the two feeds the parts pipeline
 * imports. This is the second ATE document, and its layout is not the drum-brake
 * one: the model header carries no arrow dates and the part number sits on the
 * first engine row of a group, not on every row.
 *
 *   AUDI A3 / A3 (8V) Sportback (12-)
 *           1.6 TDI quattro   81   05.15   PR: 1KJ,1KY,2ED   13.0460-7294.2 607294 ...
 *
 * The make is read from the header line against the catalogue's own list of makes
 * and is never inferred. A row with no header above it has no make, so it is
 * counted as unlinked instead of guessed.
 *
 * Input: `pdftotext -layout` of the catalogue PDF.
 *   tsx scripts/parts/catalogue-ate-wear.ts --text wear.txt --write
 *   tsx scripts/parts/catalogue-ate-wear.ts --text wear.txt --check
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { FeedClaim, FeedPart } from './catalogue-ngk.js';

export const ATE_WEAR_PARTS = {
  key: 'ate-wear-parts-2017',
  title: 'ATE wear parts catalogue 2017 (Continental Aftermarket)',
  url: 'https://www.ate-brakes.com/media/2898/ate_k24-f_verschleissteile_wear-parts_2017_01.pdf',
  retrievedAt: '2026-12-16',
  pageOffset: 1,
  /**
   * The applications section only: printed pages 33 to 1062. Page 33 is where the
   * catalogue's table of contents puts "Fahrzeugverwendungen / Applications of
   * vehicles", and page 1063 starts the illustrations, where a part number appears as
   * a caption beside a drawing rather than on an application row.
   */
  applicationsFrom: 33,
  applicationsTo: 1062,
} as const;

export const BRAND = 'ATE';

/** The makes the catalogue prints. A header is only read when one of these starts it. */
export const MAKES: readonly string[] = [
  'ALFA ROMEO',
  'AUDI',
  'BMW',
  'CHEVROLET',
  'CHRYSLER',
  'CITROEN',
  'DACIA',
  'DAEWOO',
  'DAIHATSU',
  'DODGE',
  'FIAT',
  'FORD',
  'HONDA',
  'HYUNDAI',
  'INFINITI',
  'ISUZU',
  'IVECO',
  'JAGUAR',
  'JEEP',
  'KIA',
  'LADA',
  'LANCIA',
  'LAND ROVER',
  'LEXUS',
  'MAZDA',
  'MERCEDES-BENZ',
  'MERCEDES BENZ',
  'MERCEDES',
  'MG',
  'MINI',
  'MITSUBISHI',
  'NISSAN',
  'OPEL',
  'PEUGEOT',
  'PORSCHE',
  'PROTON',
  'RENAULT',
  'ROVER',
  'SAAB',
  'SEAT',
  'SKODA',
  'SMART',
  'SSANGYONG',
  'SUBARU',
  'SUZUKI',
  'TESLA',
  'TOYOTA',
  'VOLVO',
  'VW',
  'VOLKSWAGEN',
].sort((a, b) => b.length - a.length);

const BACKSPACE = String.fromCharCode(8);
const normalise = (text: string): string => text.split(BACKSPACE).join(' ');

const ARTICLE = /\b(\d{2}\.\d{4}-\d{4}\.\d)\b/g;
/** The number family ATE files a part under, which is how the catalogue says what it is. */
const FAMILY = /\b(\d{2}\.\d{4})-\d{4}\.\d\b/;
/** `(12-)` or `(01-08)` at the end of a model header. */
const HEADER_TAIL = /\((\d{2})\s*-\s*(\d{2})?\)\s*$/;
/** An engine row: leading indent, a variant name, then a power figure in kW. */
const ENGINE = /^\s+(\S.{0,40}?)\s{2,}(\d{1,3})(?:\s|$)/;

/**
 * The category each ATE number family belongs to, read from the catalogue itself:
 * the wear-parts document labels its own rows (`Warnkontakt`, `Radsensor`,
 * `Bremsbacken`), and the drum-brake document #236 reads prints the component name
 * above each group, where `03.0137` and `03.0520` are both `Bremsbackensatz`.
 *
 * A family that is not here is not filed under something close. It is counted and
 * the count goes in the report, so a reviewer can decide whether the taxonomy should
 * have it. `null` records the two families that already have that answer: the
 * taxonomy has no brake wear indicator and no wheel-speed sensor type, and neither
 * is filed under `abs` or `brake-pad` on this pipeline's authority.
 */
/**
 * What each ATE number family is, and the category it belongs to. Read from the two
 * ATE documents rather than from the numbers: the drum-brake catalogue #236 reads
 * prints the component name above each group, and there `24.02xx` is `Bremstrommel`
 * (the row also prints a drum dimension, `228/230 x 48`), `03.0137` and `03.0520` are
 * `Bremsbackensatz`, and `24.32xx` is `Radbremszylinder`. The wear-parts document
 * prints the same families with disc dimensions (`256 12,9 11,0`) on `24.01xx` and
 * `24.03xx`, and labels `24.8190` `Warnkontakt` and `24.0711` `Radsensor`.
 *
 * `null` means the catalogue prints the part and the taxonomy has no type for it. It
 * is counted and reported, never filed under the nearest category. `undefined` means
 * this file has no answer yet: also counted, also not filed.
 */
export function categoryOfFamily(family: string): string | null | undefined {
  if (family.startsWith('24.01') || family.startsWith('24.03')) return 'brake-disc';
  if (family.startsWith('24.02')) return 'brake-drum';
  if (family === '13.0460' || family === '13.0470') return 'brake-pad';
  if (family.startsWith('03.01') || family.startsWith('03.05')) return 'brake-shoe';
  // Printed, but the taxonomy has no brake wear indicator and no wheel-speed sensor.
  if (family === '24.8190' || family === '13.8190') return null;
  if (family.startsWith('24.07')) return null;
  return undefined;
}

export function englishOfFamily(family: string): string {
  if (family.startsWith('24.01') || family.startsWith('24.03')) return 'brake disc';
  if (family.startsWith('24.02')) return 'brake drum';
  if (family === '13.0460' || family === '13.0470') return 'disc brake pad set';
  if (family.startsWith('03.01') || family.startsWith('03.05')) return 'drum brake shoe set';
  if (family === '24.8190' || family === '13.8190') return 'brake pad wear indicator';
  if (family.startsWith('24.07')) return 'wheel-speed sensor';
  return 'brake part';
}

export interface WearRow {
  printedPage: number;
  brand: string;
  model: string;
  platform: string | null;
  modelYearFrom: number;
  modelYearTo: number | null;
  engineVariant: string | null;
  kw: number | null;
  /** The part numbers the row prints, with the number family each one belongs to. */
  parts: { article: string; family: string }[];
}

export interface WearParse {
  rows: WearRow[];
  /** Rows that print a part number but sit above any model header: no make, no claim. */
  unlinked: number;
  /** Lines that print a part number, including the unlinked ones. */
  total: number;
  /** Lines inside the applications section that print no part number. */
  headers: number;
}

const twoDigitsToYear = (value: string): number => {
  const year = Number(value);
  return year < 50 ? 2000 + year : 1900 + year;
};

/** Returns the make a header line starts with, and the rest of the line. */
export function splitMake(line: string): { make: string; rest: string } | null {
  const trimmed = line.trim();
  for (const make of MAKES) {
    if (trimmed === make) return { make, rest: '' };
    if (!trimmed.startsWith(make)) continue;
    // `MG` must not swallow `MEGANE`, and `MINI` must not swallow `MICRA`.
    const next = trimmed[make.length];
    if (next !== ' ' && next !== '-') continue;
    return { make, rest: trimmed.slice(make.length + 1).trim() };
  }
  return null;
}

export function parseWear(text: string): WearParse {
  const pages = normalise(text).split('\f');
  const rows: WearRow[] = [];
  let unlinked = 0;
  let total = 0;
  let headers = 0;
  let brand: string | null = null;
  let model: string | null = null;
  let platform: string | null = null;
  let modelYearFrom: number | null = null;
  let modelYearTo: number | null = null;

  pages.forEach((page, index) => {
    const printedPage = index + ATE_WEAR_PARTS.pageOffset;
    if (
      printedPage < ATE_WEAR_PARTS.applicationsFrom ||
      printedPage > ATE_WEAR_PARTS.applicationsTo
    )
      return;
    for (const raw of page.split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (!line.trim()) continue;
      const indent = line.length - line.trimStart().length;
      const tail = HEADER_TAIL.exec(line.trim());
      const split = tail && indent <= 3 ? splitMake(line) : null;
      if (tail && split && split.rest) {
        brand = split.make;
        const series = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(split.rest);
        const name = series ? series[1]!.trim() : split.rest;
        platform = series ? series[2]!.trim() : null;
        model = name;
        modelYearFrom = twoDigitsToYear(tail[1]!);
        modelYearTo = tail[2] ? twoDigitsToYear(tail[2]) : null;
        headers += 1;
        continue;
      }
      const found = [...line.matchAll(ARTICLE)].map((match) => ({
        article: match[1]!,
        family: FAMILY.exec(match[1]!)![1]!,
      }));
      if (!found.length) continue;
      total += 1;
      if (!brand || !model || modelYearFrom === null) {
        unlinked += 1;
        continue;
      }
      const engine = ENGINE.exec(line);
      rows.push({
        printedPage,
        brand,
        model,
        platform,
        modelYearFrom,
        modelYearTo,
        engineVariant: engine ? engine[1]!.trim() : null,
        kw: engine ? Number(engine[2]) : null,
        parts: found.filter(
          (part, at) => found.findIndex((other) => other.article === part.article) === at,
        ),
      });
    }
  });

  return { rows, unlinked, total, headers };
}

export interface WearSummary {
  linesWithParts: number;
  unlinked: number;
  headers: number;
  parts: number;
  filedParts: number;
  claims: number;
  filedClaims: number;
  makes: number;
  vehicles: number;
  /** Parts per number family, including the families no category covers. */
  byFamily: Record<string, number>;
  /** Families the catalogue prints that this file has no answer for. */
  unknownFamilies: Record<string, number>;
}

const pageUrl = (page: number): string => `${ATE_WEAR_PARTS.url}#page=${page}`;

/**
 * One product per part number, on the first page that prints it. A part number whose
 * family no category covers produces no product, and its rows are counted.
 */
export function wearProducts(rows: readonly WearRow[]): FeedPart[] {
  const first = new Map<string, { row: WearRow; family: string }>();
  for (const row of rows) {
    for (const part of row.parts) {
      const category = categoryOfFamily(part.family);
      if (!category) continue;
      const seen = first.get(part.article);
      if (!seen || row.printedPage < seen.row.printedPage)
        first.set(part.article, { row, family: part.family });
    }
  }
  return [...first.entries()]
    .map(([article, { row, family }]) => {
      const english = englishOfFamily(family);
      return {
        sku: `${BRAND}-${article}`,
        mpn: article,
        name: `${BRAND} ${english} ${article}`,
        brand: BRAND,
        category: categoryOfFamily(family)!,
        description:
          `${english.charAt(0).toUpperCase()}${english.slice(1)}, ${BRAND} ${article}. ` +
          `Read from the ${ATE_WEAR_PARTS.title}, printed page ${row.printedPage}, ` +
          `in the application block for ${row.brand} ${row.model}.`,
        sourceKey: ATE_WEAR_PARTS.key,
        sourceUrl: pageUrl(row.printedPage),
        fetchedAt: ATE_WEAR_PARTS.retrievedAt,
      } satisfies FeedPart;
    })
    .sort((a, b) => a.sku.localeCompare(b.sku));
}

/**
 * One claim per part, make, model and model year. The model year is the year the
 * model header starts at; the row's own engine and dates stay in the note, where a
 * reviewer reads them against the page.
 */
export function wearClaims(rows: readonly WearRow[]): FeedClaim[] {
  const claims = new Map<string, FeedClaim>();
  for (const row of rows) {
    for (const part of row.parts) {
      if (!categoryOfFamily(part.family)) continue;
      const key = [part.article, row.brand, row.model, row.modelYearFrom].join('|');
      if (claims.has(key)) continue;
      const until = row.modelYearTo
        ? String(row.modelYearTo)
        : 'still in production at the print date';
      const engine = row.engineVariant
        ? `${row.engineVariant}${row.kw === null ? '' : `, ${row.kw} kW`}`
        : 'engine variant not printed on the row';
      claims.set(key, {
        sku: `${BRAND}-${part.article}`,
        brand: row.brand,
        model: row.model,
        modelYear: row.modelYearFrom,
        note:
          `Application: ${englishOfFamily(part.family)}, ${engine}, model year ${row.modelYearFrom} to ${until}` +
          `${row.platform ? `, platform ${row.platform}` : ''}. ` +
          `Read from the ${ATE_WEAR_PARTS.title}, printed page ${row.printedPage}.`,
        sourceKey: ATE_WEAR_PARTS.key,
        sourceUrl: pageUrl(row.printedPage),
        fetchedAt: ATE_WEAR_PARTS.retrievedAt,
      });
    }
  }
  return [...claims.values()].sort(
    (a, b) =>
      a.sku.localeCompare(b.sku) ||
      a.brand.localeCompare(b.brand) ||
      a.model.localeCompare(b.model) ||
      a.modelYear - b.modelYear,
  );
}

export function summariseWear(parsed: WearParse): WearSummary {
  const products = wearProducts(parsed.rows);
  const claims = wearClaims(parsed.rows);
  const byFamily: Record<string, number> = {};
  const unknownFamilies: Record<string, number> = {};
  const articles = new Set<string>();
  for (const row of parsed.rows) {
    for (const part of row.parts) {
      articles.add(part.article);
      byFamily[part.family] = (byFamily[part.family] ?? 0) + 1;
      if (categoryOfFamily(part.family) === undefined)
        unknownFamilies[part.family] = (unknownFamilies[part.family] ?? 0) + 1;
    }
  }
  return {
    linesWithParts: parsed.total,
    unlinked: parsed.unlinked,
    headers: parsed.headers,
    parts: articles.size,
    filedParts: products.length,
    claims: new Set(claims.map((claim) => claim.sku)).size,
    filedClaims: claims.length,
    makes: new Set(parsed.rows.map((row) => row.brand)).size,
    vehicles: new Set(parsed.rows.map((row) => `${row.brand}|${row.model}`)).size,
    byFamily,
    unknownFamilies,
  };
}

const FEEDS = new URL('./feeds/', import.meta.url);
const PRODUCTS_PATH = new URL('ate-2017-wear-products.json', FEEDS);
const CLAIMS_PATH = new URL('ate-2017-wear-fitments.json', FEEDS);
const render = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

function main(): void {
  const args = process.argv.slice(2);
  const index = args.indexOf('--text');
  const path = index === -1 ? null : args[index + 1];
  if (!path) {
    console.error(
      'usage: tsx scripts/parts/catalogue-ate-wear.ts --text <catalogue.txt> [--write|--check]',
    );
    process.exitCode = 1;
    return;
  }
  const parsed = parseWear(readFileSync(path, 'utf8'));
  const products = wearProducts(parsed.rows);
  const claims = wearClaims(parsed.rows);
  const summary = summariseWear(parsed);
  console.log(
    `headers: ${summary.headers}  lines with a part number: ${summary.linesWithParts}  ` +
      `unlinked: ${summary.unlinked}`,
  );
  console.log(
    `part numbers: ${summary.parts}  filed as products: ${summary.filedParts}  ` +
      `claims: ${summary.filedClaims}  vehicles: ${summary.vehicles}  makes: ${summary.makes}`,
  );
  console.log('part numbers by family:');
  for (const [family, count] of Object.entries(summary.byFamily).sort((a, b) => b[1] - a[1]))
    console.log(
      `  ${family}  ${String(count).padStart(6)}  ` +
        `${categoryOfFamily(family) ?? 'no category: counted, not filed'}`,
    );
  const unknown = Object.entries(summary.unknownFamilies);
  if (unknown.length)
    console.log(`families with no answer in this file: ${unknown.map(([f]) => f).join(', ')}`);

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

if (import.meta.url === `file://${process.argv[1]}`) main();
