/**
 * Data CI gate (order 007, WP8).
 *
 * Three invariants a schema alone cannot keep, checked against a database that
 * has every migration and the seed applied:
 *
 * 1. data_sources.url carries a value on every row. A source with no URL cannot
 *    be cited, so a row without one is an error, not a warning.
 * 2. No row claims 'verified' without saying who verified it and when, on the
 *    seven tables that carry a verification level.
 * 3. verification_audit is still append-only: UPDATE, DELETE and TRUNCATE are
 *    refused by the database itself, not merely avoided by the application.
 *
 * The third check needs a row to act on, and a freshly seeded database has none,
 * so it writes one probe row inside a transaction it always rolls back. Each
 * attempt runs in its own savepoint, so one refusal does not hide the next, and
 * nothing the probe writes survives the run.
 *
 * Exit code 0 and ALL PASSED when every check holds. Exit code 1 when any check
 * fails, when the database cannot be reached, or when DATABASE_URL is unset:
 * a gate that cannot run is not a gate that passed.
 */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

interface QueryResult<Row> {
  rows: Row[];
}

interface Client {
  connect(): Promise<void>;
  query<Row = Record<string, unknown>>(text: string, values?: unknown[]): Promise<QueryResult<Row>>;
  end(): Promise<void>;
}

type ClientConstructor = new (config: { connectionString: string }) => Client;

interface Check {
  name: string;
  /** What was measured, printed whether the check passes or fails. */
  lines: string[];
  /** Anything that makes the check fail; empty means it passed. */
  failures: string[];
}

/**
 * The seven tables that carry a verification level and, since 0010, the two
 * attribution columns as well. A fixed list, not a lookup: a new table has to be
 * added here on purpose, and the names below are never taken from input.
 */
const TABLES_WITH_VERIFICATION = [
  'engine_configurations',
  'vehicle_configurations',
  'dimensions',
  'vehicle_specifications',
  'compatibility_records',
  'asset_licenses',
  'vehicle_slot_options',
] as const;

/** PostgreSQL SQLSTATE raised by verification_audit_append_only(). */
const APPEND_ONLY_SQLSTATE = '42501';

const APPEND_ONLY_TRIGGERS = [
  'trg_verification_audit_no_truncate',
  'trg_verification_audit_no_update_or_delete',
];

/** Load `pg` from the workspace package that owns it, not from the repo root. */
function loadPgClient(): ClientConstructor {
  const candidates = [
    resolve(process.cwd(), 'packages/db/package.json'),
    resolve(__dirname, '../../packages/db/package.json'),
  ];
  const failures: string[] = [];
  for (const candidate of candidates) {
    try {
      const load = createRequire(candidate);
      return (load('pg') as { Client: ClientConstructor }).Client;
    } catch (error) {
      failures.push(`${candidate}: ${(error as Error).message}`);
    }
  }
  throw new Error(`cannot load pg from any workspace location (${failures.join('; ')})`);
}

async function checkDataSourceUrls(client: Client): Promise<Check> {
  const check: Check = { name: 'data_sources.url is never NULL or empty', lines: [], failures: [] };
  const totals = await client.query<{ total: number; bad: number; not_null: boolean }>(
    `SELECT count(*)::int AS total,
            (count(*) FILTER (WHERE url IS NULL OR btrim(url) = ''))::int AS bad,
            (SELECT attnotnull FROM pg_attribute
              WHERE attrelid = 'data_sources'::regclass AND attname = 'url') AS not_null
       FROM data_sources`,
  );
  const row = totals.rows[0];
  check.lines.push(
    `${row.total} source row(s), ${row.bad} with a NULL or empty url; the column is NOT NULL in the schema: ${row.not_null}`,
  );
  if (row.bad > 0) {
    const offenders = await client.query<{ id: string; name: string }>(
      `SELECT id::text AS id, name FROM data_sources
        WHERE url IS NULL OR btrim(url) = ''
        ORDER BY name LIMIT 10`,
    );
    for (const offender of offenders.rows) {
      check.failures.push(`data_sources ${offender.id} (${offender.name}) has no url`);
    }
  }
  return check;
}

async function checkVerifiedAttribution(client: Client): Promise<Check> {
  const check: Check = {
    name: 'no row is verified without verified_by and verified_at',
    lines: [],
    failures: [],
  };
  for (const table of TABLES_WITH_VERIFICATION) {
    const counts = await client.query<{ total: number; verified: number; unattributed: number }>(
      `SELECT count(*)::int AS total,
              (count(*) FILTER (WHERE verification_status = 'verified'))::int AS verified,
              (count(*) FILTER (WHERE verification_status = 'verified'
                                  AND (verified_by IS NULL OR verified_at IS NULL)))::int AS unattributed
         FROM ${table}`,
    );
    const row = counts.rows[0];
    check.lines.push(
      `${table}: ${row.total} row(s), ${row.verified} verified, ${row.unattributed} verified without attribution`,
    );
    if (row.unattributed > 0) {
      const offenders = await client.query<{ id: string }>(
        `SELECT id::text AS id FROM ${table}
          WHERE verification_status = 'verified'
            AND (verified_by IS NULL OR verified_at IS NULL)
          ORDER BY id LIMIT 10`,
      );
      for (const offender of offenders.rows) {
        check.failures.push(`${table} ${offender.id} is verified with no verified_by/verified_at`);
      }
    }
  }
  return check;
}

