import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate } from './migrate.js';
import { createScratchDb } from './scratch-db.js';

/**
 * Runs the 76 constraint tests (packages/db/tests/constraint_tests.sql) on an empty
 * database built ONLY by the migrations. Fails unless exactly 76 rows exist and
 * every one passed. 75 of them come from expect_reject / expect_accept /
 * expect_reject_msg calls; the partial-index test inserts its own row directly.
 */
const EXPECTED = 76;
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
  console.log(
    `constraint tests: ${rows.length - bad.length}/${rows.length} passed (expected ${EXPECTED})`,
  );
  failed = bad.length > 0 || rows.length !== EXPECTED;
} finally {
  await db.drop();
}
process.exit(failed ? 1 : 0);
