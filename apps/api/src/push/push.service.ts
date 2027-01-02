import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Db } from '../db/db.module';
import { assertPublicExternalPhotoUrl } from '../media/external-photo-url';
import { APP_CONFIG, AppConfig } from '../config/env';
import {
  NotificationPreferences,
  PreferenceCategory,
  PushSubscriptionRecord,
  RegisterPushSubscriptionDto,
  UpdateNotificationPreferencesDto,
} from './push.dto';
import {
  PUSH_MAX_PAYLOAD_BYTES,
  PUSH_TRANSPORT,
  PushSendOutcome,
  PushTarget,
  PushTransport,
} from './push.transport';

/** Consecutive failures after which a subscription is disabled. */
export const PUSH_MAX_FAILURES = 5;

/**
 * What a notification is about.
 *
 * 'account' is not a preference: a password change or a sign-in from a new place
 * has to reach the user whatever they switched off. Every other category is
 * checked against notification_preferences before anything is sent.
 */
export type PushCategory =
  'account' | 'build_updates' | 'community_activity' | 'marketplace_updates' | 'product_news';

/** The preference that gates each switchable category. */
const PREFERENCE_FIELD: Record<Exclude<PushCategory, 'account'>, PreferenceCategory> = {
  build_updates: 'buildUpdates',
  community_activity: 'communityActivity',
  marketplace_updates: 'marketplaceUpdates',
  product_news: 'productNews',
};

export interface PushMessage {
  title: string;
  body: string;
  /** Where the notification opens. Relative to the web origin, e.g. /builds/<id>. */
  url?: string;
  /** Collapses repeats in the notification tray, e.g. one per build. */
  tag?: string;
}

export interface PushDispatchResult {
  /** False when this deployment has no VAPID keys: nothing was even attempted. */
  configured: boolean;
  skipped: 'not_configured' | 'preference' | null;
  sent: number;
  failed: number;
  removed: number;
}

interface PushTokenRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  created_at: Date;
  last_success_at: Date | null;
  failure_count: number;
}

interface PreferenceRow {
  build_updates: boolean;
  community_activity: boolean;
  marketplace_updates: boolean;
  product_news: boolean;
  updated_at: Date;
}

/** The defaults a user who never opened the screen gets, in one place. */
const DEFAULT_PREFERENCES: Omit<NotificationPreferences, 'updatedAt'> = {
  buildUpdates: true,
  communityActivity: true,
  marketplaceUpdates: true,
  productNews: false,
};

@Injectable()
export class PushService {
  constructor(
    private readonly db: Db,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    @Inject(PUSH_TRANSPORT) private readonly transport: PushTransport | null,
  ) {}

  /** The key the browser subscribes with, or null when this deployment has none. */
  get vapidPublicKey(): string | null {
    return this.cfg.vapid ? this.cfg.vapid.publicKey : null;
  }

  get enabled(): boolean {
    return this.transport !== null && this.cfg.vapid !== null;
  }

  /**
   * Stores one subscription, or refreshes the one already stored for this endpoint.
   *
   * The endpoint is the key, so a browser that renews its subscription updates its
   * row instead of leaving a dead one behind. The user is overwritten on the same
   * path on purpose: the browser belongs to whoever is signed in on it now, and a
   * row that kept the previous account would send that person's notifications to
   * this device.
   */
  async register(
    userId: string,
    dto: RegisterPushSubscriptionDto,
  ): Promise<PushSubscriptionRecord> {
    /* The server will POST to this endpoint: a private/loopback host is
       SSRF once sending is wired, so the public-host gate runs before
       storage and again before every send (legacy rows included). */
    assertPublicExternalPhotoUrl(dto.endpoint);
    if (!dto.endpoint.startsWith('https://'))
      throw new BadRequestException({
        code: 'PUSH_ENDPOINT_NOT_HTTPS',
        message: 'push endpoint must be https on a public host',
      });
    const rows = await this.db.query<PushTokenRow>(
      `INSERT INTO push_tokens (user_id, endpoint, p256dh, auth, user_agent)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (endpoint) DO UPDATE
          SET user_id = EXCLUDED.user_id,
              p256dh = EXCLUDED.p256dh,
              auth = EXCLUDED.auth,
              user_agent = EXCLUDED.user_agent,
              updated_at = now(),
              failure_count = 0,
              disabled_at = NULL,
              disabled_reason = NULL
       RETURNING id, endpoint, p256dh, auth, user_agent, created_at, last_success_at, failure_count`,
      [userId, dto.endpoint, dto.keys.p256dh, dto.keys.auth, dto.userAgent ?? null],
    );
    return this.toRecord(rows[0]);
  }

