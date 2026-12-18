/**
 * WP43 — the gate. It checks the state of the database rather than the review script's
 * own report, and it proves the guard is real instead of trusting the migration's word.
 *
 *   DATABASE_URL=postgresql://... pnpm exec tsx scripts/admin/verify-review.ts [--json] [--min-models 301]
 *
 * Six checks, in the order the order states them:
 *
 *   1. the catalogue the review is about is the one in the database: every model in
 *      `data/egypt/models/*.json` has a `vehicle_models` row, and there are at least the
 *      301 the order asks for.
 *   2. none of them is `verified`: the import writes `unverified` and nothing promotes a row
 *      but a person, through `fn_approve_verified` from the WP43 admin UI (order 069
 *      decision 2 — `verified` is a human review, and a script is not a human).
 *   3. no verified model is without its reviewer and the day it was verified
 *      (`verified_by`, `verified_at`), which is what `ck_vehicle_models_verified_fields`
 *      demands and what an audit row is worth without.
 *   4. every verified model that does exist has an audit row written by the approval,
 *      carrying a reviewer and a confidence of at least 90 — the evidence that the procedure
 *      ran, not that a column was written.
 *   5. no verified row anywhere in the eleven guarded tables is without such an audit row.
 *      This is the "zero verified without the procedure" condition, and it is checked over
 *      every guarded table, not only the one this package writes.
 *   6. the proof: inside a transaction that is rolled back, a plain
 *      `UPDATE ... SET verification_status = 'verified'` on a scratch model is refused with
 *      SQLSTATE 42501, and the same row through `fn_approve_verified` is accepted and
 *      audited. Nothing is left behind by either attempt.
 *
 * Exit code 1 if any check fails, so a CI step can fail on it.
 */
import { join } from 'node:path';
import { connect, type DbClient } from '../parts/provenance.js';
import { MIN_CONFIDENCE, buildEvidenceIndex, loadCatalogueInput } from './review-rules.js';
import { verificationAllowed } from './verification-policy.js';

const ROOT = join(import.meta.dirname, '..', '..');

/** Every table the approval guard is attached to: 0012's seven, 0023's three, 0039's one. */
export const GUARDED_TABLES = [
  'asset_licenses',
  'engine_configurations',
  'vehicle_configurations',
  'dimensions',
  'vehicle_specifications',
  'vehicle_slot_options',
  'compatibility_records',
  'product_categories',
  'products',
  'service_centers',
  'vehicle_models',
] as const;

export interface Check {
  name: string;
  passed: boolean;
  detail: string;
}

export interface GateResult {
  checks: Check[];
  models: { catalogue: number; inDatabase: number; verified: number; audited: number };
  passed: boolean;
}

const SCRATCH_SLUG = '__wp43-guard-proof__';

async function count(client: DbClient, sql: string, values: unknown[] = []): Promise<number> {
  const result = await client.query<{ count: string }>(sql, values);
  return Number(result.rows[0]?.count ?? 0);
}

