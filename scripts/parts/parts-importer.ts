/**
 * The parts import pipeline.
 *
 * What it does: takes a supplier feed (one JSON array of rows), normalises every
 * row, refuses the ones it cannot stand behind, and writes the rest to `products`
 * with the page each row was read from and a verification level. What it does not
 * do: invent a part, invent a price, or write ten thousand rows of anything.
 *
 * The pipeline is the deliverable here. The 10,000-part run is a later package
 * (WP44) and it uses this same code with a different feed; nothing in this file is
 * sized to a demo.
 *
 * Rules, all enforced before a write:
 *   - sku, name, brand, category, source url and fetch day are required;
 *   - the category must already exist in `product_categories` (the 100 seeded by
 *     `category-seeder.ts`), so a feed cannot invent a taxonomy;
 *   - a price, when present, is a positive amount and a three-letter currency;
 *   - two rows with the same sku in one feed are refused rather than silently
 *     last-one-wins;
 *   - `verification_status` is `unverified`: reading a supplier page is not a review.
 *     `in_review` is an admin reviewer's state and is set by the review console, not here.
 *
 * Usage:
 *   tsx scripts/parts/parts-importer.ts --feed feed.json --dry-run
 *   tsx scripts/parts/parts-importer.ts --feed feed.json
 */
import { readFileSync } from 'node:fs';
import { CATEGORIES } from './categories.js';
import {
  connect,
  ensureSource,
  getSource,
  requireProvenance,
  type DbClient,
  type Provenance,
} from './provenance.js';
import { categoryConflict, refusedSourceName } from './publish-guard.js';

export interface FeedPart {
  sku: string;
  name: string;
  brand: string;
  category: string;
  mpn?: string;
  description?: string;
  priceAmount?: number | string;
  currency?: string;
  sourceKey: string;
  sourceUrl: string;
  fetchedAt: string;
}

export interface NormalisedPart extends Provenance {
  sku: string;
  name: string;
  slug: string;
  brand: string;
  category: string;
  mpn: string | null;
  description: string | null;
  priceAmount: number | null;
  currency: string | null;
}

export const slugify = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const CATEGORY_CODES = new Set(CATEGORIES.map((category) => category.code));

/** One row, or a throw naming the row and the reason. */
export function normalisePart(part: FeedPart): NormalisedPart {
  const where = part.sku ? `part ${part.sku}` : 'part with no sku';
  if (!part.sku || !part.sku.trim()) throw new Error('a part without a sku cannot be imported');
  if (!part.name || !part.name.trim()) throw new Error(`${where}: no name`);
  if (!part.brand || !part.brand.trim()) throw new Error(`${where}: no brand`);
  if (!part.category) throw new Error(`${where}: no category`);
  if (!CATEGORY_CODES.has(part.category)) {
    throw new Error(`${where}: category "${part.category}" is not one of the seeded 100`);
  }
  const provenance = requireProvenance(part, where);

  let priceAmount: number | null = null;
  let currency: string | null = null;
  if (part.priceAmount !== undefined && part.priceAmount !== null && part.priceAmount !== '') {
    priceAmount = Number(part.priceAmount);
    if (!Number.isFinite(priceAmount) || priceAmount <= 0) {
      throw new Error(`${where}: price must be a positive amount, got "${part.priceAmount}"`);
    }
    if (!part.currency || !/^[A-Z]{3}$/.test(part.currency)) {
      throw new Error(`${where}: a price needs a three-letter currency`);
    }
    currency = part.currency;
  }

  return {
    ...provenance,
    sku: part.sku.trim(),
    name: part.name.trim(),
    slug: slugify(`${part.brand}-${part.name}-${part.sku}`),
    brand: part.brand.trim(),
    category: part.category,
    mpn: part.mpn?.trim() ?? null,
    description: part.description?.trim() ?? null,
    priceAmount,
    currency,
  };
}

