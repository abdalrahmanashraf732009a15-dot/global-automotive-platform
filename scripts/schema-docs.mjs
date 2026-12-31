/* Regenerate the schema documents from the migration chain itself.
 *
 * Applies every file in packages/db/migrations (up section only, filename
 * order, no seed) to PGlite — PostgreSQL compiled to WASM, the same engine
 * scripts/dev-db.mjs uses — then reads the catalogue back out and writes:
 *
 *   docs/architecture/data-dictionary.md
 *   docs/architecture/schema-diagram.md
 *
 * This is a file-chain measurement. It is not a production reading, and it
 * does not prove what level production has applied; the migration register
 * (docs/migrations-numbering.md) stays the record for that. What it does
 * prove is that these two documents describe the chain as committed, which
 * is why `--check` exists: CI fails when a migration lands without the
 * documents being regenerated.
 *
 *   node scripts/schema-docs.mjs           rewrite both documents
 *   node scripts/schema-docs.mjs --check   fail if either document differs
 */
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as prettier from 'prettier';

const ROOT = process.cwd();
const MIGRATIONS = join(ROOT, 'packages/db/migrations');
const DICTIONARY = join(ROOT, 'docs/architecture/data-dictionary.md');
const DIAGRAM = join(ROOT, 'docs/architecture/schema-diagram.md');
const checkOnly = process.argv.includes('--check');

const files = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const head = files[files.length - 1];

const db = await PGlite.create({ extensions: { pg_trgm, unaccent } });
for (const f of files) {
  const sql = readFileSync(join(MIGRATIONS, f), 'utf8');
  const cut = sql.indexOf('-- Down Migration');
  await db.exec(cut === -1 ? sql : sql.slice(0, cut));
}

const q = async (sql) => (await db.query(sql)).rows;

const tables = await q(`
  SELECT n.nspname AS schema, c.relname AS name,
         obj_description(c.oid) AS comment
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('pg_catalog','information_schema')
  ORDER BY n.nspname, c.relname`);

const columns = await q(`
  SELECT n.nspname AS schema, c.relname AS table_name, a.attnum AS pos,
         a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type,
         a.attnotnull AS not_null,
         pg_get_expr(d.adbin, d.adrelid) AS default_expr,
         col_description(c.oid, a.attnum) AS comment
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
  LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
  WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('pg_catalog','information_schema')
  ORDER BY n.nspname, c.relname, a.attnum`);

const constraints = await q(`
  SELECT n.nspname AS schema, c.relname AS table_name, con.conname AS name,
         con.contype AS type, pg_get_constraintdef(con.oid) AS definition,
         con.condeferrable AS deferrable,
         (SELECT string_agg(a.attname, ', ' ORDER BY k.ord)
          FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
          JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum) AS cols,
         rn.nspname AS ref_schema, rc.relname AS ref_table,
         (SELECT string_agg(a.attname, ', ' ORDER BY k.ord)
          FROM unnest(con.confkey) WITH ORDINALITY AS k(attnum, ord)
          JOIN pg_attribute a ON a.attrelid = rc.oid AND a.attnum = k.attnum) AS ref_cols,
         con.confdeltype AS on_delete, con.confupdtype AS on_update
  FROM pg_constraint con
  JOIN pg_class c ON c.oid = con.conrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  LEFT JOIN pg_class rc ON rc.oid = con.confrelid
  LEFT JOIN pg_namespace rn ON rn.oid = rc.relnamespace
  WHERE n.nspname NOT IN ('pg_catalog','information_schema')
  ORDER BY n.nspname, c.relname, con.contype, con.conname`);

const indexes = await q(`
  SELECT schemaname AS schema, tablename AS table_name, indexname AS name,
         indexdef AS definition
  FROM pg_indexes
  WHERE schemaname NOT IN ('pg_catalog','information_schema')
  ORDER BY schemaname, tablename, indexname`);

