#!/usr/bin/env node
/**
 * Seed synthetic test users (TEST/DEV DATABASES ONLY).
 * Creates an admin, a moderator and two plain users with example.test emails and
 * random passwords. Passwords are printed ONCE to this console and never stored
 * anywhere in the repo. Safe to re-run: existing users keep their passwords.
 *
 * Usage: DATABASE_URL=postgres://... node apps/api/scripts/seed-test-users.mjs
 */
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import argon2 from 'argon2';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}
if (!/localhost|127\.0\.0\.1|neon|test|dev/i.test(url)) {
  console.error('Refusing: DATABASE_URL does not look like a dev/test database.');
  process.exit(1);
}

const USERS = [
  { email: 'admin@example.test', role: 'admin' },
  { email: 'moderator@example.test', role: 'moderator' },
  { email: 'user1@example.test', role: 'user' },
  { email: 'user2@example.test', role: 'user' },
];

// CI sets SEED_TEST_PASSWORD so automated tests know the credentials; locally the
// default is a random password per user, printed once below.
const FIXED = process.env.SEED_TEST_PASSWORD ?? null;

const pool = new pg.Pool({ connectionString: url });
try {
  for (const u of USERS) {
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [u.email]);
    let id = existing.rows[0]?.id;
    if (!id) {
      const password = FIXED ?? `test-${randomBytes(12).toString('base64url')}`;
      const hash = await argon2.hash(password, { type: argon2.argon2id });
      const ins = await pool.query(
        `INSERT INTO users (email, password_hash, status) VALUES ($1,$2,'active') RETURNING id`,
        [u.email, hash],
      );
      id = ins.rows[0].id;
      if (FIXED) console.log(`created ${u.email} (${u.role}) (password from SEED_TEST_PASSWORD)`);
      else console.log(`created ${u.email} (${u.role}) password: ${password}`);
    } else {
      console.log(`exists  ${u.email} (${u.role}) - password unchanged, not shown`);
    }
    await pool.query(
      `INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = $2
       ON CONFLICT DO NOTHING`,
      [id, u.role],
    );
  }
  // One synthetic post + comment so the moderation queue is never empty in dev/test.
  const author = await pool.query(`SELECT id FROM users WHERE email = 'user1@example.test'`);
  const authorId = author.rows[0]?.id;
  if (authorId) {
    const existingPost = await pool.query(
      `SELECT id FROM community_posts WHERE title = 'Synthetic seed post' LIMIT 1`,
    );
    let postId = existingPost.rows[0]?.id;
    if (!postId) {
      const ins = await pool.query(
        `INSERT INTO community_posts (user_id, post_type, title, body, visibility, status)
         VALUES ($1,'build','Synthetic seed post','Synthetic body for moderation tests','public','published')
         RETURNING id`,
        [authorId],
      );
      postId = ins.rows[0].id;
      console.log('created synthetic seed post');
    }
    const existingComment = await pool.query(
      `SELECT id FROM comments WHERE body = 'Synthetic seed comment' LIMIT 1`,
    );
    if (!existingComment.rows[0]) {
      await pool.query(
        `INSERT INTO comments (post_id, user_id, body, status)
         VALUES ($1,$2,'Synthetic seed comment','published')`,
        [postId, authorId],
      );
      console.log('created synthetic seed comment');
    }
  }
} finally {
  await pool.end();
}
console.log('done. Passwords above are shown once and are not stored anywhere.');
