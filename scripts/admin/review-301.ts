/**
 * WP43 — the admin review pass over the Egyptian catalogue (order 066, Part 7).
 *
 *   DATABASE_URL=postgresql://... pnpm exec tsx scripts/admin/review-301.ts \
 *     --reviewer review@vision.internal [--ensure-reviewer] [--dry-run] [--json]
 *
 * What it does, in order:
 *
 *   1. reads `data/egypt/` — the 301 models and the manifest of the pages they were read
 *      from: the url, the day, the sha256 of the text and the line the fact came from. The
 *      page text itself is not in the tree (order 066), so nothing here re-reads it; the pass
 *      signs for complete, checkable provenance at confidence 90 (`review-rules.ts`).
 *   2. reads the same models back out of `vehicle_models` after the WP58 import.
 *   3. resolves the reviewer: a real `users` row that holds the `admin` or `moderator`
 *      role. There is no anonymous reviewer and no system actor here — the point of the
 *      audit row is that a person is accountable for it. `--ensure-reviewer` creates the
 *      account on a database that has none (a fresh CI database), and says so loudly.
 *   4. approves each model through `fn_approve_verified` — the only writer that can set
 *      `verified` now that 0039 attaches the guard to `vehicle_models` — with a
 *      confidence of 95 or 90 (never below 90), the reviewer's id, and the evidence as
 *      the reason. The rows that hang under a model (configurations, specifications,
 *      dimensions) go through the same function when they exist; the WP58 package ships
 *      the models layer only, so today there are none, and the summary says so.
 *   5. reads the result back and refuses to report success unless every catalogue model
 *      is verified, attributed, and carries an audit row with a reviewer and a
 *      confidence of at least 90.
 *
 * It never lowers a level, never deletes a row, and never touches a model that is not in
 * the catalogue. Run it twice and the second run approves nothing: the rows are already
 * verified, and `fn_approve_verified` refuses a row that already is.
 */
import { join } from 'node:path';
import { connect, type DbClient } from '../parts/provenance.js';
import {
  MIN_CONFIDENCE,
  buildEvidenceIndex,
  loadCatalogueInput,
  planChildReview,
  planModelReview,
  type ChildRow,
  type ModelRow,
  type ReviewPlan,
  type ReviewTarget,
} from './review-rules.js';

const ROOT = join(import.meta.dirname, '..', '..');

/** The tables that hang under a model and carry their own level and source. */
export const CHILD_TABLES = [
  'vehicle_configurations',
  'vehicle_specifications',
  'dimensions',
] as const;

const CHILD_SQL: Record<(typeof CHILD_TABLES)[number], string> = {
  vehicle_configurations: `
    SELECT vc.id, m.slug AS model_slug, vc.verification_status, ds.url AS source_url
      FROM vehicle_configurations vc
      JOIN trims t ON t.id = vc.trim_id
      JOIN production_years py ON py.id = t.production_year_id
      JOIN generations g ON g.id = py.generation_id
      JOIN vehicle_models m ON m.id = g.model_id
      LEFT JOIN data_sources ds ON ds.id = vc.source_id
     WHERE m.slug = ANY($1::text[])`,
  vehicle_specifications: `
    SELECT vs.id, m.slug AS model_slug, vs.verification_status, ds.url AS source_url
      FROM vehicle_specifications vs
      JOIN vehicle_configurations vc ON vc.id = vs.vehicle_configuration_id
      JOIN trims t ON t.id = vc.trim_id
      JOIN production_years py ON py.id = t.production_year_id
      JOIN generations g ON g.id = py.generation_id
      JOIN vehicle_models m ON m.id = g.model_id
      LEFT JOIN data_sources ds ON ds.id = vs.source_id
     WHERE m.slug = ANY($1::text[])`,
  dimensions: `
    SELECT d.id, m.slug AS model_slug, d.verification_status, ds.url AS source_url
      FROM dimensions d
      JOIN vehicle_configurations vc ON vc.id = d.vehicle_configuration_id
      JOIN trims t ON t.id = vc.trim_id
      JOIN production_years py ON py.id = t.production_year_id
      JOIN generations g ON g.id = py.generation_id
      JOIN vehicle_models m ON m.id = g.model_id
      LEFT JOIN data_sources ds ON ds.id = d.source_id
     WHERE m.slug = ANY($1::text[])`,
};

