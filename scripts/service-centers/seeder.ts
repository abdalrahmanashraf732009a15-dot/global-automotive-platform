/** Seed the sourced Egypt service catalog as in_review; approval is a separate audited operation. */
import { pathToFileURL } from 'node:url';
import { CENTER_SOURCES, evidenceFor, VERIFIED_CENTERS } from './centers.js';
import { validateCenters, validateDatabaseRows, type DatabaseCenterRow } from './validator.js';
import { ensureCenterSource } from './source-registry.js';
import { WP45B_OMITTED } from './wp45b-data.js';
import { connect, type DbClient } from '../parts/provenance.js';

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
    const historical = await client.query<{ name: string }>(
      'SELECT name FROM service_centers WHERE market_code = $1 AND name = ANY($2::text[])',
      ['EG', [...WP45B_OMITTED]],
    );
    if (historical.rows.length) {
      throw new Error(
        'Existing rows need reviewer disposition before seeding: ' +
          historical.rows.map(({ name }) => name).join(', '),
      );
    }
    const sourceIds = new Map<string, string>();
    for (const row of VERIFIED_CENTERS) {
      const listing = evidenceFor(row, 'name');
      if (!listing) throw new Error(`missing listing for ${row.name}`);
      const source = CENTER_SOURCES[listing.sourceKey]!;
      let sourceId = sourceIds.get(listing.sourceKey);
      if (!sourceId) {
        sourceId = await ensureCenterSource(client, listing.sourceKey, listing.fetchedAt);
        sourceIds.set(listing.sourceKey, sourceId);
      }
      await client.query(
        `INSERT INTO service_centers
           (brand_id, name, name_ar, market_code, city, city_ar, address, phone, website,
            is_placeholder, source_id, source_url, source_note, source_fetched_at,
            verification_status, verified_note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, $10, $11, $12, $13, 'in_review', $14)
         ON CONFLICT (name, market_code) DO UPDATE SET
           brand_id = EXCLUDED.brand_id, name_ar = EXCLUDED.name_ar, city = EXCLUDED.city,
           city_ar = EXCLUDED.city_ar,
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
          row.cityAr ?? null,
          row.address,
          row.phone,
          row.website,
          sourceId,
          source.url,
          row.note,
          listing.fetchedAt,
          `Read on ${listing.fetchedAt}: ${row.note}`,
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
 * Promotes the sourced centres through `fn_approve_verified` (0023), which is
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
