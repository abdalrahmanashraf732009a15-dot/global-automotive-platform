import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { CONSTRAINT_TESTS_EXPECTED } from './constraint-test-count.js';
import { migrate } from './migrate.js';
import { createScratchDb } from './scratch-db.js';

/**
 * Runs the constraint tests (packages/db/tests/constraint_tests.sql) on an empty
 * database built ONLY by the migrations. Fails unless exactly EXPECTED rows exist and
 * every one passed. One row per expect_reject / expect_accept / expect_reject_msg
 * call, plus the one row the partial-index test inserts directly: 99 calls + 1 = 100
 * rows in the SQL this number was counted from, and the CI database job prints the
 * count it actually got, so the number is checked by a run and not by hand. The job's
 * own name carries the same number (order 046 renamed it from 87 to 142); a rename is
 * the owner's call because the name is a required-check name.
 */
const EXPECTED = CONSTRAINT_TESTS_EXPECTED;
const db = await createScratchDb('gap_constraints');
/* Held outside the try so the teardown can close it. `db.drop()` runs
   `DROP DATABASE … WITH (FORCE)`, which terminates any connection still open — so a
   failure inside the SQL used to be replaced by "terminating connection due to
   administrator command", and the real error never reached the log. The client is
   closed before the drop, whatever happened. */
let client: pg.Client | null = null;
let failed = true;
try {
  const applied = await migrate(db.url, 'up');
  console.log(`migrations applied: ${applied.map((m) => m.name).join(', ')}`);
  const sql = readFileSync(
    fileURLToPath(new URL('../tests/constraint_tests.sql', import.meta.url)),
    'utf8',
  );
  client = new pg.Client({ connectionString: db.url });
  await client.connect();
  await client.query(sql);
  const { rows } = await client.query<{
    name: string;
    expected: string;
    passed: boolean;
    reason: string;
  }>('SELECT name, expected, passed, reason FROM test_results ORDER BY name');
  await client.end();
  client = null;
  const bad = rows.filter((r) => !r.passed);
  for (const r of bad) console.error(`FAIL ${r.name}: ${r.reason}`);
  // A guard that is removed makes its statement succeed, and expect_reject_msg then records
  // no row at all - so a shortfall is a failure with no named FAIL line. Name them here.
  const declared = [...sql.matchAll(/expect_(?:reject|reject_msg|accept)\('([^']+)'/g)].map(
    (m) => m[1],
  );
  const seen = new Set(rows.map((r) => r.name));
  const missing = declared.filter((n) => !seen.has(n));
  for (const n of missing)
    console.error(`MISSING (no row recorded, the statement was accepted): ${n}`);
  if (missing.length) console.error(`${missing.length} declared test(s) produced no result row`);
  console.log(
    `constraint tests: ${rows.length - bad.length}/${rows.length} passed (expected ${EXPECTED})`,
  );
  failed = bad.length > 0 || rows.length !== EXPECTED;
} finally {
  if (client) await client.end().catch(() => {});
  await db.drop();
}
process.exit(failed ? 1 : 0);
