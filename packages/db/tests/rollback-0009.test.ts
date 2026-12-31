import assert from 'node:assert/strict';
import test from 'node:test';
import { CAR_FIXTURE, downSql, migratedDb, upSql } from './pglite';

const FILE = '0009_add_display_status.sql';

/**
 * The down migration has to give back exactly the table 0008 left: the display
 * columns, their CHECK, the serving index, the audit table and the enum all go,
 * the pictures stay, and applying the migration again afterwards works.
 */
test('0009: the down migration restores the table and loses no picture', async (t) => {
  const db = await migratedDb();
  t.after(() => db.close());
  await db.exec(CAR_FIXTURE);
  await db.exec(`UPDATE vehicle_images
                 SET display_status = 'displayed',
                     display_status_reason = 'owner approved the licensed photograph'`);
  await db.query(
    `INSERT INTO vehicle_images_display_audit (vehicle_image_id, new_status, actor)
     SELECT id, 'displayed', 'owner' FROM vehicle_images`,
  );

  await db.exec(downSql(FILE));

  const columns = await db.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'vehicle_images'
       AND column_name LIKE 'display\\_status%'`,
  );
  assert.deepEqual(columns.rows, [], 'every display column is gone');

  const type = await db.query(`SELECT 1 FROM pg_type WHERE typname = 'image_display_status'`);
  assert.equal(type.rows.length, 0, 'the enum is gone');

  const auditTable = await db.query<{ t: string | null }>(
    `SELECT to_regclass('public.vehicle_images_display_audit')::text AS t`,
  );
  assert.equal(auditTable.rows[0].t, null, 'the audit table is gone');

  const indexes = await db.query<{ indexname: string }>(
    `SELECT indexname FROM pg_indexes
     WHERE schemaname = 'public'
       AND indexname IN ('ix_vehicle_images_displayed', 'ix_vimg_display_audit_image_at')`,
  );
  assert.deepEqual(indexes.rows, [], 'both indexes are gone');

  const pictures = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM vehicle_images');
  assert.equal(pictures.rows[0].n, 1, 'the picture itself is untouched');
  /* Later migrations seed media_assets rows of their own, so the count that
     means "untouched" is the fixture's row, not the whole table. */
  const media = await db.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM media_assets WHERE storage_key = 'images/vehicles/fixture.jpg'",
  );
  assert.equal(media.rows[0].n, 1, 'the media file row is untouched');
});

test('0009: applying it again after a rollback lands on the same defaults', async (t) => {
  const db = await migratedDb();
  t.after(() => db.close());
  await db.exec(CAR_FIXTURE);

  await db.exec(downSql(FILE));
  await db.exec(upSql(FILE));

  const { rows } = await db.query<{ display_status: string; display_status_reason: string | null }>(
    'SELECT display_status, display_status_reason FROM vehicle_images',
  );
  assert.equal(rows[0].display_status, 'not_displayed');
  assert.equal(rows[0].display_status_reason, null);

  await assert.rejects(
    db.exec("UPDATE vehicle_images SET display_status = 'displayed'"),
    /ck_vehicle_images_displayed_reason/,
    'the CHECK comes back with the column',
  );
});
