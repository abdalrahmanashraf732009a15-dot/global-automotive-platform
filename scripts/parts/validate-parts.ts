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

import { ATE_DRUM_BRAKES } from './catalogue-ate.js';
import { ATE_WEAR_PARTS } from './catalogue-ate-wear.js';
import { CATEGORIES } from './categories.js';
import { CATALOGUE, type FeedClaim, type FeedPart } from './catalogue-ngk.js';
import { isIsoDate } from './provenance.js';

export interface FeedSource {
  /** The registered provenance key every row of the feed must carry. */
  sourceKey: string;
  /** The document every row must cite a page of. */
  documentUrl: string;
  products: URL;
  claims: URL;
  /** The shape a part number has in this document; anything else is refused. */
  partNumber: RegExp;
}

/**
 * Every feed the pipeline imports. A feed that is not here is not gated, so this
 * list is the whole of what `pnpm validate:parts` stands behind.
 */
export const FEEDS: readonly FeedSource[] = [
  {
    sourceKey: CATALOGUE.key,
    documentUrl: CATALOGUE.url,
    products: new URL('./feeds/ngk-2026-spark-plugs.json', import.meta.url),
    claims: new URL('./feeds/ngk-2026-fitments.json', import.meta.url),
    // The catalogue's own stock numbers: three to six digits.
    partNumber: /^\d{3,6}$/,
  },
  {
    sourceKey: ATE_DRUM_BRAKES.key,
    documentUrl: ATE_DRUM_BRAKES.url,
    products: new URL('./feeds/ate-2026-drum-brakes-products.json', import.meta.url),
    claims: new URL('./feeds/ate-2026-drum-brakes-fitments.json', import.meta.url),
    // ATE prints `03.0137-0150.2`: two digits, a dot, four, a dash, four, a dot, one.
    partNumber: /^\d{2}\.\d{4}-\d{4}\.\d$/,
  },
  {
    sourceKey: ATE_WEAR_PARTS.key,
    documentUrl: ATE_WEAR_PARTS.url,
    products: new URL('./feeds/ate-2017-wear-products.json', import.meta.url),
    claims: new URL('./feeds/ate-2017-wear-fitments.json', import.meta.url),
    // Same ATE shape as the drum catalogue: `13.0460-7294.2`, `24.0122-0219.1`.
    partNumber: /^\d{2}\.\d{4}-\d{4}\.\d$/,
  },
];

export const PRODUCTS_FEED = FEEDS[0]!.products;
export const CLAIMS_FEED = FEEDS[0]!.claims;

const CATEGORY_CODES = new Set(CATEGORIES.map((category) => category.code));
const pageUrlPattern = (documentUrl: string): RegExp =>
  new RegExp(`^${documentUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}#page=\\d+$`);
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
  feed: Pick<FeedSource, 'sourceKey' | 'documentUrl' | 'partNumber'> = FEEDS[0]!,
): PartFeedReport {
  const PAGE_URL = pageUrlPattern(feed.documentUrl);
  const errors: string[] = [];
  const skus = new Set<string>();
  const numbers = new Set<string>();

  products.forEach((part, index) => {
    const where = part.sku ? `part ${part.sku}` : `part at index ${index}`;
    if (!part.sku?.trim()) errors.push(`${where}: no sku`);
    if (!part.name?.trim()) errors.push(`${where}: no name`);
    if (!part.brand?.trim()) errors.push(`${where}: no brand`);
    if (!feed.partNumber.test(part.mpn ?? '')) {
      errors.push(`${where}: "${part.mpn}" is not a part number this document prints`);
    }
    if (!CATEGORY_CODES.has(part.category)) {
      errors.push(`${where}: category "${part.category}" is not one of the seeded 100`);
    }
    if (part.sourceKey !== feed.sourceKey) {
      errors.push(`${where}: source key "${part.sourceKey}" is not ${feed.sourceKey}`);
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

/** One committed feed, parsed. Throws with the file that is not a JSON array. */
export function readFeeds(feed: FeedSource = FEEDS[0]!): {
  products: FeedPart[];
  claims: FeedClaim[];
} {
  const products = JSON.parse(readFileSync(feed.products, 'utf8')) as FeedPart[];
  const claims = JSON.parse(readFileSync(feed.claims, 'utf8')) as FeedClaim[];
  if (!Array.isArray(products)) throw new Error(`${fileURLToPath(feed.products)} is not an array`);
  if (!Array.isArray(claims)) throw new Error(`${fileURLToPath(feed.claims)} is not an array`);
  return { products, claims };
}

function main(): void {
  let errors = 0;
  let products = 0;
  let claims = 0;
  let makes = 0;
  let vehicles = 0;
  let pages = 0;
  for (const feed of FEEDS) {
    const rows = readFeeds(feed);
    const report = validatePartFeeds(rows.products, rows.claims, feed);
    for (const error of report.errors) console.error(`FAIL ${feed.sourceKey}: ${error}`);
    console.log(`source: ${feed.sourceKey}  ${feed.documentUrl}`);
    console.log(
      `  products ${report.products}  claims ${report.claims}  makes ${report.makes}  ` +
        `model series ${report.vehicles}  pages cited ${report.pagesCited}`,
    );
    errors += report.errors.length;
    products += report.products;
    claims += report.claims;
    makes += report.makes;
    vehicles += report.vehicles;
    pages += report.pagesCited;
  }
  console.log(
    `total: products ${products}  claims ${claims}  makes ${makes}  model series ${vehicles}  pages ${pages}`,
  );
  if (errors) {
    console.error(`${errors} problem(s) in the feeds`);
    process.exitCode = 1;
    return;
  }
  console.log('OK: every row names its page, and no row is invented');
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')) {
  main();
}