export interface Reviewer {
  id: string;
  email: string;
  roles: string[];
}

export interface ReviewSummary {
  reviewer: { email: string; id: string; roles: string[]; created: boolean };
  catalogue: { models: number; evidenceProblems: number };
  database: { catalogueModelsInDatabase: number; modelsTotal: number };
  models: { approved: number; alreadyVerified: number; refused: number; failed: number };
  children: Record<
    string,
    { approved: number; alreadyVerified: number; refused: number; failed: number }
  >;
  audit: { verifiedRows: number; auditRows: number; unattributed: number };
  failures: { label: string; error: string }[];
  refusals: { label: string; why: string }[];
  dryRun: boolean;
}

const REVIEWER_ROLES = new Set(['admin', 'moderator']);

function valueOf(argv: string[], flag: string): string | undefined {
  const at = argv.indexOf(flag);
  return at >= 0 ? argv[at + 1] : undefined;
}

async function findReviewer(client: DbClient, email: string): Promise<Reviewer | null> {
  const found = await client.query<{ id: string; email: string; roles: string[] | null }>(
    `SELECT u.id, u.email, array_agg(r.code) FILTER (WHERE r.code IS NOT NULL) AS roles
       FROM users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
      WHERE lower(u.email) = lower($1)
      GROUP BY u.id, u.email`,
    [email],
  );
  const row = found.rows[0];
  if (!row) return null;
  return { id: row.id, email: row.email, roles: row.roles ?? [] };
}

/**
 * Creates the reviewer on a database that has none. This exists for the CI database,
 * which is built from nothing, and for a first run on a fresh environment. It is
 * deliberately noisy: an account created by the script that uses it is a weaker
 * attribution than an account a person owns, and the report says so.
 */
async function ensureReviewer(client: DbClient, email: string): Promise<Reviewer> {
  const created = await client.query<{ id: string }>(
    `WITH ins AS (INSERT INTO users (email) VALUES ($1) ON CONFLICT (email) DO NOTHING RETURNING id)
     SELECT id FROM ins UNION ALL SELECT id FROM users WHERE email = $1 LIMIT 1`,
    [email],
  );
  const id = created.rows[0]?.id;
  if (!id) throw new Error(`could not create the reviewer ${email}`);
  await client.query(
    `INSERT INTO user_roles (user_id, role_id)
     SELECT $1, id FROM roles WHERE code = 'admin'
     ON CONFLICT (user_id, role_id) DO NOTHING`,
    [id],
  );
  return { id, email, roles: ['admin'] };
}

async function approve(client: DbClient, target: ReviewTarget, reviewerId: string): Promise<void> {
  if (target.confidence < MIN_CONFIDENCE) {
    throw new Error(
      `refusing ${target.label}: confidence ${target.confidence} is below ${MIN_CONFIDENCE}`,
    );
  }
  await client.query('SELECT fn_approve_verified($1, $2::uuid, $3, $4::uuid, $5)', [
    target.table,
    target.id,
    target.confidence,
    reviewerId,
    target.reason,
  ]);
}

interface Tally {
  approved: number;
  alreadyVerified: number;
  refused: number;
  failed: number;
}

function emptyTally(): Tally {
  return { approved: 0, alreadyVerified: 0, refused: 0, failed: 0 };
}

async function runPlan(
  client: DbClient,
  plan: ReviewPlan,
  reviewerId: string,
  tally: Tally,
  failures: { label: string; error: string }[],
  refusals: { label: string; why: string }[],
  dryRun: boolean,
): Promise<void> {
  tally.alreadyVerified += plan.alreadyVerified.length;
  tally.refused += plan.refused.length;
  refusals.push(...plan.refused);

  for (const target of plan.targets) {
    if (dryRun) {
      tally.approved += 1;
      continue;
    }
    try {
      await approve(client, target, reviewerId);
      tally.approved += 1;
    } catch (error) {
      tally.failed += 1;
      failures.push({ label: target.label, error: (error as Error).message });
    }
  }
}

