/**
 * license_is_approved() and ck_license_type_refused, against a real migrated database.
 *
 * Order 018 (2026-12-14): CC-BY-SA is refused for 2D. Any change to a CC-BY-SA image is a
 * derivative, and ShareAlike forces the same licence onto it, which a commercial platform cannot
 * accept; the non-commercial and no-derivative classes are refused for the same reason. Order 068
 * §4 (2026-12-18) split the policy: a 3D licence (license_scope = '3d', migration 0042) may carry
 * CC-BY-SA, because the credit and the licence are published beside the model, and license_guard()
 * refuses a licence whose scope does not match the table it is attached to.
 *
 * Two layers are tested, and the second one is tested with the first one taken away: the CHECK
 * constraint refuses a refused type at INSERT, and license_is_approved() still answers false for a
 * row that carries one - so dropping the constraint by accident cannot make such a licence
 * publishable. Run: pnpm --filter @gap/db test:license-approval
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { migrate } from '../src/migrate.js';
import { createScratchDb } from '../src/scratch-db.js';

const ACTOR = '00000000-0000-0000-0000-000000000001';
const EVIDENCE = '10000000-0000-0000-0000-000000000001';
const ALLOWED = [
  'CC0-1.0',
  'CC-BY-4.0',
  'Pexels',
  'Unsplash',
  'PROJECT-GENERATED',
  'OWNER-GENERATED',
  'PUBLIC-DOMAIN',
];
const REFUSED = [
  'CC-BY-SA-4.0',
  'CC-BY-NC-4.0',
  'CC-BY-ND-4.0',
  'CC-BY-NC-SA-4.0',
  'CC-BY-NC-ND-4.0',
];

const db = await createScratchDb('gap_licence');
await migrate(db.url, 'up');
const client = new pg.Client({ connectionString: db.url });
await client.connect();

await client.query(`INSERT INTO users (id, email) VALUES ($1, 'licence-test@example.test')`, [
  ACTOR,
]);
await client.query(
  `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256)
   VALUES ($1, 'evidence/licence-test.pdf', 'application/pdf', 1, repeat('a', 64))`,
  [EVIDENCE],
);

let seq = 0;
/** A licence row, ready to be approved. The evidence row above is reused; ids are per call. */
async function licence(
  licenseType: string,
  commercialUseAllowed = true,
  scope: '2d' | '3d' = '2d',
): Promise<string> {
  const id = `20000000-0000-0000-0000-${String(++seq).padStart(12, '0')}`;
  await client.query(
    `INSERT INTO asset_licenses
       (id, license_type, source_url, source_name, commercial_use_allowed, evidence_media_asset_id,
        license_scope)
     VALUES ($1, $2, 'https://example.test/licence', 'licence test fixture', $3, $4, $5)`,
    [id, licenseType, commercialUseAllowed, EVIDENCE, scope],
  );
  return id;
}

async function approve(id: string): Promise<void> {
  await client.query(`SELECT fn_approve_verified('asset_licenses', $1, 90, $2, $3)`, [
    id,
    ACTOR,
    'licence test fixture',
  ]);
}

const approved = async (id: string): Promise<boolean> =>
  (await client.query<{ ok: boolean }>('SELECT license_is_approved($1) AS ok', [id])).rows[0].ok;

test.after(async () => {
  await client.end();
  await db.drop();
});

test('the allow-list accepts every type the policy allows, including project_generated', async () => {
  for (const type of [...ALLOWED, 'project_generated']) {
    const id = await licence(type);
    await approve(id);
    assert.equal(await approved(id), true, `${type} should be approved`);
  }
});

test('the allow-list refuses the types that are not media licences', async () => {
  for (const type of ['proprietary-source', 'per-file', 'OFL-1.1', 'unknown']) {
    const id = await licence(type);
    await approve(id);
    assert.equal(await approved(id), false, `${type} must never be an approved media licence`);
  }
});

