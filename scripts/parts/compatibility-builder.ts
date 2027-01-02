/**
 * Fitment: which part fits which car, written as `compatibility_records`.
 *
 * A claim says "this sku fits this brand/model/generation, for this model year,
 * and here is the page that says so". The builder resolves the vehicle in the
 * catalogue and writes a record that points at it. It never invents a vehicle: a
 * claim whose brand, model or generation is not in the catalogue is reported back
 * as unresolved, with the reason, and nothing is written for it.
 *
 * It also never writes `verified`, and it never writes `in_review` either: a fitment
 * read from a catalogue is `unverified` until a reviewer opens it, and `in_review` is
 * the review console's state. Every claim it writes is also `is_reference_only`
 * (0058/0061): a transferred claim may seed a suggestion, and it must never be shown
 * as a verified or guaranteed fitment. Re-importing a claim that is already in the
 * table marks that existing row too, so the 9,521 NGK/ATE claims cannot stay
 * unmarked just because they were imported before the flag existed. Marking a
 * fitment verified is a reviewer's act, and the database refuses it from anywhere
 * but `fn_approve_verified` (0012); `approveFitment` is that call, and approval is
 * what clears the reference-only flag (0061's trigger).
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
  /**
   * Always true: a claim read out of a catalogue is transferred, not reviewed.
   * It is written as `is_reference_only` so it can never pose as a guaranteed
   * fitment; only a reviewer's approval clears it.
   */
  isReferenceOnly: true;
}

const CURRENT_YEAR = 2026;
const FIRST_YEAR = 1950;

export function normaliseClaim(claim: FitmentClaim): NormalisedClaim {
  const where = claim.sku ? `claim for ${claim.sku}` : 'claim with no sku';
  if (!claim.sku?.trim()) throw new Error('a fitment claim without a sku cannot be resolved');
  if (!claim.brand?.trim() || !claim.model?.trim()) throw new Error(`${where}: no brand or model`);
  if (claim.trim?.trim()) {
    /* The builder resolves generation scope only; dropping a trim would
       widen an unreviewed claim to the whole generation. Refuse it until
       trim scope resolution exists — never invent broader compatibility. */
    throw new Error(
      `${where}: trim-specific claim cannot be stored at generation scope without widening it`,
    );
  }
  if (claim.modelYear !== undefined) {
    /* The table's exactly-one-scope rule cannot store generation + exact
       model year together, and production_year_id needs a market the claim
       does not name. Storing the year only in notes would widen a one-year
       claim to the whole generation on approval, so refuse it until exact
       year/market scope resolution exists. Generation-wide claims omit it. */
    throw new Error(
      `${where}: model-year claim cannot be stored at generation scope without widening it`,
    );
  }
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
    isReferenceOnly: true,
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
  /** Claims that resolve to a record the table already holds; the unique index refuses a second. */
  duplicates: number;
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
  let duplicates = 0;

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
      const vehicle = await client.query<{
        generation_id: string;
        start_year: number;
        end_year: number | null;
      }>(
        `SELECT g.id AS generation_id, g.start_year, g.end_year
           FROM brands b
           JOIN vehicle_models m ON m.brand_id = b.id
           JOIN generations g ON g.model_id = m.id
          WHERE b.slug = $1 AND m.slug = $2 AND ($3::text IS NULL OR g.code = $3)
          ORDER BY g.start_year DESC`,
        [slugify(claim.brand), slugify(claim.model), claim.generation],
      );
      /* Never guess the newest generation: candidates are narrowed by the
         claimed model year, and anything still ambiguous is unresolved. */
      const covering =
        claim.modelYear === null
          ? vehicle.rows
          : vehicle.rows.filter(
              (g) =>
                claim.modelYear !== null &&
                claim.modelYear >= g.start_year &&
                (g.end_year === null || claim.modelYear <= g.end_year),
            );
      if (vehicle.rows.length > 0 && covering.length !== 1) {
        unresolved.push({
          sku: claim.sku,
          reason:
            covering.length === 0
              ? `${claim.brand} ${claim.model} has no generation covering model year ${claim.modelYear}`
              : `${claim.brand} ${claim.model} model year ${claim.modelYear} matches ${covering.length} generations; refusing to guess`,
        });
        continue;
      }
      const row = covering[0];
      if (!row) {
        unresolved.push({
          sku: claim.sku,
          reason: `${claim.brand} ${claim.model}${claim.generation ? ` ${claim.generation}` : ''} is not in the catalogue`,
        });
        continue;
      }
      // A claim for a year the generation does not cover is not this generation's
      // fitment. `end_year` NULL means the generation is still open, as the
      // catalogue's own row says.
      if (claim.modelYear !== null) {
        if (
          claim.modelYear < row.start_year ||
          (row.end_year !== null && claim.modelYear > row.end_year)
        ) {
          unresolved.push({
            sku: claim.sku,
            reason: `${claim.brand} ${claim.model} generation ${row.start_year}-${row.end_year ?? 'open'} does not cover model year ${claim.modelYear}`,
          });
          continue;
        }
      }
      const sourceId = await ensureSource(client, claim.sourceKey);
      // One scope only: `ck_compat_exactly_one_scope` (0001) counts the four scope
      // columns and refuses anything but exactly one. Writing the generation and the
      // production year together is two scopes, and every insert this builder made
      // was refused for it. The generation is the scope the claim resolves to; the
      // model year stays in the note, where a reviewer reads it.
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO compatibility_records
           (product_id, generation_id, fitment_notes, verification_status, source_id,
            source_url, source_fetched_at, is_reference_only)
         VALUES ($1, $2, $3, 'unverified', $4, $5, $6, true)
         ON CONFLICT (product_id, generation_id) WHERE generation_id IS NOT NULL DO NOTHING
         RETURNING id`,
        [
          product.rows[0].id,
          row.generation_id,
          claim.modelYear === null
            ? claim.note
            : `model year ${claim.modelYear}. ${claim.note ?? ''}`.trim(),
          sourceId,
          claim.sourceUrl,
          claim.fetchedAt,
        ],
      );
      if (inserted.rows[0]) written += 1;
      else {
        duplicates += 1;
        // The claim is already in the table — possibly imported before the
        // reference-only flag existed (0058/0061). Mark that existing row, so
        // re-running an import is itself a safe marking pass. A row a reviewer
        // has verified is left standing as verified, never demoted.
        await client.query(
          `UPDATE compatibility_records
              SET is_reference_only = true, updated_at = now()
            WHERE product_id = $1 AND generation_id = $2
              AND NOT is_reference_only AND verification_status <> 'verified'`,
          [product.rows[0].id, row.generation_id],
        );
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
  return { written, duplicates, unresolved, refused };
}

/**
 * The reviewer's path. `fn_approve_verified` (0012) is the only way a fitment
 * becomes `verified`: it needs an actor, a confidence of 90-100 and a reason.
 * Approving a transferred claim also ends its reference-only state: 0061's
 * trigger clears `is_reference_only` in the same update, and the CHECK
 * `ck_compat_reference_not_verified` refuses any row that is both.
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
  if (check.refused.length) process.exitCode = 1;
  if (process.argv.includes('--dry-run') || !check.accepted.length) return;
  const client = await connect();
  try {
    const report = await buildCompatibility(client, claims);
    console.log(
      `wrote ${report.written} compatibility records (${report.duplicates} already there)`,
    );
    for (const row of report.unresolved) console.error(`unresolved ${row.sku}: ${row.reason}`);
    for (const row of report.refused) console.error(`refused ${row.sku}: ${row.reason}`);
    if (report.unresolved.length || report.refused.length) process.exitCode = 1;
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