  /** This user's live subscriptions. Disabled rows are history, not devices. */
  async list(userId: string): Promise<PushSubscriptionRecord[]> {
    const rows = await this.db.query<PushTokenRow>(
      `SELECT id, endpoint, p256dh, auth, user_agent, created_at, last_success_at, failure_count
         FROM push_tokens
        WHERE user_id = $1 AND disabled_at IS NULL
        ORDER BY created_at`,
      [userId],
    );
    return rows.map((row) => this.toRecord(row));
  }

  /**
   * Turns one subscription off. Idempotent: revoking a subscription that is
   * already off is a success, because the caller wanted it off and it is off.
   *
   * The user id is part of the WHERE: an endpoint belonging to another account is
   * not found here, which is the answer a caller with no right to it should get.
   */
  async revoke(userId: string, endpoint: string): Promise<boolean> {
    const rows = await this.db.query<{ id: string }>(
      `UPDATE push_tokens
          SET disabled_at = COALESCE(disabled_at, now()),
              disabled_reason = COALESCE(disabled_reason, 'user'),
              updated_at = now()
        WHERE user_id = $1 AND endpoint = $2
        RETURNING id`,
      [userId, endpoint],
    );
    return rows.length > 0;
  }

  /**
   * The user's preferences. Reading never writes: a user who has never changed
   * anything has no row, and the defaults are the answer.
   */
  async preferences(userId: string): Promise<NotificationPreferences> {
    const rows = await this.db.query<PreferenceRow>(
      `SELECT build_updates, community_activity, marketplace_updates, product_news, updated_at
         FROM notification_preferences
        WHERE user_id = $1`,
      [userId],
    );
    if (!rows[0]) return { ...DEFAULT_PREFERENCES, updatedAt: new Date().toISOString() };
    return this.toPreferences(rows[0]);
  }

  /**
   * Applies a partial update. A field the request omits keeps its value, which is
   * why the current row is read first: the SQL would otherwise need four
   * COALESCEs and still could not tell "false" from "not sent".
   */
  async updatePreferences(
    userId: string,
    patch: UpdateNotificationPreferencesDto,
  ): Promise<NotificationPreferences> {
    const current = await this.preferences(userId);
    const next = {
      buildUpdates: patch.buildUpdates ?? current.buildUpdates,
      communityActivity: patch.communityActivity ?? current.communityActivity,
      marketplaceUpdates: patch.marketplaceUpdates ?? current.marketplaceUpdates,
      productNews: patch.productNews ?? current.productNews,
    };
    const rows = await this.db.query<PreferenceRow>(
      `INSERT INTO notification_preferences
         (user_id, build_updates, community_activity, marketplace_updates, product_news)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE
          SET build_updates = EXCLUDED.build_updates,
              community_activity = EXCLUDED.community_activity,
              marketplace_updates = EXCLUDED.marketplace_updates,
              product_news = EXCLUDED.product_news,
              updated_at = now()
       RETURNING build_updates, community_activity, marketplace_updates, product_news, updated_at`,
      [
        userId,
        next.buildUpdates,
        next.communityActivity,
        next.marketplaceUpdates,
        next.productNews,
      ],
    );
    return this.toPreferences(rows[0]);
  }