test('PUBLIC-DOMAIN is approved as its own type, and it is not stored as CC0', async () => {
  // Order 022 item 3: license_is_approved() accepts public domain, and the column keeps the
  // two apart: a public-domain record is never rewritten into CC0-1.0.
  const publicDomain = await licence('PUBLIC-DOMAIN');
  await approve(publicDomain);
  assert.equal(await approved(publicDomain), true);
  const cc0 = await licence('CC0-1.0');
  await approve(cc0);
  assert.equal(await approved(cc0), true);
  const types = await client.query<{ id: string; license_type: string }>(
    'SELECT id, license_type FROM asset_licenses WHERE id = ANY($1::uuid[]) ORDER BY license_type',
    [[publicDomain, cc0]],
  );
  assert.deepEqual(
    types.rows.map((r) => r.license_type),
    ['CC0-1.0', 'PUBLIC-DOMAIN'],
  );
  // the display spelling resolves to the same type, so an imported record is approved too
  const spaced = await licence('public domain');
  await approve(spaced);
  assert.equal(await approved(spaced), true);
});

test('an unverified CC-BY-4.0 licence is not approved: the type alone is not enough', async () => {
  const id = await licence('CC-BY-4.0');
  assert.equal(await approved(id), false);
});

test('a CC-BY-4.0 licence without commercial use is not approved', async () => {
  const id = await licence('CC-BY-4.0', false);
  await approve(id);
  assert.equal(await approved(id), false);
});

test('ck_license_type_refused refuses every refused class at INSERT', async () => {
  for (const type of REFUSED) {
    await assert.rejects(
      () => licence(type),
      (err: Error & { constraint?: string }) => err.constraint === 'ck_license_type_refused',
      `${type} must be refused by the CHECK constraint`,
    );
  }
});

test('ck_license_type_refused refuses a refused class on UPDATE too', async () => {
  const id = await licence('CC-BY-4.0');
  await assert.rejects(
    () =>
      client.query('UPDATE asset_licenses SET license_type = $2 WHERE id = $1', [
        id,
        'CC-BY-SA-4.0',
      ]),
    (err: Error & { constraint?: string }) => err.constraint === 'ck_license_type_refused',
  );
});

test('license_is_approved() answers false for a refused type even without the CHECK', async () => {
  // The CHECK is the first line of defence, not the only one. This block takes it away for the
  // length of one transaction, writes the row a legacy database could already hold, and asks the
  // function itself. Nothing here survives the ROLLBACK.
  await client.query('BEGIN');
  try {
    await client.query('ALTER TABLE asset_licenses DROP CONSTRAINT ck_license_type_refused');
    for (const type of REFUSED) {
      const id = await licence(type);
      await approve(id);
      const status = await client.query<{ verification_status: string }>(
        'SELECT verification_status FROM asset_licenses WHERE id = $1',
        [id],
      );
      assert.equal(
        status.rows[0].verification_status,
        'verified',
        `${type} was approved on purpose`,
      );
      assert.equal(await approved(id), false, `${type} must not be approved`);
    }
  } finally {
    await client.query('ROLLBACK');
  }
});

test('a refused licence cannot publish content even without the CHECK, and an allowed one can', async () => {
  const allowedId = await licence('CC-BY-4.0');
  await approve(allowedId);
  const publishAllowed = await client.query(
    `INSERT INTO media_assets (storage_key, mime_type, byte_size, checksum_sha256, status, license_id)
     VALUES ('k/licence-allowed', 'image/webp', 1, repeat('b', 64), 'published', $1) RETURNING id`,
    [allowedId],
  );
  assert.ok(publishAllowed.rows[0].id, 'an approved CC-BY-4.0 licence publishes');

  await client.query('BEGIN');
  try {
    await client.query('ALTER TABLE asset_licenses DROP CONSTRAINT ck_license_type_refused');
    const refusedId = await licence('CC-BY-SA-4.0');
    await approve(refusedId);
    await assert.rejects(
      () =>
        client.query(
          `INSERT INTO media_assets (storage_key, mime_type, byte_size, checksum_sha256, status, license_id)
           VALUES ('k/licence-refused', 'image/webp', 1, repeat('c', 64), 'published', $1)`,
          [refusedId],
        ),
      /licence .* is missing or not approved/,
      'the publish trigger must refuse content under a CC-BY-SA licence',
    );
  } finally {
    await client.query('ROLLBACK');
  }
});