export async function review(
  client: DbClient,
  reviewerEmail: string,
  options: {
    ensureReviewer?: boolean;
    dryRun?: boolean;
  },
): Promise<ReviewSummary> {
  const catalogue = loadCatalogueInput(ROOT);
  const index = buildEvidenceIndex(catalogue);
  const slugs = [...index.bySlug.keys()];

  let reviewer = await findReviewer(client, reviewerEmail);
  let reviewerCreated = false;
  if (!reviewer && options.ensureReviewer) {
    reviewer = await ensureReviewer(client, reviewerEmail);
    reviewerCreated = true;
  }
  if (!reviewer) {
    throw new Error(
      `no user ${reviewerEmail} on this database. An existing account with the admin or ` +
        `moderator role is required; --ensure-reviewer creates one on a fresh database.`,
    );
  }
  if (!reviewer.roles.some((role) => REVIEWER_ROLES.has(role))) {
    throw new Error(
      `${reviewer.email} holds ${reviewer.roles.join(', ') || 'no roles'}; a review needs admin or moderator`,
    );
  }

  const models = await client.query<ModelRow>(
    `SELECT id, slug, name, verification_status, source_id
       FROM vehicle_models WHERE slug = ANY($1::text[]) ORDER BY slug`,
    [slugs],
  );
  const allModels = await client.query<{ count: string }>(
    'SELECT count(*) AS count FROM vehicle_models',
  );

  const failures: { label: string; error: string }[] = [];
  const refusals: { label: string; why: string }[] = [];
  const modelTally = emptyTally();
  await runPlan(
    client,
    planModelReview(models.rows, index),
    reviewer.id,
    modelTally,
    failures,
    refusals,
    options.dryRun ?? false,
  );

  const childTallies: Record<string, Tally> = {};
  for (const table of CHILD_TABLES) {
    const rows = await client.query<ChildRow>(CHILD_SQL[table], [slugs]);
    const tally = emptyTally();
    await runPlan(
      client,
      planChildReview(table, rows.rows, index),
      reviewer.id,
      tally,
      failures,
      refusals,
      options.dryRun ?? false,
    );
    childTallies[table] = tally;
  }

  const readBack = await client.query<{
    verified: string;
    unattributed: string;
    audited: string;
    audit_rows: string;
  }>(
    `SELECT
       (SELECT count(*) FROM vehicle_models WHERE slug = ANY($1::text[]) AND verification_status = 'verified') AS verified,
       (SELECT count(*) FROM vehicle_models
         WHERE slug = ANY($1::text[]) AND verification_status = 'verified'
           AND (verified_by IS NULL OR verified_at IS NULL)) AS unattributed,
       (SELECT count(*) FROM vehicle_models m
         WHERE m.slug = ANY($1::text[]) AND m.verification_status = 'verified'
           AND EXISTS (SELECT 1 FROM verification_audit a
                        WHERE a.table_name = 'vehicle_models' AND a.record_id = m.id
                          AND a.new_status = 'verified' AND a.reviewer IS NOT NULL
                          AND a.confidence_level >= $2)) AS audited,
       (SELECT count(*) FROM verification_audit
         WHERE table_name = 'vehicle_models' AND new_status = 'verified'
           AND reviewer IS NOT NULL AND confidence_level >= $2) AS audit_rows`,
    [slugs, MIN_CONFIDENCE],
  );
  const numbers = readBack.rows[0]!;

  return {
    reviewer: {
      email: reviewer.email,
      id: reviewer.id,
      roles: reviewer.roles,
      created: reviewerCreated,
    },
    catalogue: { models: slugs.length, evidenceProblems: index.problems.length },
    database: {
      catalogueModelsInDatabase: models.rows.length,
      modelsTotal: Number(allModels.rows[0]?.count ?? 0),
    },
    models: modelTally,
    children: Object.fromEntries(
      Object.entries(childTallies).map(([table, tally]) => [table, tally]),
    ),
    audit: {
      verifiedRows: Number(numbers.verified),
      auditRows: Number(numbers.audit_rows),
      unattributed: Number(numbers.unattributed),
    },
    failures,
    refusals,
    dryRun: options.dryRun ?? false,
  };
}

