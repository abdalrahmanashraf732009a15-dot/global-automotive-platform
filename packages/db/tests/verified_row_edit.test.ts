/**
 * A verified row that changes its facts stops being verified (migration 0043).
 *
 * `0012`'s guard refuses a row that *becomes* verified without an approval, and it lets an
 * ordinary edit through on purpose. That left the other half of the rule open: the reviewer
 * signed for a name, a maker and a source, and an `UPDATE` could change any of them while the
 * row kept saying «موثّق» with the reviewer's name on it.
 *
 * The rule these tests pin down: an edit that touches anything except the four bookkeeping
 * columns (`updated_at`, `verification_status`, `verified_by`, `verified_at`) sends the row back
 * to `unverified`, clears the attribution, and leaves an audit row that says what changed. An
 * edit that touches only the bookkeeping keeps the approval. Both halves matter: a rule that
 * demotes everything makes `updated_at` maintenance impossible, and a rule that demotes nothing
 * is the hole this migration closes.
 *
 * Run: pnpm --filter @gap/db test:verification
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { migrate } from '../src/migrate.js';
import { createScratchDb } from '../src/scratch-db.js';

const REVIEWER = '00000000-0000-0000-0000-000000000043';
const EVIDENCE = '10000000-0000-0000-0000-000000000043';

const db = await createScratchDb('gap_verified_edit');
await migrate(db.url, 'up');
const client = new pg.Client({ connectionString: db.url });
await client.connect();

/* The smallest catalogue a model row needs: a maker, a brand, a source page and a reviewer. */
const manufacturer = await client.query<{ id: string }>(
  `INSERT INTO manufacturers (name, slug) VALUES ('Demote Motors', 'demote-motors') RETURNING id`,
);
const brand = await client.query<{ id: string }>(
  `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1, 'Demote', 'demote') RETURNING id`,
  [manufacturer.rows[0]!.id],
);
const source = await client.query<{ id: string }>(
  `INSERT INTO data_sources (name, url)
   VALUES ('Demote catalogue', 'https://example.test/demote') RETURNING id`,
);
await client.query(`INSERT INTO users (id, email) VALUES ($1, 'demote-reviewer@example.test')`, [
  REVIEWER,
]);
await client.query(
  `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256)
   VALUES ($1, 'evidence/demote.pdf', 'application/pdf', 1, repeat('b', 64))`,
  [EVIDENCE],
);

const BRAND_ID = brand.rows[0]!.id;
const SOURCE_ID = source.rows[0]!.id;

test.after(async () => {
  await client.end();
  await db.drop();
});

let seq = 0;
/** A catalogue model at `unverified`, with a source, ready to be approved. */
async function model(name = 'Demote One'): Promise<string> {
  seq += 1;
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO vehicle_models (brand_id, name, slug, source_id)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [BRAND_ID, name, `demote-${seq}`, SOURCE_ID],
  );
  return rows[0]!.id;
}

async function approve(id: string, table = 'vehicle_models'): Promise<void> {
  await client.query('SELECT fn_approve_verified($1, $2::uuid, $3, $4::uuid, $5)', [
    table,
    id,
    95,
    REVIEWER,
    'read the page',
  ]);
}

interface State {
  verification_status: string;
  verified_by: string | null;
  verified_at: Date | null;
}

async function stateOf(id: string, table = 'vehicle_models'): Promise<State> {
  const { rows } = await client.query<State>(
    `SELECT verification_status, verified_by, verified_at FROM public.${table} WHERE id = $1`,
    [id],
  );
  return rows[0]!;
}

interface AuditRow {
  old_status: string | null;
  new_status: string;
  reviewer: string | null;
  reason: string | null;
}

async function auditOf(id: string, table = 'vehicle_models'): Promise<AuditRow[]> {
  const { rows } = await client.query<AuditRow>(
    `SELECT old_status, new_status, reviewer, reason
       FROM verification_audit WHERE table_name = $1 AND record_id = $2 ORDER BY id`,
    [table, id],
  );
  return rows;
}

test('an edit that touches only the bookkeeping keeps the approval', async () => {
  const id = await model();
  await approve(id);

  await client.query('UPDATE vehicle_models SET updated_at = now() WHERE id = $1', [id]);

  const state = await stateOf(id);
  assert.equal(state.verification_status, 'verified');
  assert.equal(state.verified_by, REVIEWER);
  assert.equal((await auditOf(id)).length, 1, 'no new audit row for a bookkeeping edit');
});

test('an edit to the name sends the row back for review, and the audit says what changed', async () => {
  const id = await model('Demote Rename');
  await approve(id);

  await client.query(`UPDATE vehicle_models SET name = 'Demote Renamed' WHERE id = $1`, [id]);

  const state = await stateOf(id);
  assert.equal(state.verification_status, 'unverified');
  assert.equal(state.verified_by, null);
  assert.equal(state.verified_at, null);

  const audit = await auditOf(id);
  assert.equal(audit.length, 2);
  assert.deepEqual(
    audit.map((row) => [row.old_status, row.new_status]),
    [
      ['unverified', 'verified'],
      ['verified', 'unverified'],
    ],
  );
  assert.match(audit[1]!.reason ?? '', /auto-demoted: a verified row changed \(name\)/);
});