test('order 068: a 3d licence may carry CC-BY-SA, and a 2d one still may not', async () => {
  const threeD = await licence('CC-BY-SA-4.0', true, '3d');
  await approve(threeD);
  assert.equal(await approved(threeD), true, 'a verified 3d ShareAlike licence is approved');

  await assert.rejects(
    () => licence('CC-BY-SA-4.0', true, '2d'),
    (err: Error & { constraint?: string }) => err.constraint === 'ck_license_type_refused',
    'the 2D half of the policy still refuses ShareAlike',
  );
});

test('order 068: NC and ND stay refused for a 3d licence', async () => {
  for (const type of ['CC-BY-NC-4.0', 'CC-BY-ND-4.0', 'CC-BY-NC-SA-4.0']) {
    await assert.rejects(
      () => licence(type, true, '3d'),
      (err: Error & { constraint?: string }) => err.constraint === 'ck_license_type_refused',
      `${type} must be refused for 3d as well`,
    );
  }
});

test('order 068: a licence only backs the kind it is scoped for', async () => {
  // The scope is not a label: license_guard() reads it, so a 3d licence cannot back a 2d asset
  // and a 2d licence cannot back a 3d one. This is what stops a ShareAlike licence reaching an
  // image by being marked '3d'.
  const threeD = await licence('CC-BY-4.0', true, '3d');
  await assert.rejects(
    () =>
      client.query(
        `INSERT INTO media_assets (id, storage_key, mime_type, byte_size, checksum_sha256, license_id)
         VALUES ('30000000-0000-0000-0000-000000000001', 'evidence/scope-2d.png', 'image/png', 1, repeat('b', 64), $1)`,
        [threeD],
      ),
    /needs a 2d licence/,
  );

  const twoD = await licence('CC-BY-4.0', true, '2d');
  await assert.rejects(
    () =>
      client.query(
        `INSERT INTO assets_3d (id, kind, media_asset_id, license_id)
         VALUES ('30000000-0000-0000-0000-000000000002', 'body', $1, $2)`,
        [EVIDENCE, twoD],
      ),
    /needs a 3d licence/,
  );
});

test('the single-argument helpers are the 2D rule, so a bare call still refuses ShareAlike', async () => {
  const row = await client.query<{ allowed: boolean; refused: boolean }>(
    `SELECT license_type_is_allowed('CC-BY-SA-4.0') AS allowed,
            license_type_is_refused('CC-BY-SA-4.0') AS refused`,
  );
  assert.equal(row.rows[0].allowed, false);
  assert.equal(row.rows[0].refused, true);
  // The 3D half answers the other way, which is the whole point of the split.
  const threeD = await client.query<{ allowed: boolean }>(
    `SELECT license_type_is_allowed('CC-BY-SA-4.0', '3d') AS allowed`,
  );
  assert.equal(threeD.rows[0].allowed, true);
});

test('the two helper functions agree with the policy module', async () => {
  const { rows } = await client.query<{ type: string; refused: boolean; allowed: boolean }>(
    `SELECT t AS type, license_type_is_refused(t) AS refused, license_type_is_allowed(t) AS allowed
       FROM unnest($1::text[]) AS t`,
    [[...ALLOWED, 'project_generated', ...REFUSED, 'proprietary-source', 'per-file', 'unknown']],
  );
  for (const row of rows) {
    if (REFUSED.includes(row.type)) {
      assert.equal(row.refused, true, `${row.type} must be refused`);
      assert.equal(row.allowed, false, `${row.type} must not be allowed`);
    } else if (ALLOWED.includes(row.type) || row.type === 'project_generated') {
      assert.equal(row.refused, false, `${row.type} must not be refused`);
      assert.equal(row.allowed, true, `${row.type} must be allowed`);
    } else {
      assert.equal(row.refused, false, `${row.type} is not a refused class`);
      assert.equal(row.allowed, false, `${row.type} is not on the allow-list`);
    }
  }
});