/** The sixth check: two rolled-back transactions that try the door from both sides. */
async function proveGuard(client: DbClient): Promise<{
  refused: { code: string | null; message: string } | null;
  accepted: boolean;
  detail: string;
}> {
  const subject = await client.query<{ brand_id: string; source_id: string; reviewer: string }>(
    `SELECT (SELECT id FROM brands ORDER BY created_at LIMIT 1) AS brand_id,
            (SELECT id FROM data_sources ORDER BY created_at LIMIT 1) AS source_id,
            (SELECT id FROM users ORDER BY created_at LIMIT 1) AS reviewer`,
  );
  const ids = subject.rows[0];
  if (!ids?.brand_id || !ids?.source_id || !ids?.reviewer) {
    return {
      refused: null,
      accepted: false,
      detail:
        'cannot prove the guard: the database has no brand, source and user to build a scratch row',
    };
  }

  // (a) the plain UPDATE. Expected: 42501.
  let refused: { code: string | null; message: string } | null = null;
  await client.query('BEGIN');
  try {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO vehicle_models (brand_id, name, slug, source_id)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [ids.brand_id, 'WP43 guard proof', SCRATCH_SLUG, ids.source_id],
    );
    const id = inserted.rows[0]!.id;
    try {
      await client.query(
        `UPDATE vehicle_models
            SET verification_status = 'verified', verified_by = $1, verified_at = now()
          WHERE id = $2`,
        [ids.reviewer, id],
      );
    } catch (error) {
      const pgError = error as { code?: string; message: string };
      refused = { code: pgError.code ?? null, message: pgError.message };
    }
  } finally {
    await client.query('ROLLBACK');
  }

  // (b) the same row through the function. Expected: accepted, and audited.
  let accepted = false;
  await client.query('BEGIN');
  try {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO vehicle_models (brand_id, name, slug, source_id)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [ids.brand_id, 'WP43 guard proof', SCRATCH_SLUG, ids.source_id],
    );
    const id = inserted.rows[0]!.id;
    await client.query('SELECT fn_approve_verified($1, $2::uuid, $3, $4::uuid, $5)', [
      'vehicle_models',
      id,
      MIN_CONFIDENCE,
      ids.reviewer,
      'WP43 gate: proof that the approved path works',
    ]);
    const read = await client.query<{
      verification_status: string;
      verified_by: string | null;
      audited: string;
    }>(
      `SELECT m.verification_status, m.verified_by,
              (SELECT count(*) FROM verification_audit a
                WHERE a.table_name = 'vehicle_models' AND a.record_id = m.id
                  AND a.new_status = 'verified' AND a.reviewer IS NOT NULL
                  AND a.confidence_level >= $2) AS audited
         FROM vehicle_models m WHERE m.id = $1`,
      [id, MIN_CONFIDENCE],
    );
    const row = read.rows[0];
    accepted =
      row?.verification_status === 'verified' &&
      row.verified_by !== null &&
      Number(row.audited) === 1;
  } finally {
    await client.query('ROLLBACK');
  }

  return {
    refused,
    accepted,
    detail:
      refused === null
        ? 'a direct UPDATE to verified was ACCEPTED — the guard is not attached'
        : `a direct UPDATE to verified was refused with ${refused.code}` +
          (accepted
            ? ', and fn_approve_verified was accepted and audited'
            : ', but fn_approve_verified did not produce an audited row'),
  };
}

