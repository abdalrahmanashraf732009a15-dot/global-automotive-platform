import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, createUser, pool, v1 } from './helpers';

/**
 * WP15 (0014): the contact form and the account identity table.
 *
 * Every assertion about what was stored reads the row back out of PostgreSQL and
 * compares it with the response, so a service that answers with the right shape and
 * writes the wrong row cannot pass. Addresses are lower-cased on the way in and the
 * table refuses an upper-case one, so the check is on the stored value, not the echo.
 */

const PW = 'wp15-s5sA8T6tr6YEoK7n';
const CONTACT_LIMIT = 5; // apps/api/src/config/contact-throttle.ts default

describe('WP15 contact messages and user accounts', () => {
  let app: INestApplication;
  let db: Pool;
  let adminTok: string;
  let plainTok: string;
  let ipCounter = 0;
  /** Each case gets its own client address, so the contact rate limit is per case. */
  const ip = () => `10.44.0.${++ipCounter}`;

  beforeAll(async () => {
    app = await createApp();
    db = pool();
    await createUser(db, 'wp15-admin@example.test', PW, { role: 'admin' });
    await createUser(db, 'wp15-plain@example.test', PW);
    const login = async (email: string) =>
      (
        await request(app.getHttpServer())
          .post(v1('/auth/login'))
          .set('X-Forwarded-For', ip())
          .send({ email, password: PW })
          .expect(200)
      ).body.access as string;
    adminTok = await login('wp15-admin@example.test');
    plainTok = await login('wp15-plain@example.test');
  }, 120_000);

  afterAll(async () => {
    await db.query(`DELETE FROM contact_messages WHERE email LIKE '%@wp15.test'`);
    await db.query(`DELETE FROM user_accounts WHERE email LIKE '%@wp15.test'`);
    await db.end();
    await app.close();
  });

  const post = (body: Record<string, unknown>) =>
    request(app.getHttpServer()).post(v1('/contact')).set('X-Forwarded-For', ip()).send(body);

  describe('POST /contact', () => {
    it('stores the message and answers with the row it wrote', async () => {
      const res = await post({
        name: '  Ahmed Ashraf  ',
        email: 'Ahmed@WP15.test',
        subject: '  Missing price  ',
        body: '  The 2021 Corolla page shows no price.  ',
      }).expect(201);

      expect(res.body.status).toBe('new');
      expect(res.body.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(new Date(res.body.createdAt).toString()).not.toBe('Invalid Date');

      const { rows } = await db.query(
        `SELECT name, email, subject, body, status, created_at FROM contact_messages WHERE id = $1`,
        [res.body.id],
      );
      expect(rows).toHaveLength(1);
      // Trimmed on the way in: the table keeps the words, not the padding.
      expect(rows[0].name).toBe('Ahmed Ashraf');
      // Lower-cased: the table refuses an upper-case address, so this is the only
      // value it could hold.
      expect(rows[0].email).toBe('ahmed@wp15.test');
      expect(rows[0].subject).toBe('Missing price');
      expect(rows[0].body).toBe('The 2021 Corolla page shows no price.');
      expect(rows[0].status).toBe('new');
      expect(rows[0].created_at.toISOString()).toBe(res.body.createdAt);
    });

    it('accepts a message with no subject and stores a null, not an empty string', async () => {
      const res = await post({
        name: 'Mona',
        email: 'mona@wp15.test',
        body: 'Is there an Arabic PDF of the catalogue?',
      }).expect(201);
      const { rows } = await db.query(`SELECT subject FROM contact_messages WHERE id = $1`, [
        res.body.id,
      ]);
      expect(rows[0].subject).toBeNull();
    });

    it('refuses a body that is missing, blank, or not the right type', async () => {
      await post({ email: 'a@wp15.test', body: 'text' }).expect(400); // no name
      await post({ name: 'A', body: 'text' }).expect(400); // no email
      await post({ name: 'A', email: 'not-an-address', body: 'text' }).expect(400);
      await post({ name: 'A', email: 'a@wp15.test', body: '   ' }).expect(400); // whitespace only
      await post({ name: '   ', email: 'a@wp15.test', body: 'text' }).expect(400);
      await post({ name: 'A', email: 'a@wp15.test', body: 'text', admin: true }).expect(400); // unknown field
      await post({ name: 'A', email: 'a@wp15.test', body: 'x'.repeat(4001) }).expect(400);
      const bad = await post({ name: 'A', email: 'not-an-address', body: 'text' }).expect(400);
      expect(bad.body.code).toBe('VALIDATION_FAILED');
    });

    it('counts each client separately: one client spending its allowance does not block another', async () => {
      const busy = ip();
      const quiet = ip();
      const send = (from: string) =>
        request(app.getHttpServer())
          .post(v1('/contact'))
          .set('X-Forwarded-For', from)
          .send({ name: 'Bucket', email: 'bucket@wp15.test', body: 'per client counting' });
      for (let i = 0; i < CONTACT_LIMIT; i++) await send(busy).expect(201);
      // The busy client is now out of allowance...
      await send(busy).expect(429);
      // ...and a different client still has all of its own.
      await send(quiet).expect(201);
    }, 60_000);

    it(`is rate limited: the ${CONTACT_LIMIT + 1}th request from one client is a 429`, async () => {
      const from = ip();
      const send = () =>
        request(app.getHttpServer())
          .post(v1('/contact'))
          .set('X-Forwarded-For', from)
          .send({ name: 'Rate', email: 'rate@wp15.test', body: 'counting requests' });
      for (let i = 0; i < CONTACT_LIMIT; i++) await send().expect(201);
      const limited = await send();
      expect(limited.status).toBe(429);
      expect(limited.body.code).toBe('RATE_LIMIT_EXCEEDED');
    }, 60_000);
  });

  describe('PATCH /contact/:id/status', () => {
    const setStatus = (id: string, body: Record<string, unknown>, token = adminTok) =>
      request(app.getHttpServer())
        .patch(v1(`/contact/${id}/status`))
        .set('Authorization', `Bearer ${token}`)
        .send(body);
    let id: string;
    beforeAll(async () => {
      id = (
        await post({ name: 'Handler', email: 'handler@wp15.test', body: 'close me' }).expect(201)
      ).body.id;
    });

    it('records who picked the message up and when, then keeps the first handler on close', async () => {
      const picked = await setStatus(id, { status: 'in_progress' }).expect(200);
      expect(picked.body.status).toBe('in_progress');
      expect(picked.body.handledBy).not.toBeNull();
      expect(picked.body.handledAt).not.toBeNull();
      const firstHandler = picked.body.handledBy;
      const firstAt = picked.body.handledAt;

      const closed = await setStatus(id, { status: 'closed' }).expect(200);
      expect(closed.body.status).toBe('closed');
      // The first handling is the record, not the latest touch.
      expect(closed.body.handledBy).toBe(firstHandler);
      expect(closed.body.handledAt).toBe(firstAt);

      const { rows } = await db.query(
        `SELECT status, handled_by, handled_at FROM contact_messages WHERE id = $1`,
        [id],
      );
      expect(rows[0].status).toBe('closed');
      expect(rows[0].handled_by).toBe(firstHandler);
      expect(rows[0].handled_at.toISOString()).toBe(firstAt);
    });

    it('clears the handler when a message goes back to new, so it is unread again', async () => {
      const reopened = await setStatus(id, { status: 'new' }).expect(200);
      expect(reopened.body).toMatchObject({ status: 'new', handledAt: null, handledBy: null });
      const { rows } = await db.query(
        `SELECT handled_by, handled_at FROM contact_messages WHERE id = $1`,
        [id],
      );
      expect(rows[0]).toEqual({ handled_by: null, handled_at: null });
    });

    it('refuses an unknown status, a missing message, and a caller who is not an admin', async () => {
      const bad = await setStatus(id, { status: 'done' }).expect(400);
      expect(bad.body.code).toBe('VALIDATION_FAILED');
      await setStatus(randomUUID(), { status: 'closed' }).expect(404);
      await setStatus(id, { status: 'closed' }, plainTok).expect(403);
      await request(app.getHttpServer())
        .patch(v1(`/contact/${id}/status`))
        .send({ status: 'closed' })
        .expect(401);
    });
  });

  describe('GET /contact/:id', () => {
    let id: string;
    beforeAll(async () => {
      id = (await post({ name: 'Sara', email: 'sara@wp15.test', body: 'One question' }).expect(201))
        .body.id;
    });

    it('returns the message to an admin', async () => {
      const res = await request(app.getHttpServer())
        .get(v1(`/contact/${id}`))
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(200);
      expect(res.body).toMatchObject({
        id,
        name: 'Sara',
        email: 'sara@wp15.test',
        subject: null,
        body: 'One question',
        status: 'new',
        handledAt: null,
        handledBy: null,
      });
    });

    it('refuses an anonymous caller, a non-admin, a bad id and a missing message', async () => {
      await request(app.getHttpServer())
        .get(v1(`/contact/${id}`))
        .expect(401);
      await request(app.getHttpServer())
        .get(v1(`/contact/${id}`))
        .set('Authorization', `Bearer ${plainTok}`)
        .expect(403);
      await request(app.getHttpServer())
        .get(v1(`/contact/not-a-uuid`))
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(400);
      const missing = await request(app.getHttpServer())
        .get(v1(`/contact/${randomUUID()}`))
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(404);
      expect(missing.body.code).toBe('CONTACT_MESSAGE_NOT_FOUND');
    });
  });

  describe('/accounts', () => {
    const create = (body: Record<string, unknown>) =>
      request(app.getHttpServer())
        .post(v1('/accounts'))
        .set('Authorization', `Bearer ${adminTok}`)
        .send(body);

    it('creates an account from an email address, lower-cased', async () => {
      const res = await create({ email: 'Owner@WP15.test' }).expect(201);
      expect(res.body).toMatchObject({
        email: 'owner@wp15.test',
        phone: null,
        status: 'pending',
      });
      const { rows } = await db.query(
        `SELECT email, phone, status FROM user_accounts WHERE id = $1`,
        [res.body.id],
      );
      expect(rows[0]).toEqual({ email: 'owner@wp15.test', phone: null, status: 'pending' });
    });

    it('creates an account from a phone number, and one with both', async () => {
      const phoneOnly = await create({ phone: '+201117968765' }).expect(201);
      expect(phoneOnly.body).toMatchObject({ email: null, phone: '+201117968765' });
      const both = await create({ email: 'both@wp15.test', phone: '+201117968766' }).expect(201);
      expect(both.body).toMatchObject({ email: 'both@wp15.test', phone: '+201117968766' });
    });

    it('refuses an account with no identifier, and a phone number that is not E.164', async () => {
      const none = await create({}).expect(400);
      expect(none.body.code).toBe('VALIDATION_FAILED');
      await create({ phone: '201117968765' }).expect(400);
      await create({ phone: '+20111796o765' }).expect(400);
      await create({ email: 'not-an-address' }).expect(400);
    });

    it('refuses a second account with the same email address or phone number', async () => {
      await create({ email: 'dup@wp15.test' }).expect(201);
      const dupe = await create({ email: 'DUP@wp15.test' }).expect(409);
      expect(dupe.body.code).toBe('ACCOUNT_EXISTS');
      expect(dupe.body.message).toContain('email address');
      await create({ phone: '+201117968767' }).expect(201);
      const dupePhone = await create({ phone: '+201117968767' }).expect(409);
      expect(dupePhone.body.message).toContain('phone number');
    });

    it('is staff-only, and reads an account back by id', async () => {
      const created = await create({ email: 'read@wp15.test' }).expect(201);
      const res = await request(app.getHttpServer())
        .get(v1(`/accounts/${created.body.id}`))
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(200);
      expect(res.body).toEqual(created.body);

      await request(app.getHttpServer())
        .post(v1('/accounts'))
        .send({ email: 'x@wp15.test' })
        .expect(401);
      await request(app.getHttpServer())
        .post(v1('/accounts'))
        .set('Authorization', `Bearer ${plainTok}`)
        .send({ email: 'x@wp15.test' })
        .expect(403);
      await request(app.getHttpServer())
        .get(v1(`/accounts/${created.body.id}`))
        .set('Authorization', `Bearer ${plainTok}`)
        .expect(403);
      await request(app.getHttpServer())
        .get(v1(`/accounts/${randomUUID()}`))
        .set('Authorization', `Bearer ${adminTok}`)
        .expect(404);
    });
  });
});
