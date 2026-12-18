/**
 * Writes the 10 service centres: each one read from a brand's own page, with the
 * sentence that page used quoted in the row's `pageStates`.
 *
 * The seeder cannot write `verified`. 0023 attaches `vdv_require_approval` to
 * `service_centers`, so a plain INSERT that claims that level is refused, and the
 * seeder writes `in_review` instead: the page was read, nobody has signed off.
 * Promotion is `approveCenters`, which calls `fn_approve_verified` with a
 * reviewer, a reason and a confidence of 90-100, and leaves a row in
 * `verification_audit` behind it.
 *
 * It writes no placeholder rows. The supervisor removed them (16 Dec 2026, on PR
 * #231). A database that ran the earlier seeder still holds them, and the read-back
 * below refuses to pass while it does: `DELETE FROM service_centers WHERE
 * is_placeholder` is the one-line way to bring such a database in line with the
 * decision, and `scripts/service-centers/README.md` says so.
 *
 * It also cannot write a row the validator would refuse: it validates the list
 * first, and validates the table again after writing, so "I wrote 10 rows" is a
 * claim it checks rather than a claim it makes.
 *
 * **Manual script, not in CI (order 073, decision 4).** No workflow runs it and no
 * `package.json` script names it: it is invoked by hand, and `approveCenters` runs only
 * with `--approve --actor <reviewer user id>` — without an actor it refuses and writes
 * nothing. A run with `--approve` approves the 10 rows in `VERIFIED_CENTERS` through
 * `fn_approve_verified`, so it is a reviewer's tool, not a pipeline step.
 *
 * `--dry-run` validates the list with no database. CI runs that, and the tests,
 * which is how the rules stay enforced on a machine with no PostgreSQL.
 */
import { SOURCE_FETCHED_AT, SOURCE_URLS, VERIFIED_CENTERS } from './centers.js';
import { validateCenters, validateDatabaseRows, type DatabaseCenterRow } from './validator.js';
import { connect, ensureSource, type DbClient } from '../parts/provenance.js';

export const APPROVAL_CONFIDENCE = 95;

export async function seedCenters(client: DbClient): Promise<{ centres: number }> {
  const check = validateCenters(VERIFIED_CENTERS);
  if (!check.ok) throw new Error(`the centre list is refused:\n  ${check.errors.join('\n  ')}`);

  const brandIds = new Map<string, string>();
  for (const brand of new Set(VERIFIED_CENTERS.map((row) => row.brand))) {
    const found = await client.query<{ id: string }>(
      'SELECT id FROM brands WHERE lower(name) = lower($1)',
      [brand],
    );
    if (found.rows[0]) brandIds.set(brand, found.rows[0].id);
  }

  await client.query('BEGIN');
  try {
    for (const row of VERIFIED_CENTERS) {
      const sourceId = await ensureSource(client, row.sourceKey);
      await client.query(
        `INSERT INTO service_centers
           (brand_id, name, name_ar, market_code, city, address, phone, website, is_placeholder,
            source_id, source_url, source_note, source_fetched_at, verification_status, verified_note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, $9, $10, $11, $12, 'in_review', $13)
         ON CONFLICT (name, market_code) DO UPDATE SET
           brand_id = EXCLUDED.brand_id, name_ar = EXCLUDED.name_ar, city = EXCLUDED.city,
           address = EXCLUDED.address, phone = EXCLUDED.phone, website = EXCLUDED.website,
           source_id = EXCLUDED.source_id, source_url = EXCLUDED.source_url,
           source_note = EXCLUDED.source_note, source_fetched_at = EXCLUDED.source_fetched_at,
           verified_note = EXCLUDED.verified_note, updated_at = now()`,
        [
          brandIds.get(row.brand) ?? null,
          row.name,
          row.nameAr,
          row.market,
          row.city,
          row.address,
          row.phone,
          row.website,
          sourceId,
          SOURCE_URLS[row.sourceKey],
          row.note,
          SOURCE_FETCHED_AT,
          `Read on ${SOURCE_FETCHED_AT}: ${row.note}`,
        ],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }

  return { centres: VERIFIED_CENTERS.length };
}

/**
 * Promotes the 10 sourced centres through `fn_approve_verified` (0023), which is
 * the only way a row becomes `verified`: it needs a reviewer, a reason and a
 * confidence of 90-100, and the audit trigger writes a row for each promotion.
 */
export async function approveCenters(
  client: DbClient,
  actorId: string,
  reason: string,
): Promise<{ approved: number }> {
  if (!actorId.trim()) throw new Error('a reviewer user id is required to approve a centre');
  if (!reason.trim()) throw new Error('a centre is not approved without a reason');
  let approved = 0;
  for (const row of VERIFIED_CENTERS) {
    const found = await client.query<{ id: string }>(
      'SELECT id FROM service_centers WHERE name = $1 AND market_code = $2',
      [row.name, row.market],
    );
    const id = found.rows[0]?.id;
    if (!id) throw new Error(`centre ${row.name} (${row.market}) is not in the table`);
    await client.query('SELECT fn_approve_verified($1, $2, $3, $4, $5)', [
      'service_centers',
      id,
      APPROVAL_CONFIDENCE,
      actorId,
      reason,
    ]);
    approved += 1;
  }
  return { approved };
}

/** Reads the table back and checks it holds what the seeder said it wrote. */
export async function verifyTable(client: DbClient, expectedVerified: number): Promise<void> {
  const written = await client.query<DatabaseCenterRow>(
    `SELECT name, market_code, is_placeholder, source_id, source_url, source_fetched_at,
            verification_status, verified_at, verified_note, address, phone, website, latitude, longitude
       FROM service_centers`,
  );
  const readBack = validateDatabaseRows(written.rows, expectedVerified);
  if (!readBack.ok) {
    throw new Error(`the table does not hold what was written:\n  ${readBack.errors.join('\n  ')}`);
  }
}

async function main(): Promise<void> {
  const check = validateCenters(VERIFIED_CENTERS);
  if (!check.ok) {
    console.error(`refused: ${check.errors.length} problem(s)`);
    for (const error of check.errors) console.error(`  - ${error}`);
    process.exitCode = 1;
    return;
  }
  console.log(`centres: ${VERIFIED_CENTERS.length} sourced, 0 placeholders`);
  if (process.argv.includes('--dry-run')) {
    console.log('dry run: nothing written');
    return;
  }

  const approve = process.argv.includes('--approve');
  const actorIndex = process.argv.indexOf('--actor');
  const actor = actorIndex === -1 ? '' : (process.argv[actorIndex + 1] ?? '');
  if (approve && !actor) {
    console.error(
      '--approve needs --actor <reviewer user id>: a centre is not verified without a reviewer',
    );
    process.exitCode = 1;
    return;
  }

  const client = await connect();
  try {
    const result = await seedCenters(client);
    console.log(`wrote ${result.centres} sourced centres (in_review)`);
    let verified = 0;
    if (approve) {
      const approval = await approveCenters(
        client,
        actor,
        'the brand page was read and states this centre',
      );
      verified = approval.approved;
      console.log(`approved ${verified} centres through fn_approve_verified`);
    }
    await verifyTable(client, verified);
    console.log('read back: the table matches what was written');
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
