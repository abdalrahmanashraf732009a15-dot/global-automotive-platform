import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import pg from 'pg';
import { CONSTRAINT_TESTS_EXPECTED } from './constraint-test-count.js';
import { migrate } from './migrate.js';
import { createScratchDb } from './scratch-db.js';
import { CONSTRAINT_TESTS_EXPECTED } from './constraint-test-count.js';

/**
 * Mutation proof for the Stage 04 guards. For each trigger below: build an EMPTY database
 * from the migrations only, disable that one trigger, run the whole constraint suite, and
 * require that at least one named test fails or goes missing. Then run the suite on a fresh
 * clean database with every trigger enabled and require every test to pass (the restore).
 * Exits 1 if any guard can be removed without a test noticing.
 */
const EXPECTED = CONSTRAINT_TESTS_EXPECTED;
const GUARDS = [
  'trg_assets_3d_publishable',
  'trg_vehicle_3d_models_publishable',
  'trg_saved_builds_model_generation',
  'trg_vehicle_slot_options_fitment',
  'trg_compat_record_stays_offered',
];
const sql = readFileSync(
  fileURLToPath(new URL('../tests/constraint_tests.sql', import.meta.url)),
  'utf8',
);
const declared = [...sql.matchAll(/expect_(?:reject|reject_msg|accept)\('([^']+)'/g)].map(
  (m) => m[1],
);

async function run(disable: string | null) {
  const db = await createScratchDb('gap_mutation');
  try {
    await migrate(db.url, 'up');
    const client = new pg.Client({ connectionString: db.url });
    await client.connect();
    if (disable) {
      const t = await client.query<{ rel: string }>(
        `SELECT c.relname AS rel FROM pg_trigger g JOIN pg_class c ON c.oid=g.tgrelid WHERE g.tgname=$1`,
        [disable],
      );
      if (t.rows.length !== 1) throw new Error(`trigger ${disable} not found exactly once`);
      await client.query(`ALTER TABLE ${t.rows[0].rel} DISABLE TRIGGER ${disable}`);
    }
    let error = '';
    try {
      await client.query(sql);
    } catch (e) {
      error = (e as Error).message;
    }
    let rows: { name: string; passed: boolean }[] = [];
    try {
      rows = (await client.query('SELECT name, passed FROM test_results')).rows;
    } catch {
      /* suite aborted before the table existed */
    }
    await client.end();
    const failed = rows.filter((r) => !r.passed).map((r) => r.name);
    const seen = new Set(rows.map((r) => r.name));
    const missing = declared.filter((n) => !seen.has(n));
    return { rows: rows.length, passed: rows.length - failed.length, failed, missing, error };
  } finally {
    await db.drop();
  }
}

const git = (a: string) => execSync(`git ${a}`, { encoding: 'utf8' }).trim();
console.log(
  `MEASURED COMMIT: ${git('rev-parse HEAD')} (${git('status --porcelain -- packages/db').length ? 'packages/db has uncommitted changes' : 'packages/db clean at that commit'})`,
);
console.log(
  'NOT MUTATED: the 0001 baseline guards (trg_vcfg_level_guard, trg_license_revocation_guard and the rest). Only the five triggers from migrations 0004 and 0005 are disabled below.\n',
);
let bad = false;
const base = await run(null);
console.log(
  `BASELINE (all triggers enabled): ${base.passed}/${base.rows} passed (expected ${EXPECTED})`,
);
if (base.failed.length || base.missing.length || base.rows !== EXPECTED || base.error) bad = true;
for (const g of GUARDS) {
  const r = await run(g);
  const names = [...r.failed.map((n) => `FAIL ${n}`), ...r.missing.map((n) => `MISSING ${n}`)];
  console.log(
    `\nMUTATION ${g} disabled: ${r.passed}/${r.rows} passed${r.error ? `, suite error: ${r.error}` : ''}`,
  );
  for (const n of names) console.log(`  ${n}`);
  if (!names.length && !r.error) {
    console.log(`  SURVIVED: no test noticed ${g} was disabled`);
    bad = true;
  }
}
const restored = await run(null);
console.log(
  `\nRESTORED (fresh clean database, all triggers enabled): ${restored.passed}/${restored.rows} passed (expected ${EXPECTED})`,
);
if (restored.failed.length || restored.missing.length || restored.rows !== EXPECTED) bad = true;
console.log(
  bad
    ? '\nRESULT: FAIL'
    : '\nRESULT: every disabled guard was caught, baseline and restore are 100 percent',
);
process.exit(bad ? 1 : 0);
