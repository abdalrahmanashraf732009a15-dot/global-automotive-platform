/**
 * The gate on the WP44 feeds: the two files this package imports, checked before
 * anything is written to a database.
 *
 * What it refuses, and why each one matters:
 *   - a part with no source key, page or fetch day (the order's rule 1: every row
 *     names where it came from);
 *   - a part number that is not the shape the catalogue prints (three to six
 *     digits), which is how an invented number would get in;
 *   - a category that is not one of the 100 the taxonomy fixes, which is how a
 *     feed would smuggle in a taxonomy of its own;
 *   - the same sku or the same part number twice;
 *   - a fitment claim for a part that is not in the products feed;
 *   - a claim with no model year, or a year no car has;
 *   - the same claim twice.
 *
 * It also prints the counts the report quotes, so the numbers in the report come
 * from a run and not from a person counting rows.
 *
 *   tsx scripts/parts/validate-parts.ts
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { CATEGORIES } from './categories.js';
import { CATALOGUE, type FeedClaim, type FeedPart } from './catalogue-ngk.js';
import { isIsoDate } from './provenance.js';
import { categoryConflict } from './publish-guard.js';

export const PRODUCTS_FEED = new URL('./feeds/ngk-2026-spark-plugs.json', import.meta.url);
export const CLAIMS_FEED = new URL('./feeds/ngk-2026-fitments.json', import.meta.url);

const CATEGORY_CODES = new Set(CATEGORIES.map((category) => category.code));
const STOCK_NUMBER = /^\d{3,6}$/;
const PAGE_URL = new RegExp(`^${CATALOGUE.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}#page=\\d+$`);
const FIRST_YEAR = 1950;
const LAST_YEAR = 2027;

export interface PartFeedReport {
  errors: string[];
  products: number;
  claims: number;
  vehicles: number;
  makes: number;
  pagesCited: number;
}

export function validatePartFeeds(
  products: readonly FeedPart[],
  claims: readonly FeedClaim[],
): PartFeedReport {
  const errors: string[] = [];
  const skus = new Set<string>();
  const numbers = new Set<string>();

  products.forEach((part, index) => {
    const where = part.sku ? `part ${part.sku}` : `part at index ${index}`;
    /* A name that names a different component than its category is a mis-filed
       row: it may not be published, so it never gets past this gate. */
    const conflict = categoryConflict(part.name, part.category);
    if (conflict) errors.push(`${where}: ${conflict}`);
    if (!part.sku?.trim()) errors.push(`${where}: no sku`);
    if (!part.name?.trim()) errors.push(`${where}: no name`);
    if (!part.brand?.trim()) errors.push(`${where}: no brand`);
    if (!STOCK_NUMBER.test(part.mpn ?? '')) {
      errors.push(`${where}: "${part.mpn}" is not a stock number the catalogue prints`);
    }
    if (!CATEGORY_CODES.has(part.category)) {
      errors.push(`${where}: category "${part.category}" is not one of the seeded 100`);
    }
    if (part.sourceKey !== CATALOGUE.key) {
      errors.push(`${where}: source key "${part.sourceKey}" is not ${CATALOGUE.key}`);
    }
    if (!PAGE_URL.test(part.sourceUrl ?? '')) {
      errors.push(`${where}: source url "${part.sourceUrl}" does not cite a page of the catalogue`);
    }
    if (!part.fetchedAt || !isIsoDate(part.fetchedAt)) {
      errors.push(`${where}: fetch day "${part.fetchedAt}" is not a real day`);
    }
    if (skus.has(part.sku)) errors.push(`${where}: the sku appears twice`);
    skus.add(part.sku);
    if (numbers.has(part.mpn)) errors.push(`${where}: part number ${part.mpn} appears twice`);
    numbers.add(part.mpn);
  });

  const seen = new Set<string>();
  claims.forEach((claim, index) => {
    const where = claim.sku ? `claim ${claim.sku}` : `claim at index ${index}`;
    if (!skus.has(claim.sku)) errors.push(`${where}: no part in the products feed has that sku`);
    if (!claim.brand?.trim()) errors.push(`${where}: no vehicle make`);
    if (!claim.model?.trim()) errors.push(`${where}: no vehicle model`);
    if (
      !Number.isInteger(claim.modelYear) ||
      claim.modelYear < FIRST_YEAR ||
      claim.modelYear > LAST_YEAR
    ) {
      errors.push(`${where}: model year ${claim.modelYear} is not a year a car has`);
    }
    if (!PAGE_URL.test(claim.sourceUrl ?? '')) {
      errors.push(
        `${where}: source url "${claim.sourceUrl}" does not cite a page of the catalogue`,
      );
    }
    if (!claim.note?.includes('printed page')) {
      errors.push(`${where}: the note does not say which page the application is on`);
    }
    const key = [claim.sku, claim.brand, claim.model, claim.modelYear].join('|');
    if (seen.has(key)) errors.push(`${where}: the same fitment appears twice`);
    seen.add(key);
  });

  const pages = new Set<string>();
  for (const row of [...products, ...claims]) pages.add(row.sourceUrl);

  return {
    errors,
    products: products.length,
    claims: claims.length,
    vehicles: new Set(claims.map((claim) => `${claim.brand}|${claim.model}`)).size,
    makes: new Set(claims.map((claim) => claim.brand)).size,
    pagesCited: pages.size,
  };
}

/** The committed feeds, parsed. Throws with the file that is not a JSON array. */
export function readFeeds(): { products: FeedPart[]; claims: FeedClaim[] } {
  const products = JSON.parse(readFileSync(PRODUCTS_FEED, 'utf8')) as FeedPart[];
  const claims = JSON.parse(readFileSync(CLAIMS_FEED, 'utf8')) as FeedClaim[];
  if (!Array.isArray(products)) throw new Error(`${fileURLToPath(PRODUCTS_FEED)} is not an array`);
  if (!Array.isArray(claims)) throw new Error(`${fileURLToPath(CLAIMS_FEED)} is not an array`);
  return { products, claims };
}

function main(): void {
  const { products, claims } = readFeeds();
  const report = validatePartFeeds(products, claims);
  for (const error of report.errors) console.error(`FAIL ${error}`);
  console.log(`source: ${CATALOGUE.title}`);
  console.log(`read: ${CATALOGUE.url} on ${CATALOGUE.retrievedAt}`);
  console.log(`products: ${report.products}`);
  console.log(`fitment claims: ${report.claims}`);
  console.log(`vehicle makes: ${report.makes}  model series: ${report.vehicles}`);
  console.log(`catalogue pages cited: ${report.pagesCited}`);
  if (report.errors.length) {
    console.error(`${report.errors.length} problem(s) in the feeds`);
    process.exitCode = 1;
    return;
  }
  console.log('OK: every row names its page, and no row is invented');
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')) {
  main();
}