const triggers = await q(`
  SELECT n.nspname AS schema, c.relname AS table_name, t.tgname AS name,
         pg_get_triggerdef(t.oid) AS definition
  FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE NOT t.tgisinternal
    AND n.nspname NOT IN ('pg_catalog','information_schema')
  ORDER BY n.nspname, c.relname, t.tgname`);

const enums = await q(`
  SELECT n.nspname AS schema, t.typname AS name,
         (SELECT string_agg(e.enumlabel, ', ' ORDER BY e.enumsortorder)
          FROM pg_enum e WHERE e.enumtypid = t.oid) AS values,
         (SELECT string_agg(DISTINCT c.relname || '.' || a.attname, ', ')
          FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
          JOIN pg_namespace cn ON cn.oid = c.relnamespace
          WHERE a.atttypid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
            AND c.relkind IN ('r','p')
            AND cn.nspname NOT IN ('pg_catalog','information_schema')) AS used_by
  FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE t.typtype = 'e' AND n.nspname NOT IN ('pg_catalog','information_schema')
  ORDER BY n.nspname, t.typname`);

const views = await q(`
  SELECT schemaname AS schema, viewname AS name FROM pg_views
  WHERE schemaname NOT IN ('pg_catalog','information_schema')
  ORDER BY schemaname, viewname`);

const [counts] = await q(`
  SELECT
    (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE c.relkind IN ('r','p') AND n.nspname = 'public') AS public_tables,
    (SELECT count(*) FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE con.contype = 'f' AND n.nspname = 'public') AS public_fks,
    (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname IN ('public','vdv_internal')
       AND NOT EXISTS (SELECT 1 FROM pg_depend d
                       WHERE d.objid = p.oid AND d.deptype = 'e')) AS functions`);

await db.close();

const esc = (s) =>
  String(s ?? '')
    .replaceAll('|', '\\|')
    .replaceAll('\n', ' ');
const code = (s) => (s ? `\`${esc(s)}\`` : '');
const FK_ACTION = {
  a: 'NO ACTION',
  r: 'RESTRICT',
  c: 'CASCADE',
  n: 'SET NULL',
  d: 'SET DEFAULT',
};
const CON_TYPE = {
  p: 'PRIMARY KEY',
  u: 'UNIQUE',
  c: 'CHECK',
  x: 'EXCLUSION',
  f: 'FOREIGN KEY',
};
const byTable = (rows) => {
  const map = new Map();
  for (const r of rows) {
    const key = `${r.schema}.${r.table_name}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r);
  }
  return map;
};
const colsBy = byTable(columns);
const consBy = byTable(constraints);
const idxBy = byTable(indexes);
const trgBy = byTable(triggers);
const fks = constraints.filter((c) => c.type === 'f');

const sourceNote = [
  `Generated by \`node scripts/schema-docs.mjs\` from the migration chain as`,
  `committed: ${files.length} files, \`0001\` to \`${head.slice(0, 4)}\`, applied in filename`,
  `order (up sections only, no seed) to PGlite, PostgreSQL compiled to WASM,`,
  `and read back out of the catalogue. This is a file-chain measurement, not`,
  `a production reading: it does not prove what level production has applied`,
  `(see the [migration register](../migrations-numbering.md)). CI runs`,
  `\`node scripts/schema-docs.mjs --check\`, so a migration that lands without`,
  `regenerating this file fails there instead of leaving it stale.`,
].join('\n');

let dict = `# Data dictionary — the VISION Postgres schema

${sourceNote}

## Rights, and where they are written down

This file describes the schema. It does not decide what the project is allowed to do with a company's
data, pictures or models: \`asset_licenses\` holds the licence rows, and the policy is in two documents —
[company-licensing.md](company-licensing.md) for the four rights classes and what each one needs, and
[company-rights-status.md](company-rights-status.md) for the five states the company registry records
and the one decided case.

## Counts

| Object | Count |
| --- | ---: |
| Tables in \`public\` | ${counts.public_tables} |
| Tables in all project schemas | ${tables.length} |
| Foreign keys in \`public\` | ${counts.public_fks} |
| Foreign keys in all project schemas | ${fks.length} |
| Columns | ${columns.length} |
| Indexes (including primary-key and unique) | ${indexes.length} |
| Non-FK constraints | ${constraints.length - fks.length} |
| Triggers (non-internal) | ${triggers.length} |
| Project functions in \`public\` + \`vdv_internal\` | ${counts.functions} |
| Enum types | ${enums.length} |
| Views | ${views.length} |

Views: ${views.map((v) => `\`${v.schema}.${v.name}\``).join(', ') || 'none'}.

