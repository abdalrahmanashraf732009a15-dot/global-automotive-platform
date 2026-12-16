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
  'ALFA ROMEO', 'AUDI', 'BMW', 'CHEVROLET', 'CHRYSLER', 'CITROEN', 'DACIA', 'DAEWOO',
  'DAIHATSU', 'DODGE', 'FIAT', 'FORD', 'HONDA', 'HYUNDAI', 'INFINITI', 'ISUZU', 'IVECO',
  'JAGUAR', 'JEEP', 'KIA', 'LADA', 'LANCIA', 'LAND ROVER', 'LEXUS', 'MAZDA',
  'MERCEDES-BENZ', 'MERCEDES BENZ', 'MERCEDES', 'MG', 'MINI', 'MITSUBISHI', 'NISSAN',
  'OPEL', 'PEUGEOT', 'PORSCHE', 'PROTON', 'RENAULT', 'ROVER', 'SAAB', 'SEAT', 'SKODA',
  'SMART', 'SSANGYONG', 'SUBARU', 'SUZUKI', 'TESLA', 'TOYOTA', 'VOLVO', 'VW', 'VOLKSWAGEN',
].sort((a, b) => b.length - a.length);

const BACKSPACE = String.fromCharCode(8);
const normalise = (text: string): string => text.split(BACKSPACE).join(' ');

const ARTICLE = /\b(\d{2}\.\d{4}-\d{4}\.\d)\b/g;
/** `(12-)` or `(01-08)` at the end of a model header. */
const HEADER_TAIL = /\((\d{2})\s*-\s*(\d{2})?\)\s*$/;
/** An engine row: leading indent, a variant name, then a power figure in kW. */
const ENGINE = /^\s+(\S.{0,40}?)\s{2,}(\d{1,3})(?:\s|$)/;

export interface WearRow {
  printedPage: number;
  brand: string;
  model: string;
  platform: string | null;
  modelYearFrom: number;
  modelYearTo: number | null;
  engineVariant: string | null;
  kw: number | null;
  /** The part numbers the row prints. A row may print more than one. */
  partNumbers: string[];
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
      const found = [...line.matchAll(ARTICLE)].map((match) => match[1]!);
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
        partNumbers: [...new Set(found)],
      });
    }
  });

  return { rows, unlinked, total, headers };
}

const FEEDS = new URL('./feeds/', import.meta.url);
const PRODUCTS_PATH = new URL('ate-2017-wear-products.json', FEEDS);
const CLAIMS_PATH = new URL('ate-2017-wear-fitments.json', FEEDS);
const render = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

export function summariseWear(parsed: WearParse): {
  linesWithParts: number;
  unlinked: number;
  headers: number;
  parts: number;
  claims: number;
  makes: number;
  vehicles: number;
} {
  const parts = new Set<string>();
  const claims = new Set<string>();
  const vehicles = new Set<string>();
  for (const row of parsed.rows) {
    vehicles.add(`${row.brand}|${row.model}`);
    for (const partNumber of row.partNumbers) {
      parts.add(partNumber);
      claims.add([partNumber, row.brand, row.model, row.modelYearFrom].join('|'));
    }
  }
  return {
    linesWithParts: parsed.total,
    unlinked: parsed.unlinked,
    headers: parsed.headers,
    parts: parts.size,
    claims: claims.size,
    makes: new Set(parsed.rows.map((row) => row.brand)).size,
    vehicles: vehicles.size,
  };
}

function main(): void {
  const args = process.argv.slice(2);
  const index = args.indexOf('--text');
  const path = index === -1 ? null : args[index + 1];
  if (!path) {
    console.error('usage: tsx scripts/parts/catalogue-ate-wear.ts --text <catalogue.txt>');
    process.exitCode = 1;
    return;
  }
  const parsed = parseWear(readFileSync(path, 'utf8'));
  const summary = summariseWear(parsed);
  console.log(
    `headers: ${summary.headers}  lines with a part number: ${summary.linesWithParts}  ` +
      `unlinked: ${summary.unlinked}`,
  );
  console.log(
    `parts: ${summary.parts}  claims: ${summary.claims}  vehicles: ${summary.vehicles}  makes: ${summary.makes}`,
  );
  if (args.includes('--write')) {
    mkdirSync(FEEDS, { recursive: true });
    writeFileSync(PRODUCTS_PATH, render([]));
    writeFileSync(CLAIMS_PATH, render([]));
    console.log('feed builders are not written yet; wrote empty files to fix the shape');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main();
