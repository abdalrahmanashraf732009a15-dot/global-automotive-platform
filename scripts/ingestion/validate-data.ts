/**
 * Proves the invariants the ingestion is supposed to hold, against the live database.
 *
 * Usage: tsx scripts/ingestion/validate-data.ts
 *
 * It exits non-zero on the first failed check, prints every check it ran, and ends with
 * "ALL PASSED" only when all of them hold. It writes nothing: the append-only probe runs inside a
 * transaction that is rolled back.
 */
import { TARGET_BRANDS } from './ingest-nhtsa.js';
import { SOURCES, openDb, type DbClient } from './source-registry.js';

interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

/**
 * The seven tables that carry verification_status. Since 0010 every one of them also carries
 * verified_by and verified_at, so a verified row can always be attributed and this check can read
 * the answer from the row itself.
 */
const TABLES_WITH_ATTRIBUTION = [
  'asset_licenses',
  'compatibility_records',
  'dimensions',
  'engine_configurations',
  'vehicle_configurations',
  'vehicle_slot_options',
  'vehicle_specifications',
];

const TABLES_WITH_SOURCE = [
  'compatibility_records',
  'dimensions',
  'engine_configurations',
  'vehicle_configurations',
  'vehicle_specifications',
];

async function scalar(db: DbClient, sql: string, values: unknown[] = []): Promise<number> {
  const result = await db.query(sql, values);
  const row = result.rows[0] ?? {};
  return Number(Object.values(row)[0] ?? 0);
}

async function expectZero(db: DbClient, name: string, sql: string): Promise<CheckResult> {
  const value = await scalar(db, sql);
  return { name, passed: value === 0, detail: `${value} row(s)` };
}

async function expectAtLeast(
  db: DbClient,
  name: string,
  sql: string,
  minimum: number,
  values: unknown[] = [],
): Promise<CheckResult> {
  const value = await scalar(db, sql, values);
  return { name, passed: value >= minimum, detail: `${value} (needs >= ${minimum})` };
}

async function checkManifestEntities(
  db: DbClient,
  entityType: string,
  table: string,
  key: 'manufacturers' | 'brands' | 'models',
): Promise<CheckResult> {
  const sql = `
    WITH manifest AS (
      SELECT changes FROM audit_logs WHERE action = 'ingestion.nhtsa.run'
      ORDER BY created_at DESC LIMIT 1
    ), created AS (
      SELECT jsonb_array_elements_text(changes -> 'created' -> '${key}')::uuid AS id,
             changes ->> 'run_id' AS run_id,
             changes ->> 'source_id' AS source_id
      FROM manifest
    )
    SELECT count(*)::int AS total,
           count(*) FILTER (WHERE t.id IS NULL)::int AS missing_row,
           count(*) FILTER (WHERE s.id IS NULL OR s.url IS NULL OR btrim(s.url) = '')::int AS bad_source,
           count(*) FILTER (WHERE p.entity_id IS NULL)::int AS missing_provenance
    FROM created c
    LEFT JOIN ${table} t ON t.id = c.id
    LEFT JOIN data_sources s ON s.id = c.source_id::uuid
    LEFT JOIN audit_logs p ON p.entity_id = c.id AND p.action = 'ingestion.nhtsa.upsert'
      AND p.changes ->> 'run_id' = c.run_id`;
  const row = (await db.query(sql)).rows[0] ?? {};
  const total = Number(row.total ?? 0);
  const missingRow = Number(row.missing_row ?? 0);
  const badSource = Number(row.bad_source ?? 0);
  const missingProvenance = Number(row.missing_provenance ?? 0);
  return {
    name: `every ingested ${entityType} the last run created exists, has provenance, and its source has a url`,
    passed: total > 0 && missingRow === 0 && badSource === 0 && missingProvenance === 0,
    detail: `${total} checked, ${missingRow} missing, ${badSource} without a usable source, ${missingProvenance} without provenance`,
  };
}

async function checkAppendOnly(db: DbClient): Promise<CheckResult> {
  const attempts: string[] = [];
  let passed = true;
  await db.query('BEGIN');
  try {
    await db.query(
      `INSERT INTO verification_audit (table_name, record_id, new_status, reviewer, reason)
       VALUES ('validate-data', gen_random_uuid(), 'in_review', 'validate-data', 'append-only probe')`,
    );
    for (const statement of [
      "UPDATE verification_audit SET reviewer = 'tampered' WHERE reviewer = 'validate-data'",
      "DELETE FROM verification_audit WHERE reviewer = 'validate-data'",
      'TRUNCATE verification_audit',
    ]) {
      await db.query('SAVEPOINT probe');
      try {
        await db.query(statement);
        passed = false;
        attempts.push(`${statement.split(' ')[0]}: allowed (wrong)`);
      } catch (error) {
        attempts.push(`${statement.split(' ')[0]}: refused`);
        void error;
      }
      await db.query('ROLLBACK TO SAVEPOINT probe');
    }
  } finally {
    await db.query('ROLLBACK');
  }
  return {
    name: 'verification_audit is still append-only (UPDATE, DELETE and TRUNCATE refused)',
    passed,
    detail: attempts.join(', '),
  };
}

