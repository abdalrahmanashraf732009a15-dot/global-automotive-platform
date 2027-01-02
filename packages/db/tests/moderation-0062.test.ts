import assert from 'node:assert/strict';
import test from 'node:test';
import { downSql, migratedDb, upSql } from './pglite';

const FILE = '0062_moderation_penalties_offer_reports.sql';
const MOD = '00000000-0000-0000-0000-0000000000a1';
const USER = '00000000-0000-0000-0000-0000000000a2';
const DEALER = '00000000-0000-0000-0000-0000000000a3';
const SELLER = '00000000-0000-0000-0000-0000000000b1';
const DEF = '00000000-0000-0000-0000-0000000000c1';
const OFFER = '00000000-0000-0000-0000-0000000000d1';

/**
 * 0062 adds spam-hold columns, user_penalties and part_offer_reports. Runs
 * the real chain to 0061, seeds the smallest parents, then applies 0062 and
 * asserts the schema invariants the API relies on, plus a down/up round trip.
 */
test('0062: penalties, offer reports and spam holds hold their invariants', async (t) => {
  const db = await migratedDb('0061');
  t.after(() => db.close());
  await db.exec(upSql(FILE));

  await db.exec(`
    INSERT INTO users (id, email) VALUES
      ('${MOD}', 'mod@example.test'), ('${USER}', 'user@example.test'),
      ('${DEALER}', 'dealer@example.test');
    INSERT INTO sellers (id, user_id, display_name, status)
      VALUES ('${SELLER}', '${DEALER}', 'Dealer', 'approved');
    INSERT INTO part_definitions
      (id, fingerprint, part_type_code, market_name, manufacturer, manufacturer_number)
      VALUES ('${DEF}', repeat('a', 64), 'spark-plug', 'بوجيهات', 'NGK', 'BKR6E');
    INSERT INTO part_offers
      (id, definition_id, seller_id, price_amount, city, contact_phone, status,
       published_at, last_confirmed_at, expires_at, reviewed_at)
      VALUES ('${OFFER}', '${DEF}', '${SELLER}', 100, 'Cairo', '0100', 'published',
              now(), now(), now() + interval '30 days', now());
  `);

  // A suspension must expire; a ban may be permanent.
  await assert.rejects(
    db.query(
      `INSERT INTO user_penalties (user_id, level, reason, issued_by)
       VALUES ($1, 'suspend', 'spam', $2)`,
      [USER, MOD],
    ),
    /ck_user_penalties_suspend_expires/,
  );
  await db.query(
    `INSERT INTO user_penalties (user_id, level, reason, issued_by)
     VALUES ($1, 'ban', 'scam', $2)`,
    [USER, MOD],
  );
  await assert.rejects(
    db.query(
      `INSERT INTO user_penalties (user_id, level, reason, issued_by, expires_at)
       VALUES ($1, 'warn', 'spam', $2, now() - interval '1 day')`,
      [USER, MOD],
    ),
    /ck_user_penalties_window/,
  );

  // One open report per reporter per offer; closing it frees a re-report.
  const report = () =>
    db.query(
      `INSERT INTO part_offer_reports (offer_id, reporter_id, category, reason)
       VALUES ($1, $2, 'scam', 'طلب تحويل') RETURNING id`,
      [OFFER, USER],
    );
  const first = await report();
  await assert.rejects(report(), /ux_part_offer_reports_open/);
  await assert.rejects(
    db.query(
      `INSERT INTO part_offer_reports (offer_id, reporter_id, category, reason)
       VALUES ($1, $2, 'nonsense', 'x')`,
      [OFFER, MOD],
    ),
    /ck_part_offer_reports_category/,
  );
  await db.query(
    `UPDATE part_offer_reports
        SET status = 'resolved', resolved_by = $2, resolved_at = now()
      WHERE id = $1`,
    [(first.rows[0] as { id: string }).id, MOD],
  );
  await report();

  // Held content must carry when it was held; spam score is bounded.
  await assert.rejects(
    db.query(
      `INSERT INTO community_posts (user_id, post_type, body, status)
       VALUES ($1, 'photo', 'spam', 'held')`,
      [USER],
    ),
    /ck_community_posts_held/,
  );
  await db.query(
    `INSERT INTO community_posts (user_id, post_type, body, status, spam_score, spam_reasons, held_at)
     VALUES ($1, 'photo', 'spam', 'held', 60, '["many_links"]', now())`,
    [USER],
  );
  await assert.rejects(
    db.query(`UPDATE part_offers SET spam_score = 101 WHERE id = $1`, [OFFER]),
    /ck_part_offers_spam_score/,
  );

  // Down removes exactly what up added; up again restores it.
  await db.exec(downSql(FILE));
  const gone = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM information_schema.tables
      WHERE table_name IN ('user_penalties', 'part_offer_reports')`,
  );
  assert.equal(gone.rows[0].n, 0);
  await db.exec(upSql(FILE));
  const back = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM information_schema.tables
      WHERE table_name IN ('user_penalties', 'part_offer_reports')`,
  );
  assert.equal(back.rows[0].n, 2);
});
