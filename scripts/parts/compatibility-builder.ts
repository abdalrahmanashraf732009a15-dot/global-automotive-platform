/**
 * Fitment: which part fits which car, written as `compatibility_records`.
 *
 * A claim says "this sku fits this brand/model/generation, for this model year,
 * and here is the page that says so". The builder resolves the vehicle in the
 * catalogue and writes a record that points at it. It never invents a vehicle: a
 * claim whose brand, model or generation is not in the catalogue is reported back
 * as unresolved, with the reason, and nothing is written for it.
 *
 * It also never writes `verified`. Marking a fitment verified is a reviewer's act
 * and the database refuses it from anywhere but `fn_approve_verified` (0012), so
 * the builder writes `in_review` and `approveFitment` is the separate call a
 * reviewer's tool makes.
 *
 * Usage:
 *   tsx scripts/parts/compatibility-builder.ts --claims claims.json --dry-run
 *   tsx scripts/parts/compatibility-builder.ts --claims claims.json
 */
import { readFileSync } from 'node:fs';
import {
  connect,
  ensureSource,
  requireProvenance,
  type DbClient,
  type Provenance,
} from './provenance.js';
import { slugify } from './parts-importer.js';

export interface FitmentClaim {
  sku: string;
  brand: string;
  model: string;
  /** The generation code in `generations.code`, when the claim is generation-specific. */
  generation?: string;
  modelYear?: number;
  trim?: string;
  note?: string;
  sourceKey: string;
  sourceUrl: string;
  fetchedAt: string;
}

export interface NormalisedClaim extends Provenance {
  sku: string;
  brand: string;
  model: string;
  generation: string | null;
  modelYear: number | null;
  trim: string | null;
  note: string | null;
}

const CURRENT_YEAR = 2026;
const FIRST_YEAR = 1950;

export function normaliseClaim(claim: FitmentClaim): NormalisedClaim {
  const where = claim.sku ? `claim for ${claim.sku}` : 'claim with no sku';
  if (!claim.sku?.trim()) throw new Error('a fitment claim without a sku cannot be resolved');
  if (!claim.brand?.trim() || !claim.model?.trim()) throw new Error(`${where}: no brand or model`);
  if (!claim.generation && claim.modelYear === undefined) {
    throw new Error(
      `${where}: name a generation or a model year, or the claim fits nothing in particular`,
    );
  }
  if (claim.modelYear !== undefined) {
    if (
      !Number.isInteger(claim.modelYear) ||
      claim.modelYear < FIRST_YEAR ||
      claim.modelYear > CURRENT_YEAR + 1
    ) {
      throw new Error(
        `${where}: model year ${claim.modelYear} is not a year this catalogue can hold`,
      );
    }
  }
  const provenance = requireProvenance(claim, where);
  return {
    ...provenance,
    sku: claim.sku.trim(),
    brand: claim.brand.trim(),
    model: claim.model.trim(),
    generation: claim.generation?.trim() ?? null,
    modelYear: claim.modelYear ?? null,
    trim: claim.trim?.trim() ?? null,
    note: claim.note?.trim() ?? null,
  };
}