export async function validate(db: DbClient): Promise<CheckResult[]> {
  const results: CheckResult[] = [];

  results.push(
    await expectZero(
      db,
      'no data_sources row has a NULL or empty url',
      "SELECT count(*)::int FROM data_sources WHERE url IS NULL OR btrim(url) = ''",
    ),
  );
  results.push({
    name: 'every registered source is a usable definition (url, licence and terms present)',
    passed: SOURCES.every(
      (s) => s.url.startsWith('https://') && s.license.length > 0 && s.terms.length > 0,
    ),
    detail: `${SOURCES.length} registered`,
  });

  results.push(await checkManifestEntities(db, 'manufacturer', 'manufacturers', 'manufacturers'));
  results.push(await checkManifestEntities(db, 'brand', 'brands', 'brands'));
  results.push(await checkManifestEntities(db, 'vehicle model', 'vehicle_models', 'models'));

  const unverifiedSql = TABLES_WITH_ATTRIBUTION.map(
    (table) =>
      `SELECT '${table}' AS t, count(*)::int AS n FROM ${table}
       WHERE verification_status = 'verified' AND (verified_by IS NULL OR verified_at IS NULL)`,
  ).join(' UNION ALL ');
  const unattributed = await db.query(
    `SELECT coalesce(sum(n), 0)::int AS total FROM (${unverifiedSql}) x`,
  );
  const unattributedTotal = Number((unattributed.rows[0] ?? {}).total ?? 0);
  results.push({
    name: 'no row is verified without a reviewer and a date (all seven tables)',
    passed: unattributedTotal === 0,
    detail: `${unattributedTotal} row(s)`,
  });

  const orphanSql = TABLES_WITH_ATTRIBUTION.map(
    (table) =>
      `(SELECT count(*)::int FROM ${table} t
        WHERE t.verified_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = t.verified_by))`,
  ).join(' + ');
  const orphans = await scalar(db, `SELECT ${orphanSql} AS total`);
  results.push({
    name: 'every verified_by names a real users row (never a free-text string)',
    passed: orphans === 0,
    detail: `${orphans} row(s)`,
  });

  for (const table of TABLES_WITH_SOURCE) {
    results.push(
      await expectZero(
        db,
        `no row in ${table} lacks a source_id`,
        `SELECT count(*)::int FROM ${table} WHERE source_id IS NULL`,
      ),
    );
  }

  results.push(await checkAppendOnly(db));

  results.push(
    await expectAtLeast(
      db,
      'at least 10 manufacturers',
      'SELECT count(*)::int FROM manufacturers',
      10,
    ),
  );
  results.push(
    await expectAtLeast(db, 'at least 10 brands', 'SELECT count(*)::int FROM brands', 10),
  );
  results.push(
    await expectAtLeast(
      db,
      'at least 100 vehicle models',
      'SELECT count(*)::int FROM vehicle_models',
      100,
    ),
  );
  for (const brand of TARGET_BRANDS) {
    results.push(
      await expectAtLeast(
        db,
        `brand ${brand.slug} has at least one model`,
        `SELECT count(*)::int FROM vehicle_models m JOIN brands b ON b.id = m.brand_id WHERE b.slug = $1`,
        1,
        [brand.slug],
      ),
    );
  }
  results.push(
    await expectZero(
      db,
      'no ingested model was published on its own (every model is still draft)',
      "SELECT count(*)::int FROM vehicle_models WHERE status <> 'draft'",
    ),
  );

  return results;
}

export async function main(): Promise<number> {
  const db = await openDb();
  try {
    const results = await validate(db);
    for (const result of results) {
      process.stdout.write(
        `${result.passed ? 'PASS' : 'FAIL'}  ${result.name} — ${result.detail}\n`,
      );
    }
    const failed = results.filter((result) => !result.passed);
    process.stdout.write(
      failed.length === 0
        ? `\nALL PASSED (${results.length}/${results.length} checks)\n`
        : `\n${failed.length} of ${results.length} checks FAILED\n`,
    );
    return failed.length === 0 ? 0 : 1;
  } finally {
    await db.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then(
    (code) => process.exit(code),
    (error: unknown) => {
      process.stderr.write(
        `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
      );
      process.exit(1);
    },
  );
}
