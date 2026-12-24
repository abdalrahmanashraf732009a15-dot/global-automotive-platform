import { createHash } from 'node:crypto';
import pg from 'pg';
import { migrate } from './migrate.js';
import { createScratchDb } from './scratch-db.js';

/** Hash of every table, column, constraint, index, trigger, function body and enum in public. */
async function fingerprint(client: pg.Client): Promise<{ hash: string; tables: number }> {
  const parts: string[] = [];
  const q = async (label: string, sql: string) => {
    const { rows } = await client.query<{ v: string }>(sql);
    parts.push(label, ...rows.map((r) => r.v));
  };
  await q(
    'tables',
    `SELECT table_name AS v FROM information_schema.tables WHERE table_schema='public' AND table_name <> 'pgmigrations' ORDER BY 1`,
  );
  await q(
    'columns',
    `SELECT table_name||'.'||column_name||':'||data_type||':'||is_nullable||':'||coalesce(column_default,'') AS v FROM information_schema.columns WHERE table_schema='public' AND table_name <> 'pgmigrations' ORDER BY 1`,
  );
  await q(
    'constraints',
    `SELECT conrelid::regclass||'.'||conname||':'||pg_get_constraintdef(oid) AS v FROM pg_constraint WHERE connamespace='public'::regnamespace AND conrelid::regclass::text <> 'pgmigrations' ORDER BY 1`,
  );
  await q(
    'indexes',
    `SELECT indexdef AS v FROM pg_indexes WHERE schemaname='public' AND tablename <> 'pgmigrations' ORDER BY 1`,
  );
  await q(
    'triggers',
    `SELECT pg_get_triggerdef(oid) AS v FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1`,
  );
  await q(
    'functions',
    /* Ordered by name and then by argument types: an extension can ship two
       functions under one name (unaccent has unaccent(text) and
       unaccent(regdictionary, text)), and ordering by name alone leaves the two
       in whatever order the catalogue happens to return, so the fingerprint of
       the same schema differed between a fresh up and an up after a down. */
    `SELECT pg_get_functiondef(p.oid) AS v FROM pg_proc p WHERE pronamespace='public'::regnamespace ORDER BY proname, pg_get_function_identity_arguments(p.oid)`,
  );
  await q(
    'enums',
    `SELECT t.typname||':'||string_agg(e.enumlabel, ',' ORDER BY e.enumsortorder) AS v FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid GROUP BY t.typname ORDER BY 1`,
  );
  await q('views', `SELECT viewname AS v FROM pg_views WHERE schemaname='public' ORDER BY 1`);
  const tables = parts.indexOf('columns') - parts.indexOf('tables') - 1;
  return { hash: createHash('sha256').update(parts.join('\n')).digest('hex'), tables };
}

const db = await createScratchDb('gap_rollback');
let ok = false;
try {
  await migrate(db.url, 'up');
  const c = new pg.Client({ connectionString: db.url });
  await c.connect();
  const first = await fingerprint(c);
  console.log(`1. migrate up:   ${first.tables} tables, fingerprint ${first.hash.slice(0, 16)}`);

  await migrate(db.url, 'down');
  const afterDown = await fingerprint(c);
  console.log(`2. migrate down: ${afterDown.tables} tables left (expect 0)`);

  await migrate(db.url, 'up');
  const second = await fingerprint(c);
  console.log(`3. migrate up:   ${second.tables} tables, fingerprint ${second.hash.slice(0, 16)}`);

  const lv = await c.query('SELECT count(*)::int AS n FROM content_levels');
  const roles = await c.query('SELECT count(*)::int AS n FROM roles');
  console.log(
    `4. reference data restored: content_levels=${lv.rows[0].n} (expect 5), roles=${roles.rows[0].n} (expect 3)`,
  );
  await c.end();

  ok =
    afterDown.tables === 0 &&
    first.hash === second.hash &&
    lv.rows[0].n === 5 &&
    roles.rows[0].n === 3;
  console.log(
    ok ? 'ROLLBACK TEST PASSED: up, down, up gives an identical schema' : 'ROLLBACK TEST FAILED',
  );
} finally {
  await db.drop();
}
process.exit(ok ? 0 : 1);