export async function verifyReview(
  client: DbClient,
  options: { minModels?: number } = {},
): Promise<GateResult> {
  const minModels = options.minModels ?? 301;
  const catalogue = loadCatalogueInput(ROOT);
  const index = buildEvidenceIndex(catalogue);
  const slugs = [...index.bySlug.keys()];
  const checks: Check[] = [];

  const inDatabase = await count(
    client,
    'SELECT count(*) AS count FROM vehicle_models WHERE slug = ANY($1::text[])',
    [slugs],
  );
  checks.push({
    name: `every catalogue model is in the database (${slugs.length} in data/egypt, ${minModels} required)`,
    passed: slugs.length >= minModels && inDatabase === slugs.length,
    detail: `${inDatabase} of ${slugs.length} catalogue models have a vehicle_models row`,
  });

  const verified = await count(
    client,
    `SELECT count(*) AS count FROM vehicle_models WHERE slug = ANY($1::text[]) AND verification_status = 'verified'`,
    [slugs],
  );
  checks.push({
    name: 'no catalogue model is verified before a person approves it (order 069 decision 2)',
    passed: verified === 0,
    detail:
      `${verified} of ${slugs.length} verified — the import writes unverified, and only ` +
      'fn_approve_verified from the WP43 admin UI promotes a row',
  });

  const unattributed = await count(
    client,
    `SELECT count(*) AS count FROM vehicle_models
      WHERE slug = ANY($1::text[]) AND verification_status = 'verified'
        AND (verified_by IS NULL OR verified_at IS NULL)`,
    [slugs],
  );
  checks.push({
    name: 'no verified model is without its reviewer and the day it was verified',
    passed: unattributed === 0,
    detail: `${unattributed} verified models with a missing verified_by or verified_at`,
  });

  const audited = await count(
    client,
    `SELECT count(*) AS count FROM vehicle_models m
      WHERE m.slug = ANY($1::text[]) AND m.verification_status = 'verified'
        AND EXISTS (SELECT 1 FROM verification_audit a
                     WHERE a.table_name = 'vehicle_models' AND a.record_id = m.id
                       AND a.new_status = 'verified' AND a.reviewer IS NOT NULL
                       AND a.confidence_level >= $2)`,
    [slugs, MIN_CONFIDENCE],
  );
  const auditRows = await count(
    client,
    `SELECT count(*) AS count FROM verification_audit
      WHERE table_name = 'vehicle_models' AND new_status = 'verified'
        AND reviewer IS NOT NULL AND confidence_level >= $1`,
    [MIN_CONFIDENCE],
  );
  checks.push({
    name: `every verified model carries an approval audit row (reviewer, confidence >= ${MIN_CONFIDENCE})`,
    passed: audited === verified && auditRows >= verified,
    detail: `${audited} of ${slugs.length} verified models audited; ${auditRows} audit rows for the table`,
  });

  let unauditedVerified = 0;
  const perTable: string[] = [];
  for (const table of GUARDED_TABLES) {
    const rows = await count(
      client,
      `SELECT count(*) AS count FROM public.${table} t
        WHERE t.verification_status = 'verified'
          AND NOT EXISTS (SELECT 1 FROM verification_audit a
                           WHERE a.table_name = $1 AND a.record_id = t.id
                             AND a.new_status = 'verified' AND a.reviewer IS NOT NULL
                             AND a.confidence_level >= $2)`,
      [table, MIN_CONFIDENCE],
    );
    if (rows > 0) perTable.push(`${table}: ${rows}`);
    unauditedVerified += rows;
  }
  checks.push({
    name: 'zero verified rows in any guarded table without an approval audit row',
    passed: unauditedVerified === 0,
    detail:
      unauditedVerified === 0
        ? `${GUARDED_TABLES.length} guarded tables checked, none has an unattributed verified row`
        : `unattributed verified rows — ${perTable.join(', ')}`,
  });

  /* Order 073 decision 2: the reviewer has to be a person. ADR-0022's bootstrap actor
     may approve `asset_licenses` and nothing else, so a row it approved anywhere else is
     refused here even though the database let the approval through. */
  const refusedReviews: string[] = [];
  let reviewersChecked = 0;
  for (const table of GUARDED_TABLES) {
    const rows = await client.query<{ email: string | null; count: string }>(
      `SELECT coalesce(u.email, '') AS email, count(*)::text AS count
         FROM public.${table} t
         LEFT JOIN users u ON u.id = t.verified_by
        WHERE t.verification_status = 'verified'
        GROUP BY 1`,
    );
    for (const row of rows.rows) {
      reviewersChecked += Number(row.count);
      const verdict = verificationAllowed(table, row.email);
      if (!verdict.allowed) refusedReviews.push(`${verdict.reason} — ${row.count} row(s)`);
    }
  }
  checks.push({
    name: 'every verified row was approved by a person, or by the bootstrap actor on asset_licenses only',
    passed: refusedReviews.length === 0,
    detail:
      refusedReviews.length === 0
        ? `${reviewersChecked} verified row(s) across ${GUARDED_TABLES.length} guarded tables, every reviewer allowed`
        : refusedReviews.join('; '),
  });

  const guard = await proveGuard(client);
  checks.push({
    name: 'a plain UPDATE to verified is refused, and fn_approve_verified is accepted and audited',
    passed: guard.refused?.code === '42501' && guard.accepted,
    detail: guard.detail,
  });

  return {
    checks,
    models: { catalogue: slugs.length, inDatabase, verified, audited },
    passed: checks.every((check) => check.passed),
  };
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const at = argv.indexOf('--min-models');
  const minModels = at >= 0 ? Number(argv[at + 1]) : 301;
  const client = await connect();
  try {
    const result = await verifyReview(client, { minModels });
    if (argv.includes('--json')) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      for (const check of result.checks) {
        console.log(`${check.passed ? 'PASS' : 'FAIL'}  ${check.name} — ${check.detail}`);
      }
      console.log(
        `\n${result.models.catalogue} catalogue models · ${result.models.inDatabase} in the database · ` +
          `${result.models.verified} verified · ${result.models.audited} audited`,
      );
      console.log(result.passed ? 'ALL PASSED' : 'FAILED');
    }
    if (!result.passed) process.exit(1);
  } finally {
    await client.end();
  }
}

if (process.argv[1] && process.argv[1].endsWith('verify-review.ts')) {
  main().catch((error) => {
    console.error(`verify-review: ${(error as Error).message}`);
    process.exit(1);
  });
}
