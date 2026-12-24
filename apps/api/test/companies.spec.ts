import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp, createUser, pool, v1 } from './helpers';

const PW = 'test-password-fake-000';

/** A calendar day `days` from UTC's today. Safe away from the UTC/Cairo day boundary. */
function inDays(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The calendar day after a `YYYY-MM-DD` the API returned, counted in the API's own
 * calendar rather than UTC's.
 *
 * `inDays(1)` is UTC's tomorrow. The API's "today" is Africa/Cairo's, and between
 * 22:00 and 24:00 UTC those are the same day - so a follow-up dated today was read
 * as due rather than overdue and this suite failed for two hours every night. The
 * day after "today" only means anything when it is counted from the same calendar
 * the API answered with.
 */
function dayAfter(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * WP17 (0015): the company CRM, beyond the contract's one-of-each.
 *
 * The seeded database holds the ten companies and the twelve touches the contact log
 * records, so these tests read real rows. They write only rows of their own - touches
 * at `@wp17.test` and follow-ups for audi and kia - and remove both in afterAll, so a
 * later spec sees the database the seed built.
 */
describe('company outreach CRM', () => {
  let app: INestApplication;
  const p = pool();
  let adminTok: string;
  const as = () => ({ Authorization: `Bearer ${adminTok}` });
  const http = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createApp();
    await createUser(p, 'wp17-admin@example.test', PW, { role: 'admin' });
    adminTok = (
      await request(http())
        .post(v1('/auth/login'))
        .set('X-Forwarded-For', '10.17.0.1')
        .send({ email: 'wp17-admin@example.test', password: PW })
        .expect(200)
    ).body.access as string;
  }, 120_000);

  afterAll(async () => {
    await p.query(`DELETE FROM company_outreach WHERE contact LIKE '%@wp17.test'`);
    await p.query(
      `DELETE FROM company_outreach WHERE kind = 'follow_up' AND company_id IN ('audi','kia')`,
    );
    await p.end();
    await app.close();
  });

  it('reads the ten seeded companies with their rights as the registry records them', async () => {
    const res = await request(http()).get(v1('/admin/companies')).set(as()).expect(200);
    expect(res.body.total).toBe(10);
    expect(res.body.on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const bmw = res.body.items.find((c: { id: string }) => c.id === 'bmw');
    const mercedes = res.body.items.find((c: { id: string }) => c.id === 'mercedes-benz');
    expect(bmw.dataRights).toBe('pending');
    // Mercedes-Benz refused its images and its 3D models on 2026-12-09; the data stayed.
    expect(mercedes.dataRights).toBe('allowed');
    expect(mercedes.imageRights).toBe('rejected');
    expect(mercedes.model3dRights).toBe('rejected');
    expect(mercedes.outreachStatus).toBe('rejected');
    // Every company is connected to the outreach record, so none is uncontacted.
    expect(res.body.items.every((c: { state: string }) => c.state !== 'not_contacted')).toBe(true);
    expect(res.body.items.every((c: { touchCount: number }) => c.touchCount > 0)).toBe(true);
  });

  it('searches the English and the Arabic name, and pages the result', async () => {
    const en = await request(http())
      .get(v1('/admin/companies?search=Mercedes'))
      .set(as())
      .expect(200);
    expect(en.body.total).toBe(1);
    expect(en.body.items[0].id).toBe('mercedes-benz');
    const ar = await request(http()).get(v1('/admin/companies?search=لكزس')).set(as()).expect(200);
    expect(ar.body.total).toBe(1);
    expect(ar.body.items[0].id).toBe('lexus');
    const page = await request(http())
      .get(v1('/admin/companies?page=2&pageSize=4'))
      .set(as())
      .expect(200);
    expect(page.body.total).toBe(10);
    expect(page.body.items).toHaveLength(4);
  });

  it('a follow-up dated today is due, and the day after it is overdue', async () => {
    const today = (await request(http()).get(v1('/admin/companies')).set(as()).expect(200)).body
      .on as string;
    await request(http())
      .post(v1('/admin/companies/audi/follow-up'))
      .set(as())
      .send({ dueOn: today, reason: 'No reply to the request of 2026-12-08.' })
      .expect(200);

    const due = await request(http())
      .get(v1('/admin/companies?search=Audi&view=follow_up_due'))
      .set(as())
      .expect(200);
    expect(due.body.total).toBe(1);
    expect(due.body.items[0].nextFollowUpOn).toBe(today);

    const tomorrow = dayAfter(today);
    const overdue = await request(http())
      .get(v1(`/admin/companies?search=Audi&view=follow_up_overdue&on=${tomorrow}`))
      .set(as())
      .expect(200);
    expect(overdue.body.total).toBe(1);

    const queue = await request(http())
      .get(v1(`/admin/companies/outreach/queue?on=${tomorrow}`))
      .set(as())
      .expect(200);
    const audi = queue.body.items.find((i: { companyId: string }) => i.companyId === 'audi');
    expect(audi).toEqual({
      companyId: 'audi',
      nameEn: 'Audi',
      dueOn: today,
      reason: 'No reply to the request of 2026-12-08.',
      state: 'follow_up_overdue',
    });
  });

  it('a second follow-up replaces the first: one company, one date', async () => {
    const later = inDays(9);
    const res = await request(http())
      .post(v1('/admin/companies/audi/follow-up'))
      .set(as())
      .send({ dueOn: later, reason: 'Second attempt, three weeks after the first.' })
      .expect(200);
    expect(res.body.dueOn).toBe(later);
    const detail = await request(http()).get(v1('/admin/companies/audi')).set(as()).expect(200);
    expect(detail.body.followUp.dueOn).toBe(later);
    const rows = await p.query(
      `SELECT count(*)::int AS n FROM company_outreach WHERE company_id = 'audi' AND kind = 'follow_up'`,
    );
    expect(rows.rows[0].n).toBe(1);
  });

  it('a reply is a touch: it moves the last touch and is kept as inbound', async () => {
    const before = await request(http()).get(v1('/admin/companies/kia')).set(as()).expect(200);
    const sent = await request(http())
      .post(v1('/admin/companies/kia/touches'))
      .set(as())
      .send({
        direction: 'inbound',
        channel: 'email',
        occurredOn: inDays(-1),
        contact: 'reply@wp17.test',
        subject: 'AW: Permission request',
        notes: 'They asked for the demo before deciding.',
      })
      .expect(201);
    expect(sent.body.direction).toBe('inbound');
    const after = await request(http()).get(v1('/admin/companies/kia')).set(as()).expect(200);
    expect(after.body.touchCount).toBe(before.body.touchCount + 1);
    expect(after.body.lastTouchOn).toBe(inDays(-1));
    expect(after.body.touches[0].contact).toBe('reply@wp17.test');
  });

  it('the same message to the same address on the same day is refused once', async () => {
    const body = {
      direction: 'outbound',
      channel: 'email',
      occurredOn: inDays(-2),
      contact: 'duplicate@wp17.test',
    };
    await request(http())
      .post(v1('/admin/companies/lexus/touches'))
      .set(as())
      .send(body)
      .expect(201);
    const again = await request(http())
      .post(v1('/admin/companies/lexus/touches'))
      .set(as())
      .send(body)
      .expect(400);
    expect(again.body.code).toBe('DUPLICATE_TOUCH');
  });

  it('a touch dated ahead is refused, and nothing is written', async () => {
    const res = await request(http())
      .post(v1('/admin/companies/lexus/touches'))
      .set(as())
      .send({
        direction: 'outbound',
        channel: 'email',
        occurredOn: inDays(2),
        contact: 'planned@wp17.test',
      })
      .expect(400);
    expect(res.body.code).toBe('TOUCH_IN_FUTURE');
    const rows = await p.query(
      `SELECT count(*)::int AS n FROM company_outreach WHERE contact = 'planned@wp17.test'`,
    );
    expect(rows.rows[0].n).toBe(0);
  });

  it('an unknown company is a 404 on every route that writes', async () => {
    await request(http())
      .post(v1('/admin/companies/not-a-company/touches'))
      .set(as())
      .send({
        direction: 'outbound',
        channel: 'email',
        occurredOn: inDays(-1),
        contact: 'x@wp17.test',
      })
      .expect(404);
    await request(http())
      .post(v1('/admin/companies/not-a-company/follow-up'))
      .set(as())
      .send({ dueOn: inDays(5), reason: 'No reply.' })
      .expect(404);
    await request(http()).get(v1('/admin/companies/not-a-company')).set(as()).expect(404);
  });

  it('the queue is ordered by the day it is due', async () => {
    await request(http())
      .post(v1('/admin/companies/kia/follow-up'))
      .set(as())
      .send({ dueOn: inDays(4), reason: 'Second attempt.' })
      .expect(200);
    const queue = await request(http())
      .get(v1(`/admin/companies/outreach/queue?on=${inDays(30)}`))
      .set(as())
      .expect(200);
    const due = queue.body.items.map((i: { dueOn: string }) => i.dueOn);
    expect([...due].sort()).toEqual(due);
    // Audi's date was moved to nine days out in the test above, Kia's is four: the
    // queue is the day it is due, not the order the companies were written in.
    const audi = queue.body.items.findIndex((i: { companyId: string }) => i.companyId === 'audi');
    const kia = queue.body.items.findIndex((i: { companyId: string }) => i.companyId === 'kia');
    expect(kia).toBeLessThan(audi);
    expect(queue.body.items[kia].dueOn).toBe(inDays(4));
    expect(queue.body.items[audi].dueOn).toBe(inDays(9));
  });
});