async function checkAppendOnlyAudit(client: Client): Promise<Check> {
  const check: Check = {
    name: 'verification_audit refuses UPDATE, DELETE and TRUNCATE',
    lines: [],
    failures: [],
  };

  const triggers = await client.query<{ tgname: string; tgenabled: string }>(
    `SELECT tgname, tgenabled FROM pg_trigger
      WHERE tgrelid = 'verification_audit'::regclass AND NOT tgisinternal
      ORDER BY tgname`,
  );
  const present = triggers.rows.map((row) => `${row.tgname} (${row.tgenabled})`);
  check.lines.push(`protection triggers: ${present.join(', ') || 'none'}`);
  for (const expected of APPEND_ONLY_TRIGGERS) {
    const found = triggers.rows.find((row) => row.tgname === expected);
    if (!found) {
      check.failures.push(`trigger ${expected} is missing from verification_audit`);
    } else if (found.tgenabled !== 'O') {
      check.failures.push(
        `trigger ${expected} is present but not enabled (tgenabled=${found.tgenabled})`,
      );
    }
  }

  // Each statement carries its own parameters: the probe row id for the two
  // row-level attempts, none for TRUNCATE, which is statement-level.
  const attempts = [
    {
      label: 'UPDATE',
      statement: (probeId: string) => ({
        sql: "UPDATE verification_audit SET reason = 'append-only probe' WHERE id = $1",
        values: [probeId],
      }),
    },
    {
      label: 'DELETE',
      statement: (probeId: string) => ({
        sql: 'DELETE FROM verification_audit WHERE id = $1',
        values: [probeId],
      }),
    },
    {
      label: 'TRUNCATE',
      statement: () => ({ sql: 'TRUNCATE verification_audit', values: [] }),
    },
  ];

  await client.query('BEGIN');
  try {
    const probe = await client.query<{ id: string }>(
      `INSERT INTO verification_audit (table_name, record_id, new_status, reviewer, reason)
       VALUES ('ci_append_only_probe', gen_random_uuid(), 'unverified', 'system:ci',
               'WP8 data CI append-only probe; the transaction is rolled back')
       RETURNING id::text AS id`,
    );
    const probeId = probe.rows[0].id;
    check.lines.push('wrote one probe row inside a transaction that is rolled back');

    for (const attempt of attempts) {
      const { sql, values } = attempt.statement(probeId);
      await client.query('SAVEPOINT probe_attempt');
      try {
        await client.query(sql, values);
        await client.query('ROLLBACK TO SAVEPOINT probe_attempt');
        check.failures.push(
          `${attempt.label} was accepted on verification_audit: it is not append-only`,
        );
      } catch (error) {
        const failure = error as { code?: string; message?: string };
        await client.query('ROLLBACK TO SAVEPOINT probe_attempt');
        const refusedByTrigger =
          failure.code === APPEND_ONLY_SQLSTATE && (failure.message ?? '').includes('append-only');
        if (refusedByTrigger) {
          check.lines.push(`${attempt.label} refused by the database (SQLSTATE ${failure.code})`);
        } else {
          check.failures.push(
            `${attempt.label} was refused, but not by the append-only trigger: ${failure.code ?? 'no SQLSTATE'} ${failure.message ?? ''}`,
          );
        }
      }
    }
  } finally {
    await client.query('ROLLBACK');
  }
  return check;
}

function printCheck(check: Check): void {
  const status = check.failures.length === 0 ? 'ok  ' : 'FAIL';
  console.log(`[${status}] ${check.name}`);
  for (const line of check.lines) {
    console.log(`         ${line}`);
  }
  for (const failure of check.failures) {
    console.log(`         ERROR ${failure}`);
  }
}

async function main(): Promise<number> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('DATABASE_URL is not set: the gate needs a migrated, seeded database');
    return 1;
  }

  const ClientCtor = loadPgClient();
  const client = new ClientCtor({ connectionString });
  await client.connect();
  let checks: Check[];
  try {
    checks = [
      await checkDataSourceUrls(client),
      await checkVerifiedAttribution(client),
      await checkAppendOnlyAudit(client),
    ];
  } finally {
    await client.end();
  }

  console.log('data CI gate: invariants the schema cannot keep on its own');
  console.log('');
  for (const check of checks) {
    printCheck(check);
  }

  const failures = checks.reduce((total, check) => total + check.failures.length, 0);
  console.log('');
  if (failures > 0) {
    console.log(`FAILED: ${failures} error(s) across ${checks.length} check(s)`);
    return 1;
  }
  console.log(`ALL PASSED (${checks.length} checks)`);
  return 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(`the gate could not run: ${(error as Error).message}`);
    process.exitCode = 1;
  });