export function validateClaims(claims: readonly FitmentClaim[]): {
  ok: boolean;
  accepted: NormalisedClaim[];
  refused: { sku: string; reason: string }[];
} {
  const accepted: NormalisedClaim[] = [];
  const refused: { sku: string; reason: string }[] = [];
  const seen = new Set<string>();
  for (const claim of claims) {
    try {
      const row = normaliseClaim(claim);
      const key = [
        row.sku,
        row.brand,
        row.model,
        row.generation ?? '',
        row.modelYear ?? '',
        row.trim ?? '',
      ].join('|');
      if (seen.has(key)) {
        refused.push({ sku: row.sku, reason: 'the same fitment appears twice in this batch' });
        continue;
      }
      seen.add(key);
      accepted.push(row);
    } catch (error) {
      refused.push({
        sku: claim.sku ?? '(no sku)',
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { ok: refused.length === 0, accepted, refused };
}

export interface BuildReport {
  written: number;
  unresolved: { sku: string; reason: string }[];
  refused: { sku: string; reason: string }[];
}

/**
 * Resolves each claim against the catalogue and writes what resolves. The vehicle
 * lookup goes brand slug -> model slug -> generation code, all of which the
 * catalogue already holds; nothing is matched on a fuzzy name.
 */
export async function buildCompatibility(
  client: DbClient,
  claims: readonly FitmentClaim[],
): Promise<BuildReport> {
  const { accepted, refused } = validateClaims(claims);
  const unresolved: { sku: string; reason: string }[] = [];
  let written = 0;

  await client.query('BEGIN');
  try {
    for (const claim of accepted) {
      const product = await client.query<{ id: string }>('SELECT id FROM products WHERE sku = $1', [
        claim.sku,
      ]);
      if (!product.rows[0]) {
        unresolved.push({ sku: claim.sku, reason: 'no product with that sku' });
        continue;
      }
      const vehicle = await client.query<{ generation_id: string; model_year_id: string | null }>(
        `SELECT g.id AS generation_id,
                (SELECT py.id FROM production_years py
                  WHERE py.generation_id = g.id AND py.model_year = $4 LIMIT 1) AS model_year_id
           FROM brands b
           JOIN vehicle_models m ON m.brand_id = b.id
           JOIN generations g ON g.model_id = m.id
          WHERE b.slug = $1 AND m.slug = $2 AND ($3::text IS NULL OR g.code = $3)
          ORDER BY g.start_year DESC
          LIMIT 1`,
        [slugify(claim.brand), slugify(claim.model), claim.generation, claim.modelYear],
      );
      const row = vehicle.rows[0];
      if (!row) {
        unresolved.push({
          sku: claim.sku,
          reason: `${claim.brand} ${claim.model}${claim.generation ? ` ${claim.generation}` : ''} is not in the catalogue`,
        });
        continue;
      }
      if (claim.modelYear !== null && !row.model_year_id) {
        unresolved.push({
          sku: claim.sku,
          reason: `${claim.brand} ${claim.model} has no ${claim.modelYear} production year in the catalogue`,
        });
        continue;
      }
      const sourceId = await ensureSource(client, claim.sourceKey);
      await client.query(
        `INSERT INTO compatibility_records
           (product_id, generation_id, production_year_id, fitment_notes, verification_status, source_id)
         VALUES ($1, $2, $3, $4, 'in_review', $5)`,
        [product.rows[0].id, row.generation_id, row.model_year_id, claim.note, sourceId],
      );
      written += 1;
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
  return { written, unresolved, refused };
}

/**
 * The reviewer's path. `fn_approve_verified` (0012) is the only way a fitment
 * becomes `verified`: it needs an actor, a confidence of 90-100 and a reason.
 */
export async function approveFitment(
  client: DbClient,
  recordId: string,
  actorId: string,
  reason: string,
  confidence = 95,
): Promise<void> {
  if (!reason.trim()) throw new Error('a fitment is not approved without a reason');
  await client.query('SELECT fn_approve_verified($1, $2, $3, $4, $5)', [
    'compatibility_records',
    recordId,
    confidence,
    actorId,
    reason,
  ]);
}

async function main(): Promise<void> {
  const index = process.argv.indexOf('--claims');
  const path = index === -1 ? null : process.argv[index + 1];
  if (!path) {
    console.error(
      'usage: tsx scripts/parts/compatibility-builder.ts --claims <claims.json> [--dry-run]',
    );
    process.exitCode = 1;
    return;
  }
  const claims = JSON.parse(readFileSync(path, 'utf8')) as FitmentClaim[];
  const check = validateClaims(claims);
  for (const row of check.refused) console.error(`refused ${row.sku}: ${row.reason}`);
  console.log(`claims: ${check.accepted.length} accepted, ${check.refused.length} refused`);
  if (process.argv.includes('--dry-run') || !check.accepted.length) return;
  const client = await connect();
  try {
    const report = await buildCompatibility(client, claims);
    console.log(`wrote ${report.written} compatibility records`);
    for (const row of report.unresolved) console.error(`unresolved ${row.sku}: ${row.reason}`);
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
