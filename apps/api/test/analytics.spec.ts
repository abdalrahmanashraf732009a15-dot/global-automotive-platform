import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, createUser, LogCapture, pool } from './helpers';
import { AnalyticsService } from '../src/analytics/analytics.service';
import { validateProps } from '../src/analytics/events';

/**
 * Phase K ingest and report, over real HTTP against the real PostgreSQL database
 * (the app's own pipeline: ValidationPipe, guards, throttler, the migration's
 * constraints). Nothing here calls the service directly except the clock pin, which
 * exists to prove the session hash rotates by day.
 */

const PW = 'test-password-fake-000';
let ipCounter = 0;
const fwd = () => `10.77.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

type Sent = {
  name: string;
  eventId?: string;
  occurredAt?: string;
  locale?: 'ar' | 'en';
  route?: string;
  sessionId?: string;
  props?: Record<string, unknown>;
};

function event(over: Partial<Sent> = {}) {
  return {
    name: 'catalog_view',
    eventId: randomUUID(),
    occurredAt: new Date().toISOString(),
    locale: 'ar',
    route: '/cars',
    sessionId: randomUUID(),
    props: { result_count: 5 },
    ...over,
  };
}

describe('analytics (Phase K)', () => {
  let app: INestApplication;
  let db: Pool;
  let logs: LogCapture;
  let adminTok: string;
  let userTok: string;

  const post = (events: unknown[], ip = fwd()) =>
    request(app.getHttpServer())
      .post('/analytics/events')
      .set('X-Forwarded-For', ip)
      .send({ events });

  beforeAll(async () => {
    logs = new LogCapture();
    app = await createApp({}, logs);
    db = pool();
    await createUser(db, 'k-admin@example.test', PW, { role: 'admin' });
    await createUser(db, 'k-user@example.test', PW, { role: 'user' });
    const login = async (email: string) =>
      (
        await request(app.getHttpServer())
          .post('/auth/login')
          .set('X-Forwarded-For', fwd())
          .send({ email, password: PW })
          .expect(200)
      ).body.access as string;
    adminTok = await login('k-admin@example.test');
    userTok = await login('k-user@example.test');
  });

  afterAll(async () => {
    await db.end();
    await app.close();
  });

  it('accepts a batch and stores the event with a hashed session, not the session id', async () => {
    const sessionId = randomUUID();
    const e = event({ sessionId, props: { result_count: 5, filtered: true } });
    const res = await post([e]).expect(202);
    expect(res.body).toEqual({ accepted: 1, duplicates: 0, enabled: true });

    const stored = await db.query<{
      event_name: string;
      route: string;
      locale: string;
      session_hash: Buffer;
      props: Record<string, unknown>;
    }>(
      'SELECT event_name, route, locale, session_hash, props FROM analytics_events WHERE event_id = $1',
      [e.eventId],
    );
    expect(stored.rowCount).toBe(1);
    const row = stored.rows[0];
    expect(row.event_name).toBe('catalog_view');
    expect(row.route).toBe('/cars');
    expect(row.locale).toBe('ar');
    expect(row.props).toEqual({ result_count: 5, filtered: true });
    expect(row.session_hash.length).toBe(16);
    expect(row.session_hash.toString('utf8')).not.toContain(sessionId);
    expect(row.session_hash.toString('hex')).not.toContain(sessionId.replace(/-/g, ''));
  });

  it('rejects an event name outside the closed vocabulary', async () => {
    const res = await post([event({ name: 'page_hit' as never })]).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('rejects a property the event does not allow, and stores nothing from that batch', async () => {
    const bad = event({ props: { result_count: 5, referrer: 'https://example.test' } });
    const res = await post([bad]).expect(400);
    expect(res.body.code).toBe('ANALYTICS_PROP_REJECTED');
    expect(JSON.stringify(res.body.details)).toContain('referrer');
    const n = await db.query('SELECT 1 FROM analytics_events WHERE event_id = $1', [bad.eventId]);
    expect(n.rowCount).toBe(0);
  });

  it('rejects a search query as free text: search_performed carries no query field', async () => {
    const withText = event({
      name: 'search_performed',
      props: { query: 'محمد احمد', query_length: 9, result_count: 0, surface: 'catalogue' },
    });
    const res = await post([withText]).expect(400);
    expect(res.body.code).toBe('ANALYTICS_PROP_REJECTED');
    expect(JSON.stringify(res.body.details)).toContain('query');

    // The same event without the text is accepted.
    await post([
      event({
        name: 'search_performed',
        props: { query_length: 9, result_count: 0, surface: 'catalogue' },
      }),
    ]).expect(202);
  });

  it('rejects an unknown top-level field instead of ignoring it', async () => {
    const res = await post([{ ...event(), email: 'someone@example.test' }]).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('rejects a route that is a URL or carries a query string', async () => {
    for (const route of ['/cars?q=secret', 'https://example.test/cars', '/cars/<script>']) {
      await post([event({ route })]).expect(400);
    }
  });

  it('rejects a batch larger than 20 events', async () => {
    const batch = Array.from({ length: 21 }, () => event());
    await post(batch).expect(400);
  });

  it('deduplicates a retried event and keeps the first one', async () => {
    const e = event();
    await post([e]).expect(202);
    const again = await post([e]).expect(202);
    expect(again.body).toEqual({ accepted: 0, duplicates: 1, enabled: true });
    const rows = await db.query('SELECT 1 FROM analytics_events WHERE event_id = $1', [e.eventId]);
    expect(rows.rowCount).toBe(1);
  });

  it('clamps a client clock that is far in the future', async () => {
    const e = event({ occurredAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString() });
    await post([e]).expect(202);
    const row = await db.query<{ drift_seconds: string }>(
      `SELECT EXTRACT(EPOCH FROM (occurred_at - now()))::text AS drift_seconds
         FROM analytics_events WHERE event_id = $1`,
      [e.eventId],
    );
    // Clamped to at most five minutes ahead of the server clock.
    expect(Number(row.rows[0].drift_seconds)).toBeLessThanOrEqual(5 * 60 + 5);
    expect(Number(row.rows[0].drift_seconds)).toBeGreaterThan(-60);
  });

  it('rotates the session hash by day: the same session id cannot be linked across days', async () => {
    const svc = app.get(AnalyticsService);
    const sessionId = randomUUID();
    const dayOne = new Date('2026-11-20T09:00:00.000Z');
    const dayTwo = new Date('2026-11-21T09:00:00.000Z');

    jest.spyOn(svc, 'now').mockReturnValue(dayOne);
    const first = event({ sessionId, occurredAt: dayOne.toISOString() });
    await post([first]).expect(202);

    jest.spyOn(svc, 'now').mockReturnValue(dayTwo);
    const second = event({ sessionId, occurredAt: dayTwo.toISOString() });
    await post([second]).expect(202);
    jest.restoreAllMocks();

    const rows = await db.query<{ session_hash: Buffer }>(
      'SELECT session_hash FROM analytics_events WHERE event_id = ANY($1::uuid[]) ORDER BY id',
      [[first.eventId, second.eventId]],
    );
    expect(rows.rowCount).toBe(2);
    expect(rows.rows[0].session_hash.equals(rows.rows[1].session_hash)).toBe(false);
  });

  it('stores no IP address and no user agent', async () => {
    const e = event();
    const ip = '203.0.113.9';
    const ua = 'PhaseK-Test-Agent/1.0 (ip-check)';
    await request(app.getHttpServer())
      .post('/analytics/events')
      .set('X-Forwarded-For', ip)
      .set('User-Agent', ua)
      .set('Cookie', 'gap_an_sid=should-not-be-stored')
      .send({ events: [e] })
      .expect(202);

    const all = await db.query<{ row: string }>(
      `SELECT row_to_json(t)::text AS row FROM (
         SELECT event_name, locale, route, encode(session_hash,'hex') AS session_hash,
                props::text AS props, occurred_at::text AS occurred_at, occurred_day::text AS occurred_day
         FROM analytics_events WHERE event_id = $1
       ) t`,
      [e.eventId],
    );
    const text = all.rows[0].row;
    expect(text).not.toContain(ip);
    expect(text).not.toContain('PhaseK-Test-Agent');
    expect(text).not.toContain('should-not-be-stored');
    // The request log does not carry the client address either.
    expect(logs.text()).not.toContain(ip);
  });

  it('serves the report to an admin only, and the numbers match what was ingested', async () => {
    await request(app.getHttpServer()).get('/analytics/report').expect(401);
    await request(app.getHttpServer())
      .get('/analytics/report')
      .set('Authorization', `Bearer ${userTok}`)
      .expect(403);

    const vehicleId = randomUUID();
    const sessionA = randomUUID();
    const sessionB = randomUUID();
    await post([
      event({
        name: 'vehicle_view',
        sessionId: sessionA,
        route: '/cars/[id]',
        props: { vehicle_id: vehicleId },
      }),
      event({
        name: 'vehicle_view',
        sessionId: sessionB,
        route: '/cars/[id]',
        props: { vehicle_id: vehicleId },
      }),
      event({
        name: 'studio_start',
        sessionId: sessionA,
        route: '/studio',
        props: { webgl: true },
      }),
    ]).expect(202);

    const res = await request(app.getHttpServer())
      .get('/analytics/report?days=7')
      .set('Authorization', `Bearer ${adminTok}`)
      .expect(200);

    const report = res.body as {
      window: { days: number; timezone: string };
      totals: { events_by_name: Record<string, number> };
      active_sessions_daily: { day: string; sessions: number; events: number }[];
      vehicles: { viewed: { vehicle_id: string; count: number }[] };
      studio: { started: number; started_sessions: number };
      returning_sessions: { available: boolean };
    };
    expect(report.window.days).toBe(7);
    expect(report.window.timezone).toBe('Africa/Cairo');
    const viewed = report.vehicles.viewed.find((v) => v.vehicle_id === vehicleId);
    expect(viewed?.count).toBe(2);
    expect(report.totals.events_by_name.vehicle_view).toBeGreaterThanOrEqual(2);
    expect(report.studio.started).toBeGreaterThanOrEqual(1);
    expect(report.active_sessions_daily.length).toBeGreaterThan(0);
    expect(report.returning_sessions.available).toBe(false);
  });

  it('rejects a report window outside 1..365 days', async () => {
    await request(app.getHttpServer())
      .get('/analytics/report?days=0')
      .set('Authorization', `Bearer ${adminTok}`)
      .expect(400);
  });

  it('writes nothing when collection is switched off', async () => {
    const off = await createApp({ analyticsEnabled: false });
    const e = event();
    const res = await request(off.getHttpServer())
      .post('/analytics/events')
      .set('X-Forwarded-For', fwd())
      .send({ events: [e] })
      .expect(202);
    expect(res.body).toEqual({ accepted: 0, duplicates: 0, enabled: false });
    const rows = await db.query('SELECT 1 FROM analytics_events WHERE event_id = $1', [e.eventId]);
    expect(rows.rowCount).toBe(0);
    await off.close();
  });
});

describe('the closed property set (unit)', () => {
  it('accepts a declared property and refuses an undeclared one', () => {
    expect(validateProps('catalog_view', { result_count: 3 })).toEqual({
      ok: true,
      props: { result_count: 3 },
    });
    const extra = validateProps('catalog_view', { result_count: 3, q: 'text' });
    expect(extra.ok).toBe(false);
    if (!extra.ok) expect(extra.problems[0].key).toBe('q');
  });

  it('refuses a missing required property, a wrong type, and an out-of-range integer', () => {
    expect(validateProps('catalog_view', {}).ok).toBe(false);
    expect(validateProps('catalog_view', { result_count: '5' }).ok).toBe(false);
    expect(validateProps('catalog_view', { result_count: 1.5 }).ok).toBe(false);
    expect(validateProps('catalog_view', { result_count: -1 }).ok).toBe(false);
    expect(validateProps('catalog_view', { result_count: 1, filtered: 'yes' }).ok).toBe(false);
  });

  it('refuses a value outside a closed enum', () => {
    expect(validateProps('auth_event', { action: 'login', result: 'success' }).ok).toBe(true);
    expect(validateProps('auth_event', { action: 'logout', result: 'success' }).ok).toBe(false);
  });

  it('accepts only a catalogue slug for a filter value, never typed text', () => {
    expect(validateProps('filter_applied', { filter: 'make', value: 'mercedes-benz' }).ok).toBe(
      true,
    );
    for (const value of ['BMW', 'bmw 3', 'محمد', 'a'.repeat(25), '-bmw']) {
      expect(validateProps('filter_applied', { filter: 'make', value }).ok).toBe(false);
    }
    expect(validateProps('filter_applied', { filter: 'colour', value: 'red' }).ok).toBe(false);
  });

  it('accepts only a uuid for a vehicle id', () => {
    expect(validateProps('vehicle_view', { vehicle_id: randomUUID() }).ok).toBe(true);
    expect(validateProps('vehicle_view', { vehicle_id: 'bmw-m4' }).ok).toBe(false);
  });

  it('refuses a props value that is not an object, and more than eight properties', () => {
    expect(validateProps('catalog_view', ['result_count']).ok).toBe(false);
    expect(validateProps('catalog_view', 'result_count=5').ok).toBe(false);
    const many: Record<string, number> = {};
    for (let i = 0; i < 9; i += 1) many[`k${i}`] = i;
    const res = validateProps('catalog_view', many);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.problems.some((p) => p.key === '*')).toBe(true);
  });
});