test('an edit to the maker, the source or the body sends the row back too', async () => {
  for (const change of ['brand_id', 'source_id', 'body_style']) {
    const id = await model(`Demote ${change}`);
    await approve(id);
    if (change === 'brand_id') {
      const other = await client.query<{ id: string }>(
        `INSERT INTO brands (manufacturer_id, name, slug)
         VALUES ($1, 'Demote Two', 'demote-two') RETURNING id`,
        [manufacturer.rows[0]!.id],
      );
      await client.query('UPDATE vehicle_models SET brand_id = $2 WHERE id = $1', [
        id,
        other.rows[0]!.id,
      ]);
    } else if (change === 'source_id') {
      const other = await client.query<{ id: string }>(
        `INSERT INTO data_sources (name, url)
         VALUES ('Demote second page', 'https://example.test/demote-2') RETURNING id`,
      );
      await client.query('UPDATE vehicle_models SET source_id = $2 WHERE id = $1', [
        id,
        other.rows[0]!.id,
      ]);
    } else {
      await client.query(`UPDATE vehicle_models SET body_style = 'sedan' WHERE id = $1`, [id]);
    }
    assert.equal(
      (await stateOf(id)).verification_status,
      'unverified',
      `changing ${change} must send the row back for review`,
    );
  }
});

test('a multi-row edit demotes every verified row it changes', async () => {
  const ids = [await model('Demote Batch A'), await model('Demote Batch B')];
  for (const id of ids) await approve(id);

  await client.query(`UPDATE vehicle_models SET body_style = 'wagon' WHERE id = ANY($1::uuid[])`, [
    ids,
  ]);

  for (const id of ids) assert.equal((await stateOf(id)).verification_status, 'unverified');
});

test('the demoted row can be approved again, and that approval is audited', async () => {
  const id = await model('Demote Again');
  await approve(id);
  await client.query(`UPDATE vehicle_models SET name = 'Demote Again 2' WHERE id = $1`, [id]);
  await approve(id);

  const state = await stateOf(id);
  assert.equal(state.verification_status, 'verified');
  assert.equal(state.verified_by, REVIEWER);

  const audit = await auditOf(id);
  assert.deepEqual(
    audit.map((row) => row.new_status),
    ['verified', 'unverified', 'verified'],
  );
});

test('a row that is not verified is left alone by the rule', async () => {
  const id = await model('Demote Never Approved');
  await client.query(`UPDATE vehicle_models SET name = 'Demote Renamed Anyway' WHERE id = $1`, [
    id,
  ]);
  assert.equal((await stateOf(id)).verification_status, 'unverified');
  assert.deepEqual(await auditOf(id), [], 'an unverified row writes no audit row for a rename');
});

test('an explicit status change is audited once, not twice', async () => {
  const id = await model('Demote Explicit');
  await approve(id);
  await client.query(`UPDATE vehicle_models SET verification_status = 'unverified' WHERE id = $1`, [
    id,
  ]);
  const audit = await auditOf(id);
  assert.equal(audit.length, 2, 'one row for the approval, one for the explicit change');
  assert.equal(audit[1]!.new_status, 'unverified');
});

test('the approval guard still refuses a direct UPDATE to verified', async () => {
  const id = await model('Demote Guard');
  await assert.rejects(
    client.query(
      `UPDATE vehicle_models SET verification_status = 'verified', verified_by = $2, verified_at = now()
        WHERE id = $1`,
      [id, REVIEWER],
    ),
    (error: { code?: string }) => error.code === '42501',
  );
});

test("the rule is the guard's, not the catalogue's: an approved licence edit demotes too", async () => {
  const licence = await client.query<{ id: string }>(
    `INSERT INTO asset_licenses
       (license_type, source_url, source_name, commercial_use_allowed, evidence_media_asset_id)
     VALUES ('PROJECT-GENERATED', 'https://example.test/demote-licence', 'Demote licence', true, $1)
     RETURNING id`,
    [EVIDENCE],
  );
  const id = licence.rows[0]!.id;
  await approve(id, 'asset_licenses');
  assert.equal((await stateOf(id, 'asset_licenses')).verification_status, 'verified');

  await client.query(`UPDATE asset_licenses SET notes = 'a note added later' WHERE id = $1`, [id]);

  assert.equal((await stateOf(id, 'asset_licenses')).verification_status, 'unverified');
  const audit = await auditOf(id, 'asset_licenses');
  assert.equal(audit.at(-1)!.new_status, 'unverified');
  assert.match(audit.at(-1)!.reason ?? '', /auto-demoted: a verified row changed \(notes\)/);
});
