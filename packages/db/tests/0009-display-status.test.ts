import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { PGlite } from '@electric-sql/pglite';
import { CAR_FIXTURE, migratedDb } from './pglite';

/**
 * Migration 0009 adds the display axis to vehicle_images. These tests run the
 * real migration files on a throwaway PostgreSQL and assert the behaviour the
 * order asks for: nothing is displayed by default, `displayed` needs a stated
 * reason, and the audit table exists to record each decision.
 *
 * The chain is applied once for the file; every test puts the one picture back
 * on its default first, so a failure in one test cannot colour the next.
 */
let db: PGlite;

before(async () => {
  db = await migratedDb();
  await db.exec(CAR_FIXTURE);
});

after(async () => {
  await db.close();
});

async function resetPicture(): Promise<void> {
  await db.exec(`UPDATE vehicle_images
                 SET display_status = 'not_displayed',
                     display_status_reason = NULL,
                     display_status_updated_by = NULL`);
}

test('0009: a picture added now is not displayed, and says so', async () => {
  await resetPicture();
  await db.exec(`INSERT INTO vehicle_images (production_year_id, media_asset_id, view_type)
                 SELECT production_year_id, media_asset_id, 'interior' FROM vehicle_images LIMIT 1`);

  const { rows } = await db.query<{
    display_status: string;
    display_status_reason: string | null;
    display_status_updated_at: string | null;
    display_status_updated_by: string | null;
  }>(`SELECT display_status, display_status_reason, display_status_updated_at, display_status_updated_by
      FROM vehicle_images ORDER BY created_at DESC LIMIT 1`);

  assert.equal(rows[0].display_status, 'not_displayed');
  assert.equal(rows[0].display_status_reason, null);
  assert.equal(rows[0].display_status_updated_by, null);
  assert.ok(rows[0].display_status_updated_at, 'the decision time is stamped on insert');

  await db.exec("DELETE FROM vehicle_images WHERE view_type = 'interior'");
});

test('0009: the display state is exactly the three the order names', async () => {
  const { rows } = await db.query<{ label: string }>(
    `SELECT e.enumlabel AS label FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
     WHERE t.typname = 'image_display_status' ORDER BY e.enumsortorder`,
  );
  assert.deepEqual(
    rows.map((row) => row.label),
    ['not_displayed', 'displayed', 'withheld'],
  );
});

test('0009: a picture cannot be displayed without a reason', async () => {
  await resetPicture();

  await assert.rejects(
    db.exec("UPDATE vehicle_images SET display_status = 'displayed'"),
    /ck_vehicle_images_displayed_reason/,
  );
  await assert.rejects(
    db.exec(
      "UPDATE vehicle_images SET display_status = 'displayed', display_status_reason = '   '",
    ),
    /ck_vehicle_images_displayed_reason/,
  );

  const { rows } = await db.query<{ display_status: string }>(
    'SELECT display_status FROM vehicle_images',
  );
  assert.equal(rows[0].display_status, 'not_displayed', 'a refused update leaves the row alone');
});

test('0009: a displayed picture keeps the reason it was displayed for', async () => {
  await resetPicture();
  await db.exec(`UPDATE vehicle_images
                 SET display_status = 'displayed',
                     display_status_reason = 'owner approved the licensed photograph, 11 December 2026',
                     display_status_updated_by = 'owner'`);

  const { rows } = await db.query<{
    display_status: string;
    display_status_reason: string;
    display_status_updated_by: string;
  }>('SELECT display_status, display_status_reason, display_status_updated_by FROM vehicle_images');
  assert.equal(rows[0].display_status, 'displayed');
  assert.equal(
    rows[0].display_status_reason,
    'owner approved the licensed photograph, 11 December 2026',
  );
  assert.equal(rows[0].display_status_updated_by, 'owner');
});

test('0009: withheld and not_displayed need no reason', async () => {
  await resetPicture();

  await db.exec("UPDATE vehicle_images SET display_status = 'withheld'");
  let rows = await db.query<{ display_status: string }>(
    'SELECT display_status FROM vehicle_images',
  );
  assert.equal(rows.rows[0].display_status, 'withheld');

  await db.exec("UPDATE vehicle_images SET display_status = 'not_displayed'");
  rows = await db.query<{ display_status: string }>('SELECT display_status FROM vehicle_images');
  assert.equal(rows.rows[0].display_status, 'not_displayed');
});

test('0009: the displayed rows are the only ones in the serving index', async () => {
  const { rows } = await db.query<{ indexdef: string }>(
    `SELECT indexdef FROM pg_indexes
     WHERE schemaname = 'public' AND indexname = 'ix_vehicle_images_displayed'`,
  );
  assert.equal(rows.length, 1);
  assert.match(rows[0].indexdef, /WHERE \(display_status = 'displayed'::image_display_status\)/);
});

test('0009: the audit table records a decision and follows the picture', async () => {
  await db.exec(`INSERT INTO vehicle_images (production_year_id, media_asset_id, view_type)
                 SELECT production_year_id, media_asset_id, 'detail' FROM vehicle_images LIMIT 1`);
  const image = await db.query<{ id: string }>(
    "SELECT id FROM vehicle_images WHERE view_type = 'detail'",
  );
  const imageId = image.rows[0].id;

  await db.query(
    `INSERT INTO vehicle_images_display_audit (vehicle_image_id, old_status, new_status, reason, actor)
     VALUES ($1, NULL, 'displayed', 'owner approved the licensed photograph', 'owner')`,
    [imageId],
  );
  const audit = await db.query<{
    old_status: string | null;
    new_status: string;
    actor: string;
    at: string;
  }>(
    'SELECT old_status, new_status, actor, at FROM vehicle_images_display_audit WHERE vehicle_image_id = $1',
    [imageId],
  );
  assert.equal(audit.rows.length, 1);
  assert.equal(audit.rows[0].old_status, null);
  assert.equal(audit.rows[0].new_status, 'displayed');
  assert.equal(audit.rows[0].actor, 'owner');
  assert.ok(audit.rows[0].at, 'the decision time is stamped');

  await assert.rejects(
    db.query(
      `INSERT INTO vehicle_images_display_audit (vehicle_image_id, new_status, actor)
       VALUES ($1, NULL, 'owner')`,
      [imageId],
    ),
    /new_status/,
  );
  await assert.rejects(
    db.query(
      `INSERT INTO vehicle_images_display_audit (vehicle_image_id, new_status)
       VALUES ($1, 'withheld')`,
      [imageId],
    ),
    /actor/,
  );

  await db.query('DELETE FROM vehicle_images WHERE id = $1', [imageId]);
  const remaining = await db.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM vehicle_images_display_audit',
  );
  assert.equal(remaining.rows[0].n, 0, 'the history of a deleted picture goes with it');
});

test('0009: the audit read is indexed per picture, newest first', async () => {
  const { rows } = await db.query<{ indexdef: string }>(
    `SELECT indexdef FROM pg_indexes
     WHERE schemaname = 'public' AND indexname = 'ix_vimg_display_audit_image_at'`,
  );
  assert.equal(rows.length, 1);
  assert.match(rows[0].indexdef, /\(vehicle_image_id, at DESC\)/);
});
