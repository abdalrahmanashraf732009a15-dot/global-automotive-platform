/**
 * WP43 — the gate. It checks the state of the database rather than the review script's
 * own report, and it proves the guard is real instead of trusting the migration's word.
 *
 *   DATABASE_URL=postgresql://... pnpm exec tsx scripts/admin/verify-review.ts [--json] [--min-models 301]
 *
 * Seven checks, in the order the order states them:
 *
 *   1. the catalogue the review is about is the one in the database: every model in
 *      `data/egypt/models/*.json` has a `vehicle_models` row, and there are at least the
 *      301 the order asks for.
 *   2. the import path cannot claim `verified`: a row written without naming a status lands
 *      `unverified`, because that is the column's default and the only thing the importer
 *      writes (order 069 decision 2 — `verified` is a human review, and a script is not a
 *      human). This check used to read `verified = 0`, which was true only until the first
 *      reviewer approved the first model from the console: the gate then failed on the
 *      feature it exists to protect. A legitimate approval is not a defect, and the state
 *      it produces is measured by checks 3 to 5 and 7, which refuse a `verified` row that
 *      no approval accounts for.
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
 *   7. every reviewer named by a verified row is a person, or ADR-0022's bootstrap actor on
 *      `asset_licenses` and nowhere else (order 073 decision 3).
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
const SCRATCH_IMPORT_SLUG = '__wp43-import-proof__';

async function count(client: DbClient, sql: string, values: unknown[] = []): Promise<number> {
  const result = await client.query<{ count: string }>(sql, values);
  return Number(result.rows[0]?.count ?? 0);
}

/** What the second check measures: the column's default, and what a plain insert produces. */
export interface ImportPathFacts {
  /** `pg_get_expr()` of the `verification_status` default, or null when the column has none. */
  defaultExpression: string | null;
  /** The status a scratch row got when the insert named no status, or null when it failed. */
  insertedStatus: string | null;
  /** Why the insert failed, when it did. */
  failure: string | null;
}

/**
 * Order 069 decision 2, as a rule: nothing that writes a model row can produce `verified`
 * unless it asks for it and goes through `fn_approve_verified`. The importer names
 * `unverified` explicitly, so the row it writes is `unverified` twice over: once because the
 * column says so, once because the importer says so. Either half breaking is a real defect
 * and fails the gate; a reviewer approving a model is neither.
 */
export function importPathVerdict(facts: ImportPathFacts): { passed: boolean; detail: string } {
  const normalised = (facts.defaultExpression ?? '').replace(/\s+/g, '');
  const defaultIsUnverified = /^'unverified'(::|$)/.test(normalised);
  const insertIsUnverified = facts.insertedStatus === 'unverified';

  if (facts.failure !== null) {
    return {
      passed: false,
      detail: `cannot prove the import path: the scratch insert failed — ${facts.failure}`,
    };
  }
  if (!defaultIsUnverified) {
    return {
      passed: false,
      detail:
        `the verification_status default is ${facts.defaultExpression ?? 'missing'}, not 'unverified' — ` +
        'a writer that names no status would not land unverified',
    };
  }
  if (!insertIsUnverified) {
    return {
      passed: false,
      detail:
        `a scratch row inserted without a status came back '${facts.insertedStatus ?? 'no row'}', ` +
        'not unverified — something promotes a row the import writes',
    };
  }
  return {
    passed: true,
    detail:
      `the default is 'unverified' and an insert that names no status lands unverified — ` +
      'the import path cannot claim verified',
  };
}

/**
 * The facts the second check needs, measured rather than read off the migration: the
 * column's default from the catalogue, and a scratch row inserted the way the importer
 * inserts one (no `verification_status` named) inside a transaction that is rolled back.
 */
async function measureImportPath(client: DbClient): Promise<ImportPathFacts> {
  const defaultRow = await client.query<{ default: string | null }>(
    `SELECT pg_get_expr(d.adbin, d.adrelid) AS "default"
       FROM pg_attribute a
       JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attrelid = 'public.vehicle_models'::regclass
        AND a.attname = 'verification_status'`,
  );
  const defaultExpression = defaultRow.rows[0]?.default ?? null;

  const subject = await client.query<{ brand_id: string; source_id: string }>(
    `SELECT (SELECT id FROM brands ORDER BY created_at LIMIT 1) AS brand_id,
            (SELECT id FROM data_sources ORDER BY created_at LIMIT 1) AS source_id`,
  );
  const ids = subject.rows[0];
  if (!ids?.brand_id || !ids?.source_id) {
    return {
      defaultExpression,
      insertedStatus: null,
      failure: 'the database has no brand and source to build a scratch row',
    };
  }

  let insertedStatus: string | null = null;
  let failure: string | null = null;
  await client.query('BEGIN');
  try {
    const inserted = await client.query<{ verification_status: string }>(
      `INSERT INTO vehicle_models (brand_id, name, slug, source_id)
       VALUES ($1, $2, $3, $4) RETURNING verification_status`,
      [ids.brand_id, 'WP43 import proof', SCRATCH_IMPORT_SLUG, ids.source_id],
    );
    insertedStatus = inserted.rows[0]?.verification_status ?? null;
  } catch (error) {
    failure = (error as Error).message;
  } finally {
    await client.query('ROLLBACK');
  }

  return { defaultExpression, insertedStatus, failure };
}

/**
 * The sixth check: two rolled-back transactions that try the door from both sides.
 *
 * A proof that throws is still a failed proof. Before this, a database whose guard was
 * missing or whose column default had been changed made this function raise out of the
 * gate, so CI went red with a stack trace instead of a line that says which check broke.
 * The failure is caught and reported now; the exit code is the same (1), the message is
 * one a reviewer can act on.
 */
async function proveGuard(client: DbClient): Promise<{
  refused: { code: string | null; message: string } | null;
  accepted: boolean;
  failure: string | null;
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
      failure: null,
      detail:
        'cannot prove the guard: the database has no brand, source and user to build a scratch row',
    };
  }

  // (a) the plain UPDATE. Expected: 42501.
  let refused: { code: string | null; message: string } | null = null;
  let failure: string | null = null;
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
  } catch (error) {
    failure = `the refused-path proof could not run: ${(error as Error).message}`;
  } finally {
    await client.query('ROLLBACK');
  }

  // (b) the same row through the function. Expected: accepted, and audited.
  let accepted = false;
  if (failure === null) {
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
    } catch (error) {
      failure = `the approved-path proof could not run: ${(error as Error).message}`;
    } finally {
      await client.query('ROLLBACK');
    }
  }

  return {
    refused,
    accepted,
    failure,
    detail:
      failure ??
      (refused === null
        ? 'a direct UPDATE to verified was ACCEPTED — the guard is not attached'
        : `a direct UPDATE to verified was refused with ${refused.code}` +
          (accepted
            ? ', and fn_approve_verified was accepted and audited'
            : ', but fn_approve_verified did not produce an audited row')),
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

  const importPath = importPathVerdict(await measureImportPath(client));
  checks.push({
    name: 'a row written without an approval cannot be verified — the import path lands unverified (order 069 decision 2)',
    passed: importPath.passed,
    detail: importPath.detail,
  });

  /* How many models a person has approved. It is reported, not judged: a count of zero is a
     fresh import, and a count of ten is ten reviews that checks 3 to 5 and 7 then measure. */
  const verified = await count(
    client,
    `SELECT count(*) AS count FROM vehicle_models WHERE slug = ANY($1::text[]) AND verification_status = 'verified'`,
    [slugs],
  );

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
    passed: guard.failure === null && guard.refused?.code === '42501' && guard.accepted,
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