/** The whole feed, before anything is written. */
export function validateFeed(parts: readonly FeedPart[]): {
  ok: boolean;
  accepted: NormalisedPart[];
  refused: { sku: string; reason: string }[];
} {
  const accepted: NormalisedPart[] = [];
  const refused: { sku: string; reason: string }[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    try {
      const row = normalisePart(part);
      if (seen.has(row.sku)) {
        refused.push({ sku: row.sku, reason: 'the same sku appears twice in this feed' });
        continue;
      }
      seen.add(row.sku);
      accepted.push(row);
    } catch (error) {
      refused.push({
        sku: part.sku ?? '(no sku)',
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { ok: refused.length === 0, accepted, refused };
}

/**
 * Writes the accepted rows. A brand the catalogue does not know is created in
 * `product_brands` (a brand name is not a claim about a part); a category it does
 * not know is a refusal, because the taxonomy is closed.
 */
export async function importParts(
  client: DbClient,
  parts: readonly FeedPart[],
): Promise<{ written: number; refused: { sku: string; reason: string }[] }> {
  const { accepted, refused } = validateFeed(parts);
  const categoryIds = new Map<string, string>();
  const rows = await client.query<{ id: string; code: string }>(
    'SELECT id, code FROM product_categories',
  );
  for (const row of rows.rows) categoryIds.set(row.code, row.id);

  const brandIds = new Map<string, string>();
  let written = 0;
  await client.query('BEGIN');
  try {
    for (const part of accepted) {
      /* Three refusals that happen before this row writes anything, not after: a
         source that is not registered, a source that names itself a fixture, and a
         name that contradicts its category. The brand insert below is a write, so
         these checks sit above it rather than beside the products insert. */
      let source;
      try {
        source = getSource(part.sourceKey);
      } catch (error) {
        refused.push({ sku: part.sku, reason: (error as Error).message });
        continue;
      }
      if (refusedSourceName(source.name)) {
        refused.push({ sku: part.sku, reason: `source "${source.name}" is not a real source` });
        continue;
      }
      const conflict = categoryConflict(part.name, part.category);
      if (conflict) {
        refused.push({ sku: part.sku, reason: conflict });
        continue;
      }
      const categoryId = categoryIds.get(part.category);
      if (!categoryId) {
        refused.push({ sku: part.sku, reason: `category ${part.category} is not in the database` });
        continue;
      }
      let brandId = brandIds.get(part.brand.toLowerCase());
      if (!brandId) {
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO product_brands (name, slug) VALUES ($1, $2)
           ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
          [part.brand, slugify(part.brand)],
        );
        brandId = inserted.rows[0]?.id;
        if (!brandId) throw new Error(`could not record brand ${part.brand}`);
        brandIds.set(part.brand.toLowerCase(), brandId);
      }
      const sourceId = await ensureSource(client, part.sourceKey);
      await client.query(
        `INSERT INTO products
           (product_brand_id, category_id, sku, mpn, name, slug, description, status,
            source_id, source_url, source_fetched_at, verification_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft', $8, $9, $10, 'unverified')
         ON CONFLICT (sku) DO UPDATE SET
           product_brand_id = EXCLUDED.product_brand_id, category_id = EXCLUDED.category_id,
           mpn = EXCLUDED.mpn, name = EXCLUDED.name, description = EXCLUDED.description,
           source_id = EXCLUDED.source_id, source_url = EXCLUDED.source_url,
           source_fetched_at = EXCLUDED.source_fetched_at,
           verification_status = EXCLUDED.verification_status, updated_at = now()`,
        [
          brandId,
          categoryId,
          part.sku,
          part.mpn,
          part.name,
          part.slug,
          part.description,
          sourceId,
          part.sourceUrl,
          part.fetchedAt,
        ],
      );
      written += 1;
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
  return { written, refused };
}

async function main(): Promise<void> {
  const feedIndex = process.argv.indexOf('--feed');
  const feedPath = feedIndex === -1 ? null : process.argv[feedIndex + 1];
  if (!feedPath) {
    console.error('usage: tsx scripts/parts/parts-importer.ts --feed <feed.json> [--dry-run]');
    process.exitCode = 1;
    return;
  }
  const parts = JSON.parse(readFileSync(feedPath, 'utf8')) as FeedPart[];
  const check = validateFeed(parts);
  for (const row of check.refused) console.error(`refused ${row.sku}: ${row.reason}`);
  console.log(`feed: ${check.accepted.length} accepted, ${check.refused.length} refused`);
  if (process.argv.includes('--dry-run') || !check.accepted.length) return;
  const client = await connect();
  try {
    const result = await importParts(client, parts);
    console.log(`wrote ${result.written} parts`);
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
