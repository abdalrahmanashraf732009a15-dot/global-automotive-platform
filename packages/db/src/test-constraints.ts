import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate } from './migrate.js';
import { createScratchDb } from './scratch-db.js';

/**
 * Runs the 85 constraint tests (packages/db/tests/constraint_tests.sql) on an empty
 * database built ONLY by the migrations. Fails unless exactly 76 rows exist and
 * every one passed. 75 of them come from expect_reject / expect_accept /
 * expect_reject_msg calls; the partial-index test inserts its own row directly.
 */
const EXPECTED = 85;
const db = await createScratchDb('gap_constraints');
let failed = true;
try {
  const applied = await migrate(db.url, 'up');
  console.log(`migrations applied: ${applied.map((m) => m.name).join(', ')}`);
  const sql = readFileSync(
    fileURLToPath(new URL('../tests/constraint_tests.sql', import.meta.url)),
    'utf8',
  );
  const client = new pg.Client({ connectionString: db.url });
  await client.connect();
  await client.query(sql);
  const { rows } = await client.query<{
    name: string;
    expected: string;
    passed: boolean;
    reason: string;
  }>('SELECT name, expected, passed, reason FROM test_results ORDER BY name');
  await client.end();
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
  await db.drop();
}
process.exit(failed ? 1 : 0);
