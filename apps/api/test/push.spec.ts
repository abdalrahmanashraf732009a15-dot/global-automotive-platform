import { BadRequestException, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PushService } from '../src/push/push.service';
import {
  PUSH_MAX_PAYLOAD_BYTES,
  PUSH_TRANSPORT,
  PushSendOutcome,
  PushTarget,
} from '../src/push/push.transport';
import { createApp, createUser, LogCapture, pool, TEST_VAPID, testConfig, v1 } from './helpers';

/**
 * WP28 (0025): push subscriptions, notification preferences, and the send path.
 *
 * No push is sent anywhere in this file. The transport is replaced through its
 * token by one that records what it was asked to send, so every assertion about a
 * delivery is an assertion about the call, and the database assertions read the
 * rows back out of PostgreSQL rather than trusting the response.
 */

const PW = 'wp28-push-s5sA8T6tr6YEoK7n';
const endpointFor = (n: string) => `https://push.example.test/wp28/${n}`;
/** A 65-byte-point-sized p256dh (87 base64url chars) and a 16-byte auth (22). */
const KEYS = { p256dh: 'B' + 'a'.repeat(86), auth: 'c'.repeat(22) };
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Records instead of sending; `outcomes` decides what each call answers. */
class RecordingTransport {
  calls: { target: PushTarget; payload: string }[] = [];
  outcomes: PushSendOutcome[] = [];
  async send(target: PushTarget, payload: string): Promise<PushSendOutcome> {
    this.calls.push({ target, payload });
    return this.outcomes.shift() ?? { ok: true, statusCode: 201 };
  }
  reset(): void {
    this.calls = [];
    this.outcomes = [];
  }
}

/** An app whose push transport is the recorder, so a send can be inspected. */
async function appWithRecorder(
  recorder: RecordingTransport,
  over: Parameters<typeof testConfig>[0] = {},
): Promise<INestApplication> {
  const cfg = testConfig(over);
  const mod = await Test.createTestingModule({ imports: [AppModule.register(cfg)] })
    .overrideProvider(PUSH_TRANSPORT)
    .useValue(recorder)
    .compile();
  const app = mod.createNestApplication();
  configureApp(app, cfg, new LogCapture());
  await app.init();
  return app;
}