/** The conditions the order sets, checked on the summary rather than assumed from it. */
export function summaryProblems(summary: ReviewSummary, minModels = 301): string[] {
  const problems: string[] = [];
  const expected = Math.min(minModels, summary.catalogue.models);
  if (summary.catalogue.models < minModels)
    problems.push(
      `the catalogue holds ${summary.catalogue.models} models, below the ${minModels} the order asks for`,
    );
  if (summary.database.catalogueModelsInDatabase !== summary.catalogue.models)
    problems.push(
      `the database holds ${summary.database.catalogueModelsInDatabase} of the catalogue's ` +
        `${summary.catalogue.models} models; the WP58 import has not run or has failed`,
    );
  if (summary.failures.length > 0) problems.push(`${summary.failures.length} approvals failed`);
  if (summary.refusals.length > 0) problems.push(`${summary.refusals.length} rows were refused`);
  if (!summary.dryRun) {
    if (summary.audit.verifiedRows < expected)
      problems.push(
        `only ${summary.audit.verifiedRows} models are verified, expected at least ${expected}`,
      );
    if (summary.audit.unattributed > 0)
      problems.push(
        `${summary.audit.unattributed} verified models carry no verified_by or verified_at`,
      );
    if (summary.audit.auditRows < expected)
      problems.push(`only ${summary.audit.auditRows} audit rows, expected at least ${expected}`);
  }
  return problems;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const email = valueOf(argv, '--reviewer');
  const asJson = argv.includes('--json');
  const dryRun = argv.includes('--dry-run');
  if (!email) {
    console.error('review-301: --reviewer <email> is required');
    process.exit(2);
  }

  const client = await connect();
  try {
    const summary = await review(client, email, {
      ensureReviewer: argv.includes('--ensure-reviewer'),
      dryRun,
    });
    const problems = summaryProblems(summary);

    if (asJson) {
      console.log(JSON.stringify({ ...summary, problems }, null, 2));
    } else {
      const lines = [
        `reviewer: ${summary.reviewer.email} (${summary.reviewer.roles.join(', ')})${summary.reviewer.created ? ' — created by this run' : ''}`,
        `catalogue: ${summary.catalogue.models} models, ${summary.catalogue.evidenceProblems} evidence problems`,
        `database: ${summary.database.catalogueModelsInDatabase} catalogue models of ${summary.database.modelsTotal} model rows`,
        `models: ${summary.models.approved} approved, ${summary.models.alreadyVerified} already verified, ${summary.models.refused} refused, ${summary.models.failed} failed`,
        ...Object.entries(summary.children).map(
          ([table, tally]) =>
            `${table}: ${tally.approved} approved, ${tally.alreadyVerified} already verified, ${tally.refused} refused, ${tally.failed} failed`,
        ),
        `audit: ${summary.audit.auditRows} rows for ${summary.audit.verifiedRows} verified models, ${summary.audit.unattributed} unattributed`,
      ];
      for (const failure of summary.failures)
        lines.push(`FAILED  ${failure.label}: ${failure.error}`);
      for (const refusal of summary.refusals)
        lines.push(`REFUSED ${refusal.label}: ${refusal.why}`);
      for (const problem of problems) lines.push(`PROBLEM ${problem}`);
      lines.push(problems.length === 0 ? 'REVIEW PASSED' : 'REVIEW FAILED');
      console.log(lines.join('\n'));
    }
    if (problems.length > 0) process.exit(1);
  } finally {
    await client.end();
  }
}

if (process.argv[1] && process.argv[1].endsWith('review-301.ts')) {
  main().catch((error) => {
    console.error(`review-301: ${(error as Error).message}`);
    process.exit(1);
  });
}