  /**
   * Sends one notification to every live subscription of one user.
   *
   * Three things decide whether anything goes: the deployment has VAPID keys, the
   * user has not switched this category off, and the user has a live subscription.
   * Each device is sent to independently, so one dead endpoint does not stop the
   * others; a 404 or 410 disables that row, and five failures in a row disable it
   * too. Nothing here throws on a delivery failure - the caller is a background
   * job, and a notification that could not be delivered is not an error the user
   * can act on.
   */
  async sendToUser(
    userId: string,
    category: PushCategory,
    message: PushMessage,
  ): Promise<PushDispatchResult> {
    if (!this.transport || !this.enabled)
      return { configured: false, skipped: 'not_configured', sent: 0, failed: 0, removed: 0 };

    if (category !== 'account') {
      const prefs = await this.preferences(userId);
      if (!prefs[PREFERENCE_FIELD[category]])
        return { configured: true, skipped: 'preference', sent: 0, failed: 0, removed: 0 };
    }

    const payload = JSON.stringify(message);
    if (Buffer.byteLength(payload, 'utf8') > PUSH_MAX_PAYLOAD_BYTES)
      throw new BadRequestException({
        code: 'PUSH_PAYLOAD_TOO_LARGE',
        message: `Push payload must be at most ${PUSH_MAX_PAYLOAD_BYTES} bytes`,
      });

    const tokens = await this.db.query<PushTokenRow>(
      `SELECT id, endpoint, p256dh, auth, user_agent, created_at, last_success_at, failure_count
         FROM push_tokens
        WHERE user_id = $1 AND disabled_at IS NULL
        ORDER BY created_at`,
      [userId],
    );

    let sent = 0;
    let failed = 0;
    let removed = 0;
    for (const token of tokens) {
      try {
        assertPublicExternalPhotoUrl(token.endpoint);
        if (!token.endpoint.startsWith('https://')) throw new Error('not https');
      } catch {
        failed += 1;
        await this.db.query(
          `UPDATE push_tokens
              SET disabled_at = now(), disabled_reason = 'failed', updated_at = now()
            WHERE id = $1`,
          [token.id],
        );
        continue;
      }
      const target: PushTarget = {
        endpoint: token.endpoint,
        p256dh: token.p256dh,
        auth: token.auth,
      };
      const outcome: PushSendOutcome = await this.transport.send(target, payload);
      if (outcome.ok) {
        sent += 1;
        await this.db.query(
          `UPDATE push_tokens
              SET last_success_at = now(), failure_count = 0, updated_at = now()
            WHERE id = $1`,
          [token.id],
        );
        continue;
      }
      if (outcome.statusCode === 404 || outcome.statusCode === 410) {
        removed += 1;
        await this.db.query(
          `UPDATE push_tokens
              SET disabled_at = now(), disabled_reason = 'gone', updated_at = now()
            WHERE id = $1`,
          [token.id],
        );
        continue;
      }
      failed += 1;
      await this.db.query(
        `UPDATE push_tokens
            SET failure_count = failure_count + 1,
                disabled_at = CASE WHEN failure_count + 1 >= $2 THEN now() ELSE disabled_at END,
                disabled_reason = CASE WHEN failure_count + 1 >= $2 THEN 'failed' ELSE disabled_reason END,
                updated_at = now()
          WHERE id = $1`,
        [token.id, PUSH_MAX_FAILURES],
      );
    }
    return { configured: true, skipped: null, sent, failed, removed };
  }

  private toRecord(row: PushTokenRow): PushSubscriptionRecord {
    return {
      id: row.id,
      endpoint: row.endpoint,
      userAgent: row.user_agent,
      createdAt: row.created_at.toISOString(),
      lastSuccessAt: row.last_success_at ? row.last_success_at.toISOString() : null,
      failureCount: row.failure_count,
    };
  }

  private toPreferences(row: PreferenceRow): NotificationPreferences {
    return {
      buildUpdates: row.build_updates,
      communityActivity: row.community_activity,
      marketplaceUpdates: row.marketplace_updates,
      productNews: row.product_news,
      updatedAt: row.updated_at.toISOString(),
    };
  }
}