describe('WP28 push subscriptions and notification preferences', () => {
  let app: INestApplication;
  let db: Pool;
  let push: PushService;
  const recorder = new RecordingTransport();
  let tokenA: string;
  let tokenB: string;
  let userA: string;
  let userB: string;
  let ipCounter = 0;
  const ip = () => `10.88.1.${++ipCounter}`;

  beforeAll(async () => {
    app = await appWithRecorder(recorder);
    push = app.get(PushService);
    db = pool();
    userA = await createUser(db, 'wp28-a@example.test', PW);
    userB = await createUser(db, 'wp28-b@example.test', PW);
    const login = async (email: string) =>
      (
        await request(app.getHttpServer())
          .post(v1('/auth/login'))
          .set('X-Forwarded-For', ip())
          .send({ email, password: PW })
          .expect(200)
      ).body.access as string;
    tokenA = await login('wp28-a@example.test');
    tokenB = await login('wp28-b@example.test');
  }, 120_000);

  afterAll(async () => {
    await db.query(`DELETE FROM push_tokens WHERE endpoint LIKE '%/wp28/%'`);
    await db.query(`DELETE FROM notification_preferences WHERE user_id = ANY($1::uuid[])`, [
      [userA, userB],
    ]);
    await db.end();
    await app.close();
  });

  beforeEach(() => recorder.reset());

  const http = () => app.getHttpServer();
  const register = (endpoint: string, keys: object = KEYS, token = tokenA) =>
    request(http())
      .post(v1('/push/subscriptions'))
      .set(bearer(token))
      .send({ endpoint, keys, userAgent: 'wp28 test' });

  describe('GET /push/vapid-public-key', () => {
    it('serves the public key and never the private one', async () => {
      const res = await request(http()).get(v1('/push/vapid-public-key')).expect(200);
      expect(res.body).toEqual({ enabled: true, publicKey: TEST_VAPID.publicKey });
      expect(JSON.stringify(res.body)).not.toContain(TEST_VAPID.privateKey);
    });

    it('answers enabled:false when the deployment has no keys', async () => {
      const off = await createApp({ vapid: null });
      try {
        const res = await request(off.getHttpServer())
          .get(v1('/push/vapid-public-key'))
          .expect(200);
        expect(res.body).toEqual({ enabled: false, publicKey: null });
        // Nothing is attempted when there is no key pair: not "fails later", not sent.
        const service = off.get(PushService);
        expect(service.enabled).toBe(false);
        expect(await service.sendToUser(userA, 'account', { title: 't', body: 'b' })).toEqual({
          configured: false,
          skipped: 'not_configured',
          sent: 0,
          failed: 0,
          removed: 0,
        });
      } finally {
        await off.close();
      }
    });
  });

  describe('POST /push/subscriptions', () => {
    it('refuses a caller with no token', async () => {
      await request(http())
        .post(v1('/push/subscriptions'))
        .send({ endpoint: endpointFor('anon'), keys: KEYS })
        .expect(401);
    });

    it('stores the subscription against the caller and returns no key material', async () => {
      const endpoint = endpointFor('store');
      const res = await register(endpoint).expect(201);
      expect(res.body.endpoint).toBe(endpoint);
      expect(res.body.userAgent).toBe('wp28 test');
      expect(res.body.failureCount).toBe(0);
      expect(JSON.stringify(res.body)).not.toContain(KEYS.p256dh);
      expect(JSON.stringify(res.body)).not.toContain(KEYS.auth);

      const { rows } = await db.query(
        `SELECT user_id, p256dh, auth, disabled_at FROM push_tokens WHERE endpoint = $1`,
        [endpoint],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].user_id).toBe(userA);
      expect(rows[0].p256dh).toBe(KEYS.p256dh);
      expect(rows[0].auth).toBe(KEYS.auth);
      expect(rows[0].disabled_at).toBeNull();
    });

    it('updates the same endpoint instead of adding a second row', async () => {
      const endpoint = endpointFor('renew');
      const first = await register(endpoint).expect(201);
      const renewed = { p256dh: 'C' + 'd'.repeat(86), auth: 'e'.repeat(22) };
      const second = await register(endpoint, renewed).expect(201);
      expect(second.body.id).toBe(first.body.id);

      const { rows } = await db.query(`SELECT p256dh, auth FROM push_tokens WHERE endpoint = $1`, [
        endpoint,
      ]);
      expect(rows).toHaveLength(1);
      expect(rows[0].p256dh).toBe(renewed.p256dh);
      expect(rows[0].auth).toBe(renewed.auth);
    });

    it('moves an endpoint to the account now signed in on that browser', async () => {
      const endpoint = endpointFor('shared-device');
      await register(endpoint, KEYS, tokenA).expect(201);
      await register(endpoint, KEYS, tokenB).expect(201);
      const { rows } = await db.query(`SELECT user_id FROM push_tokens WHERE endpoint = $1`, [
        endpoint,
      ]);
      expect(rows).toHaveLength(1);
      expect(rows[0].user_id).toBe(userB);
      // ...and the previous owner no longer sees it.
      const listA = await request(http())
        .get(v1('/push/subscriptions'))
        .set(bearer(tokenA))
        .expect(200);
      expect(listA.body.items.map((i: { endpoint: string }) => i.endpoint)).not.toContain(endpoint);
    });

    it('refuses an http endpoint', async () => {
      await register('http://push.example.test/wp28/insecure').expect(400);
    });

    it('refuses a subscription with no usable keys', async () => {
      await request(http())
        .post(v1('/push/subscriptions'))
        .set(bearer(tokenA))
        .send({ endpoint: endpointFor('no-keys') })
        .expect(400);
      await register(endpointFor('bad-keys'), { p256dh: 'not base64url!', auth: KEYS.auth }).expect(
        400,
      );
      await register(endpointFor('short-auth'), { p256dh: KEYS.p256dh, auth: 'x' }).expect(400);
    });
  });

  describe('GET /push/subscriptions', () => {
    it('lists only the caller’s live subscriptions', async () => {
      const mine = endpointFor('list-mine');
      const theirs = endpointFor('list-theirs');
      await register(mine, KEYS, tokenA).expect(201);
      await register(theirs, KEYS, tokenB).expect(201);

      const res = await request(http())
        .get(v1('/push/subscriptions'))
        .set(bearer(tokenA))
        .expect(200);
      const endpoints = res.body.items.map((i: { endpoint: string }) => i.endpoint);
      expect(endpoints).toContain(mine);
      expect(endpoints).not.toContain(theirs);
      expect(JSON.stringify(res.body)).not.toContain(KEYS.p256dh);
    });

    it('refuses a caller with no token', async () => {
      await request(http()).get(v1('/push/subscriptions')).expect(401);
    });
  });

  describe('POST /push/subscriptions/revoke', () => {
    it('turns a subscription off, and is idempotent', async () => {
      const endpoint = endpointFor('revoke');
      await register(endpoint).expect(201);
      await request(http())
        .post(v1('/push/subscriptions/revoke'))
        .set(bearer(tokenA))
        .send({ endpoint })
        .expect(204);

      const { rows } = await db.query(
        `SELECT disabled_at, disabled_reason FROM push_tokens WHERE endpoint = $1`,
        [endpoint],
      );
      expect(rows[0].disabled_at).not.toBeNull();
      expect(rows[0].disabled_reason).toBe('user');

      // The same request again is the outcome the caller wanted, not an error.
      await request(http())
        .post(v1('/push/subscriptions/revoke'))
        .set(bearer(tokenA))
        .send({ endpoint })
        .expect(204);
      // ...and the row is no longer listed as a device.
      const list = await request(http())
        .get(v1('/push/subscriptions'))
        .set(bearer(tokenA))
        .expect(200);
      expect(list.body.items.map((i: { endpoint: string }) => i.endpoint)).not.toContain(endpoint);
    });

    it('does not reveal an endpoint that belongs to another account', async () => {
      const endpoint = endpointFor('foreign');
      await register(endpoint, KEYS, tokenB).expect(201);
      await request(http())
        .post(v1('/push/subscriptions/revoke'))
        .set(bearer(tokenA))
        .send({ endpoint })
        .expect(404);
      const { rows } = await db.query(`SELECT disabled_at FROM push_tokens WHERE endpoint = $1`, [
        endpoint,
      ]);
      expect(rows[0].disabled_at).toBeNull();
    });

    it('answers 404 for an endpoint it has never seen, and 400 for a bad body', async () => {
      await request(http())
        .post(v1('/push/subscriptions/revoke'))
        .set(bearer(tokenA))
        .send({ endpoint: endpointFor('never') })
        .expect(404);
      await request(http())
        .post(v1('/push/subscriptions/revoke'))
        .set(bearer(tokenA))
        .send({})
        .expect(400);
      await request(http())
        .post(v1('/push/subscriptions/revoke'))
        .send({ endpoint: endpointFor('never') })
        .expect(401);
    });
  });

  describe('notification preferences', () => {
    it('answers the defaults without writing a row', async () => {
      const res = await request(http())
        .get(v1('/push/preferences'))
        .set(bearer(tokenB))
        .expect(200);
      expect(res.body).toMatchObject({
        buildUpdates: true,
        communityActivity: true,
        marketplaceUpdates: true,
        productNews: false,
      });
      const { rows } = await db.query(`SELECT 1 FROM notification_preferences WHERE user_id = $1`, [
        userB,
      ]);
      expect(rows).toHaveLength(0);
    });

    it('stores a change and keeps the fields the request did not send', async () => {
      const first = await request(http())
        .post(v1('/push/preferences'))
        .set(bearer(tokenB))
        .send({ productNews: true })
        .expect(200);
      expect(first.body.productNews).toBe(true);
      expect(first.body.buildUpdates).toBe(true);

      const second = await request(http())
        .post(v1('/push/preferences'))
        .set(bearer(tokenB))
        .send({ buildUpdates: false })
        .expect(200);
      expect(second.body).toMatchObject({ buildUpdates: false, productNews: true });

      const read = await request(http())
        .get(v1('/push/preferences'))
        .set(bearer(tokenB))
        .expect(200);
      expect(read.body).toMatchObject({ buildUpdates: false, productNews: true });

      const { rows } = await db.query(
        `SELECT build_updates, product_news FROM notification_preferences WHERE user_id = $1`,
        [userB],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toEqual({ build_updates: false, product_news: true });
    });

    it('refuses a value that is not a boolean, and a field it does not know', async () => {
      await request(http())
        .post(v1('/push/preferences'))
        .set(bearer(tokenB))
        .send({ productNews: 'yes' })
        .expect(400);
      await request(http())
        .post(v1('/push/preferences'))
        .set(bearer(tokenB))
        .send({ sms: true })
        .expect(400);
      await request(http()).post(v1('/push/preferences')).send({ productNews: true }).expect(401);
      await request(http()).get(v1('/push/preferences')).expect(401);
    });
  });

  describe('the send path', () => {
    /** A clean account per case, so one case's subscriptions cannot leak into another. */
    const freshUser = async (label: string): Promise<string> =>
      createUser(db, `wp28-${label}@example.test`, PW);

    it('sends to every live subscription of one user and to nobody else', async () => {
      const user = await freshUser('send-two');
      await push.register(user, { endpoint: endpointFor('send-1'), keys: KEYS });
      await push.register(user, { endpoint: endpointFor('send-2'), keys: KEYS });
      await push.register(userB, { endpoint: endpointFor('send-other'), keys: KEYS });

      const result = await push.sendToUser(user, 'account', {
        title: 'Your build is ready',
        body: 'Open it to compare the two versions.',
        url: '/builds/123',
      });

      expect(result).toEqual({ configured: true, skipped: null, sent: 2, failed: 0, removed: 0 });
      const endpoints = recorder.calls.map((c) => c.target.endpoint);
      expect(endpoints.sort()).toEqual([endpointFor('send-1'), endpointFor('send-2')]);
      const payload = JSON.parse(recorder.calls[0].payload) as Record<string, string>;
      expect(payload).toEqual({
        title: 'Your build is ready',
        body: 'Open it to compare the two versions.',
        url: '/builds/123',
      });
      // The keys handed to the transport are the ones the browser registered.
      expect(recorder.calls[0].target.p256dh).toBe(KEYS.p256dh);
      expect(recorder.calls[0].target.auth).toBe(KEYS.auth);
    });

    it('sends nothing when the user turned that category off', async () => {
      const user = await freshUser('send-pref');
      await push.register(user, { endpoint: endpointFor('send-pref'), keys: KEYS });
      await push.updatePreferences(user, { communityActivity: false });

      const result = await push.sendToUser(user, 'community_activity', { title: 't', body: 'b' });
      expect(result).toEqual({
        configured: true,
        skipped: 'preference',
        sent: 0,
        failed: 0,
        removed: 0,
      });
      expect(recorder.calls).toHaveLength(0);
    });

    it('still sends a security notice with every switch off', async () => {
      const user = await freshUser('send-account');
      await push.register(user, { endpoint: endpointFor('send-account'), keys: KEYS });
      await push.updatePreferences(user, {
        buildUpdates: false,
        communityActivity: false,
        marketplaceUpdates: false,
        productNews: false,
      });

      const result = await push.sendToUser(user, 'account', {
        title: 'New sign-in',
        body: 'Cairo',
      });
      expect(result.sent).toBe(1);
      expect(recorder.calls).toHaveLength(1);
    });

    it('disables a subscription the push service says is gone', async () => {
      const user = await freshUser('send-gone');
      await push.register(user, { endpoint: endpointFor('send-gone'), keys: KEYS });
      recorder.outcomes = [{ ok: false, statusCode: 410 }];

      const result = await push.sendToUser(user, 'account', { title: 't', body: 'b' });
      expect(result).toMatchObject({ sent: 0, failed: 0, removed: 1 });
      const { rows } = await db.query(
        `SELECT disabled_reason, failure_count FROM push_tokens WHERE endpoint = $1`,
        [endpointFor('send-gone')],
      );
      expect(rows[0].disabled_reason).toBe('gone');
      expect(rows[0].failure_count).toBe(0);
    });

    it('counts failures and disables the subscription at the fifth', async () => {
      const user = await freshUser('send-fail');
      await push.register(user, { endpoint: endpointFor('send-fail'), keys: KEYS });

      for (let i = 1; i <= 4; i++) {
        recorder.outcomes = [{ ok: false, statusCode: 500 }];
        const result = await push.sendToUser(user, 'account', { title: 't', body: 'b' });
        expect(result.failed).toBe(1);
        const { rows } = await db.query(
          `SELECT failure_count, disabled_at FROM push_tokens WHERE endpoint = $1`,
          [endpointFor('send-fail')],
        );
        expect(rows[0].failure_count).toBe(i);
        expect(rows[0].disabled_at).toBeNull();
      }

      recorder.outcomes = [{ ok: false, statusCode: null }];
      const fifth = await push.sendToUser(user, 'account', { title: 't', body: 'b' });
      expect(fifth.failed).toBe(1);
      const { rows } = await db.query(
        `SELECT failure_count, disabled_at, disabled_reason FROM push_tokens WHERE endpoint = $1`,
        [endpointFor('send-fail')],
      );
      expect(rows[0]).toMatchObject({ failure_count: 5, disabled_reason: 'failed' });
      expect(rows[0].disabled_at).not.toBeNull();

      // A disabled subscription is not attempted again.
      recorder.reset();
      await push.sendToUser(user, 'account', { title: 't', body: 'b' });
      expect(recorder.calls).toHaveLength(0);
    });

    it('clears the failure count on a successful delivery', async () => {
      const user = await freshUser('send-reset');
      await push.register(user, { endpoint: endpointFor('send-reset'), keys: KEYS });
      recorder.outcomes = [{ ok: false, statusCode: 503 }];
      await push.sendToUser(user, 'account', { title: 't', body: 'b' });
      recorder.outcomes = [{ ok: true, statusCode: 201 }];
      await push.sendToUser(user, 'account', { title: 't', body: 'b' });
      const { rows } = await db.query(
        `SELECT failure_count, last_success_at FROM push_tokens WHERE endpoint = $1`,
        [endpointFor('send-reset')],
      );
      expect(rows[0].failure_count).toBe(0);
      expect(rows[0].last_success_at).not.toBeNull();
    });

    it('refuses a payload the push protocol cannot carry', async () => {
      const user = await freshUser('send-big');
      await push.register(user, { endpoint: endpointFor('send-big'), keys: KEYS });
      await expect(
        push.sendToUser(user, 'account', { title: 't', body: 'x'.repeat(PUSH_MAX_PAYLOAD_BYTES) }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(recorder.calls).toHaveLength(0);
    });

    it('sends nothing to a user with no subscriptions', async () => {
      const user = await freshUser('send-none');
      const result = await push.sendToUser(user, 'account', { title: 't', body: 'b' });
      expect(result).toEqual({ configured: true, skipped: null, sent: 0, failed: 0, removed: 0 });
      expect(recorder.calls).toHaveLength(0);
    });
  });
});
