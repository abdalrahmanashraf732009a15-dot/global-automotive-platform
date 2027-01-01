// Production-migrate readiness plan for migrations 0055-0070 — files only.
//
// Why: docs/review/acceptance-gate-schema-2026-12-31.md records that the
// production applied level of 0055-0070 is not proven from the repository
// and .github/workflows/production-migrate.yml covers 0053/0054 only. This
// script prepares the safe half of extending that workflow: it proves, from
// files alone, that the 0055-0070 chain is contiguous, registered, has a
// non-empty down section, is compatible with the workflow's
// --single-transaction runner, and it fingerprints every file (sha256) and
// classifies the production risks each up/down section carries.
//
// It never opens a database connection, never reads a credential, and
// refuses to run if DATABASE_URL is set, so it cannot be mistaken for (or
// turned into) an apply step. Running the migrations stays a manual,
// owner-dispatched workflow decision after the applied level is reported.

import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const RANGE = { from: 55, to: 72 };

// Risk patterns are matched against comment-stripped SQL of one section.
// `apply` risks can fail or lock production while going up; `rollback`
// risks destroy data while coming down. A risk is a flag for the operator
// checklist, not a failure — except the two hard incompatibilities below.
const RISK_PATTERNS = [
  ['drops-table', /\bDROP\s+TABLE\b/i],
  ['drops-column', /\bDROP\s+COLUMN\b/i],
  ['deletes-rows', /\bDELETE\s+FROM\b/i],
  ['truncates', /\bTRUNCATE\b/i],
  ['updates-rows', /\bUPDATE\s+[a-z_"]/i],
  ['set-not-null', /\bSET\s+NOT\s+NULL\b/i],
  ['unique-index', /\bCREATE\s+UNIQUE\s+INDEX\b/i],
  ['check-constraint', /\bADD\s+CONSTRAINT\b[^;]*\bCHECK\b/is],
  ['foreign-key', /\bADD\s+CONSTRAINT\b[^;]*\bFOREIGN\s+KEY\b/is],
  ['replaces-function', /\bCREATE\s+OR\s+REPLACE\s+FUNCTION\b/i],
  ['drops-constraint', /\bDROP\s+CONSTRAINT\b/i],
  ['drops-view', /\bDROP\s+VIEW\b/i],
  // NOT VALID (0067): no validation scan on apply, but pre-existing rows
  // stay unvalidated until a later VALIDATE — debt the operator must see.
  ['not-valid-constraint', /\bNOT\s+VALID\b/i],
  ['drops-index', /\bDROP\s+INDEX\b/i],
];

// Hard failures: node-pg-migrate runs each migration in one transaction
// (the existing workflow passes --single-transaction explicitly), so
// CONCURRENTLY index builds and in-file transaction control would break
// the run midway instead of failing before it starts.
const INCOMPATIBLE = [
  ['concurrently', /\bCONCURRENTLY\b/i, 'CONCURRENTLY cannot run inside --single-transaction'],
  [
    'transaction-control',
    /(?:^|;)\s*(BEGIN(?:\s+TRANSACTION)?|COMMIT(?:\s+TRANSACTION)?|ROLLBACK(?:\s+TRANSACTION)?|START\s+TRANSACTION)\s*;/im,
    'in-file transaction control fights the runner transaction',
  ],
];

function stripComments(sql) {
  return sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');
}

export function classifyRisks(sql) {
  const code = stripComments(sql);
  return RISK_PATTERNS.filter(([, pattern]) => pattern.test(code)).map(([name]) => name);
}

export function splitSections(sql, file) {
  const ups = [...sql.matchAll(/^-- Up Migration\s*$/gm)];
  const downs = [...sql.matchAll(/^-- Down Migration\s*$/gm)];
  if (ups.length !== 1 || downs.length !== 1 || downs[0].index < ups[0].index) {
    throw new Error(
      `${file}: expected exactly one "-- Up Migration" before one "-- Down Migration"`,
    );
  }
  const up = sql.slice(ups[0].index, downs[0].index);
  const down = sql.slice(downs[0].index);
  if (stripComments(up).replace('-- Up Migration', '').trim().length === 0) {
    throw new Error(`${file}: up section is empty; applying it would be a silent no-op`);
  }
  if (stripComments(down).replace('-- Down Migration', '').trim().length === 0) {
    throw new Error(`${file}: down section is empty; rollback would be a silent no-op`);
  }
  return { up, down };
}

export function buildPlan({ files, readFile, register }) {
  const registerRows = new Map(
    [...register.matchAll(/^\| (\d{4})\s+\|[^|]*\|[^|]*\|([^|]*)\|/gm)].map((m) => [
      m[1],
      m[2].trim(),
    ]),
  );
  const plan = [];
  for (let n = RANGE.from; n <= RANGE.to; n += 1) {
    const number = String(n).padStart(4, '0');
    const matches = files.filter((f) => f.startsWith(`${number}_`) && f.endsWith('.sql'));
    if (matches.length !== 1) {
      throw new Error(
        `migration ${number}: expected exactly one file, found ${matches.length} (${matches.join(', ') || 'none'})`,
      );
    }
    const [file] = matches;
    const row = registerRows.get(number);
    if (!row || !/in use/.test(row) || !row.includes(`\`${file}\``)) {
      throw new Error(
        `migration ${number}: register row must say "in use" and name \`${file}\`, got: ${row ?? '<missing>'}`,
      );
    }
    const sql = readFile(file);
    const { up, down } = splitSections(sql, file);
    for (const [name, pattern, why] of INCOMPATIBLE) {
      if (pattern.test(stripComments(up)) || pattern.test(stripComments(down))) {
        throw new Error(`${file}: ${name} — ${why}`);
      }
    }
    plan.push({
      number,
      name: file.replace(/\.sql$/, ''),
      file,
      sha256: createHash('sha256').update(sql).digest('hex'),
      applyRisks: classifyRisks(up),
      rollbackRisks: classifyRisks(down),
    });
  }
  return plan;
}

export function renderPlan(plan) {
  const lines = [
    `Production-migrate plan ${plan[0].number}-${plan.at(-1).number} (files only; nothing was run, no database was contacted)`,
    '',
    'Order is strictly one migration per dispatch, verify between each,',
    'exactly like the 0053/0054 stages. Before the first dispatch the owner',
    'must report the production applied level: if production is behind',
    `${plan[0].number}, this plan does not start until the gap is closed.`,
    '',
  ];
  for (const step of plan) {
    lines.push(
      `${step.number} ${step.name}`,
      `  sha256: ${step.sha256}`,
      `  apply risks: ${step.applyRisks.join(', ') || 'none flagged'}`,
      `  rollback risks: ${step.rollbackRisks.join(', ') || 'none flagged'}`,
    );
  }
  return lines.join('\n');
}

function main() {
  if (process.env.DATABASE_URL) {
    console.error(
      'refusing: DATABASE_URL is set. This planner is files-only and must never run beside a credential.',
    );
    process.exit(1);
  }
  const migrationsDir = new URL('../../packages/db/migrations/', import.meta.url);
  const plan = buildPlan({
    files: readdirSync(migrationsDir).sort(),
    readFile: (file) => readFileSync(new URL(file, migrationsDir), 'utf8'),
    register: readFileSync(new URL('../../docs/migrations-numbering.md', import.meta.url), 'utf8'),
  });
  if (process.argv.includes('--json')) console.log(JSON.stringify(plan, null, 2));
  else console.log(renderPlan(plan));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