## Enum types

| Type | Values (in order) | Used by |
| --- | --- | --- |
${enums
  .map(
    (e) =>
      `| \`${e.schema === 'public' ? e.name : `${e.schema}.${e.name}`}\` | ${e.values
        .split(', ')
        .map((v) => `\`${v}\``)
        .join(', ')} | ${esc(e.used_by ?? '')} |`,
  )
  .join('\n')}

## The tables

One section per table, alphabetical within schema. Column order is the physical
order. \`Null\` is \`NOT NULL\` or \`NULL\`; the default is shown as the server prints
it. A blank note means the column carries no comment.
`;

for (const t of tables) {
  const key = `${t.schema}.${t.name}`;
  const label = t.schema === 'public' ? t.name : key;
  dict += `\n### \`${label}\`\n`;
  if (t.comment) dict += `\n${t.comment}\n`;
  dict += `
| # | Column | Type | Null | Default | Notes |
| ---: | --- | --- | --- | --- | --- |
${(colsBy.get(key) ?? [])
  .map(
    (c) =>
      `| ${c.pos} | \`${c.name}\` | ${esc(c.type)} | ${c.not_null ? 'NOT NULL' : 'NULL'} | ${code(c.default_expr)} | ${esc(c.comment ?? '')} |`,
  )
  .join('\n')}
`;
  const cons = (consBy.get(key) ?? []).filter((c) => c.type !== 'f');
  if (cons.length) {
    dict += `\nConstraints:\n\n${cons
      .map((c) => `- \`${c.name}\` (${CON_TYPE[c.type]}) — \`${esc(c.definition)}\``)
      .join('\n')}\n`;
  }
  const tableFks = (consBy.get(key) ?? []).filter((c) => c.type === 'f');
  if (tableFks.length) {
    dict += `
Foreign keys:

| Constraint | Columns | References | On delete | On update | Deferrable |
| --- | --- | --- | --- | --- | --- |
${tableFks
  .map(
    (c) =>
      `| \`${c.name}\` | \`${c.cols}\` | \`${c.ref_schema === 'public' ? c.ref_table : `${c.ref_schema}.${c.ref_table}`}\`(${c.ref_cols}) | ${FK_ACTION[c.on_delete]} | ${FK_ACTION[c.on_update]} | ${c.deferrable ? 'yes' : 'no'} |`,
  )
  .join('\n')}
`;
  }
  const idx = idxBy.get(key) ?? [];
  if (idx.length) {
    dict += `
Indexes:

