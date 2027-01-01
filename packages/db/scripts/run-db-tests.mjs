/**
 * Run every packages/db/tests/*.test.mjs suite, each on its own fresh
 * throwaway database.
 *
 * The suites refuse anything but a local `gap_test_*` database with
 * VISION_TEST_DB=synthetic-local-only — they truncate importer tables, and
 * the engine suite imports the whole snapshot and leaves it behind — so
 * pointing `node --test` at the CI service database (gap_dev) can only fail
 * their guards, and sharing one database between files would let one file's
 * rows break the next file's empty-database assertions. This runner is the
 * wiring those guards assume:
 *
 *   for each test file: CREATE DATABASE gap_test_<file>_<suffix>, migrate it
 *   with the same `migrate:up` CI deploys with, run the file against it with
 *   VISION_TEST_DB=synthetic-local-only, then DROP it — pass or fail.
 *
 * DATABASE_URL is the admin connection (in CI, the postgres service's
 * gap_dev): it is only ever used to create and drop `gap_test_*` databases,
 * never handed to a test. The host must be local, the same rule the suites
 * enforce, because this script drops databases.
 *
 *   DATABASE_URL=postgresql://gap:…@localhost:5432/gap_dev \
 *     node packages/db/scripts/run-db-tests.mjs [test-file …]
 *
 * With no arguments it runs every *.test.mjs in packages/db/tests, in name
 * order; arguments run just those files. Every file runs even when an
 * earlier one fails, and the exit code is non-zero if any file's migration
 * or test run failed.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const TESTS_DIR = join(ROOT, 'packages/db/tests');

const adminUrl = process.env.DATABASE_URL;
if (!adminUrl) {
  console.error('DATABASE_URL is required (the admin connection, e.g. the CI gap_dev service)');
  process.exit(1);
}
const parsed = new URL(adminUrl);
if (!['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname)) {
  console.error(
    `REFUSED: this runner creates and drops gap_test_* databases; it runs only against a local PostgreSQL, got host=${parsed.hostname}`,
  );
  process.exit(2);
}

const files = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(TESTS_DIR)
      .filter((file) => file.endsWith('.test.mjs'))
      .sort()
      .map((file) => join(TESTS_DIR, file));
if (!files.length) {
  console.error(`no *.test.mjs files found in ${TESTS_DIR}`);
  process.exit(1);
}

/** A fresh gap_test_* name per file, inside the suites' guard pattern. */
function testDatabaseName(file) {
  const stem = basename(file)
    .replace(/\.test\.mjs$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  const suffix = `${process.pid.toString(36)}${Math.random().toString(16).slice(2, 8)}`;
  const name = `gap_test_${stem}_${suffix}`.slice(0, 63);
  if (!/^gap_test_[a-z0-9_]+$/.test(name)) throw new Error(`bad test database name: ${name}`);
  return name;
}

function run(command, args, env) {
  const result = spawnSync(command, args, { cwd: ROOT, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

const admin = new pg.Client({ connectionString: adminUrl });
const failures = [];
try {
  await admin.connect();
  for (const file of files) {
    const name = testDatabaseName(file);
    const url = new URL(adminUrl);
    url.pathname = `/${name}`;
    console.log(`\n=== ${basename(file)} on fresh ${name} ===`);
    try {
      await admin.query(`CREATE DATABASE "${name}"`);
      /* The same command @gap/db's migrate:up runs, invoked directly:
         going through pnpm made this runner fail wherever pnpm is not on
         PATH, although the migration binary is a @gap/db dependency. */
      const migrateStatus = run(
        join(ROOT, 'packages/db/node_modules/.bin/node-pg-migrate'),
        [
          'up',
          '-m',
          join(ROOT, 'packages/db/migrations'),
          '--migration-file-language',
          'sql',
          '--check-order',
          'false',
        ],
        {
          ...process.env,
          DATABASE_URL: url.toString(),
        },
      );
      if (migrateStatus !== 0) {
        failures.push(`${basename(file)} (migration exited ${migrateStatus})`);
        continue;
      }
      /* --import tsx, as ingest-model-identity's header documents: that
         suite imports the TypeScript ingestion path, whose .js specifiers
         plain node cannot resolve to their .ts files. */
      const testStatus = run(process.execPath, ['--import', 'tsx', '--test', file], {
        ...process.env,
        DATABASE_URL: url.toString(),
        VISION_TEST_DB: 'synthetic-local-only',
      });
      if (testStatus !== 0) failures.push(`${basename(file)} (tests exited ${testStatus})`);
    } catch (error) {
      failures.push(`${basename(file)} (${error.message})`);
    } finally {
      await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    }
  }
} finally {
  await admin.end().catch(() => {});
}

if (failures.length) {
  console.error(`\ndb test files failed:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`\nall ${files.length} db test file(s) passed, each on its own gap_test_* database`);
