/**
 * pnpm db:types: generate packages/db/src/generated/db-types.ts from the REAL migrated schema.
 *
 * Steps: create a throwaway database on the server DATABASE_URL points at
 * (default: the docker-compose local Postgres), run every migration into it,
 * run kysely-codegen, format with prettier so a CI regeneration is
 * byte-identical to the committed file, print the live table/view count,
 * drop the throwaway database. Deterministic: same schema, same file.
 */
import { execFileSync } from 'node:child_process';
import { Client } from 'pg';

const BASE =
  process.env.DATABASE_URL ?? 'postgresql://gap:localdev_throwaway_7b3e91@localhost:5432/gap_dev';
const SCRATCH = 'gap_dbtypes_scratch';

function urlFor(db: string): string {
  const u = new URL(BASE);
  u.pathname = `/${db}`;
  return u.toString();
}

async function main(): Promise<void> {
  const admin = new Client({ connectionString: BASE });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${SCRATCH} (FORCE)`).catch(async () => {
    await admin.query(`DROP DATABASE IF EXISTS ${SCRATCH}`);
  });
  await admin.query(`CREATE DATABASE ${SCRATCH}`);
  await admin.end();

  const scratchUrl = urlFor(SCRATCH);
  const env = { ...process.env, DATABASE_URL: scratchUrl };
  execFileSync(
    'pnpm',
    [
      'exec',
      'node-pg-migrate',
      'up',
      '-m',
      'migrations',
      '--migration-file-language',
      'sql',
      '--check-order',
      'false',
    ],
    { env, stdio: 'inherit' },
  );
  execFileSync('pnpm', ['exec', 'kysely-codegen', '--out-file', 'src/generated/db-types.ts'], {
    env,
    stdio: 'inherit',
  });
  // Format the generated file so the committed copy and a CI regeneration are
  // byte-identical (raw generator output uses double quotes; prettier single).
  execFileSync('pnpm', ['exec', 'prettier', '--write', 'src/generated/db-types.ts'], {
    env,
    stdio: 'inherit',
  });

  const check = new Client({ connectionString: scratchUrl });
  await check.connect();
  const t = await check.query(
    "SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public' AND tablename <> 'pgmigrations'",
  );
  const v = await check.query(
    "SELECT count(*)::int AS n FROM information_schema.views WHERE table_schema='public'",
  );
  console.log(`live schema: ${t.rows[0].n} tables (pgmigrations excluded) + ${v.rows[0].n} views`);
  await check.end();

  const admin2 = new Client({ connectionString: BASE });
  await admin2.connect();
  await admin2.query(`DROP DATABASE ${SCRATCH} (FORCE)`).catch(async () => {
    await admin2.query(`DROP DATABASE ${SCRATCH}`);
  });
  await admin2.end();
  console.log('throwaway database dropped; wrote src/generated/db-types.ts');
}

void main();