| Index | Definition |
| --- | --- |
${idx.map((i) => `| \`${i.name}\` | \`${esc(i.definition)}\` |`).join('\n')}
`;
  }
  const trg = trgBy.get(key) ?? [];
  if (trg.length) {
    dict += `\nTriggers:\n\n${trg
      .map((t2) => `- \`${t2.name}\` — \`${esc(t2.definition)}\``)
      .join('\n')}\n`;
  }
}

/* Diagram: connected components over foreign keys, one erDiagram each.
   Cardinality is read from the constraint: ||--o| when the FK columns are
   unique on their own (a unique constraint or unique index on exactly
   those columns), ||--o{ otherwise. */
const uniqueCols = new Map();
for (const c of constraints) {
  if (c.type === 'u' || c.type === 'p') {
    const key = `${c.schema}.${c.table_name}`;
    if (!uniqueCols.has(key)) uniqueCols.set(key, new Set());
    uniqueCols.get(key).add(c.cols);
  }
}
for (const i of indexes) {
  const m = i.definition.match(/^CREATE UNIQUE INDEX .* USING \w+ \(([^)]+)\)/);
  if (m) {
    const key = `${i.schema}.${i.table_name}`;
    if (!uniqueCols.has(key)) uniqueCols.set(key, new Set());
    uniqueCols.get(key).add(m[1].replaceAll('"', ''));
  }
}

const parent = new Map(tables.map((t) => [`${t.schema}.${t.name}`, `${t.schema}.${t.name}`]));
const find = (x) => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x))), parent.get(x)));
for (const c of fks) {
  const a = find(`${c.schema}.${c.table_name}`);
  const b = find(`${c.ref_schema}.${c.ref_table}`);
  if (a !== b) parent.set(a, b);
}
const components = new Map();
for (const t of tables) {
  const root = find(`${t.schema}.${t.name}`);
  if (!components.has(root)) components.set(root, []);
  components.get(root).push(`${t.schema}.${t.name}`);
}
const ordered = [...components.values()].sort((a, b) => b.length - a.length);
const label = (key) => (key.startsWith('public.') ? key.slice(7) : key.replace('.', '_'));

let diagram = `# Schema diagram — tables and relations

${sourceNote.replace('this file', 'these diagrams')}

**${tables.length} tables, ${fks.length} foreign keys** across the project schemas
(${counts.public_tables} tables and ${counts.public_fks} foreign keys in \`public\`).
Diagrams are the connected components of the foreign-key graph, largest first;
a table with no foreign key in either direction is listed at the end instead
of drawn. Cardinality is read from the constraint, not assumed: \`||--o{\` when
the foreign-key columns are not unique on their own, \`||--o|\` when they are.
The [data dictionary](data-dictionary.md) holds the complete per-table list,
including each foreign key's \`ON DELETE\` / \`ON UPDATE\` action.
`;

let n = 0;
for (const comp of ordered) {
  if (comp.length === 1) continue;
  n += 1;
  const inComp = new Set(comp);
  const rels = fks.filter((c) => inComp.has(`${c.schema}.${c.table_name}`));
  diagram += `
## Component ${n} — ${comp.length} tables, ${rels.length} foreign keys

\`\`\`mermaid
erDiagram
${rels
  .map((c) => {
    const holder = `${c.schema}.${c.table_name}`;
    const unique = uniqueCols.get(holder)?.has(c.cols);
    return `    ${label(`${c.ref_schema}.${c.ref_table}`)} ||--${unique ? 'o|' : 'o{'} ${label(holder)} : "${c.cols}"`;
  })
  .join('\n')}
\`\`\`
`;
}
const isolated = ordered.filter((c) => c.length === 1).map((c) => c[0]);
diagram += `
## Tables with no foreign keys

${isolated.length ? isolated.map((t) => `- \`${label(t)}\``).join('\n') : 'None.'}
`;

const format = async (text, path) =>
  prettier.format(text, { ...(await prettier.resolveConfig(path)), parser: 'markdown' });
const outputs = [
  [DICTIONARY, await format(dict, DICTIONARY)],
  [DIAGRAM, await format(diagram, DIAGRAM)],
];

let stale = false;
for (const [path, text] of outputs) {
  if (checkOnly) {
    if (readFileSync(path, 'utf8') !== text) {
      stale = true;
      console.error(
        `schema-docs: ${path.slice(ROOT.length + 1)} is stale; run node scripts/schema-docs.mjs`,
      );
    }
  } else {
    writeFileSync(path, text);
    console.log(`schema-docs: wrote ${path.slice(ROOT.length + 1)}`);
  }
}
console.log(
  `schema-docs: ${files.length} migrations to ${head.slice(0, 4)}, ${tables.length} tables, ${fks.length} foreign keys, ${columns.length} columns`,
);
if (stale) process.exit(1);
