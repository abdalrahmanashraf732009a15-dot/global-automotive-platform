import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import type { PoolClient } from 'pg';
import { ResetThrottle } from '../common/reset-throttle';
import { APP_CONFIG, AppConfig } from '../config/env';
import { Db } from '../db/db.module';
import { EMAIL_TRANSPORT, EmailTransport } from '../notifications/email/email.types';
import { UsersService } from '../users/users.service';
import { ARGON, sha256 } from './auth.service';
import { revokeSessionsNow } from './session-security';

/** 32 random bytes: 256 bits, base64url in the link, SHA-256 hex in the table. */
const TOKEN_BYTES = 32;

/** One answer for every failed confirm, so a spent link cannot be told from a link that never existed. */
export const RESET_TOKEN_INVALID = {
  code: 'RESET_TOKEN_INVALID',
  message: 'This password reset link is not valid or has expired',
} as const;

@Injectable()
export class PasswordResetService {
  private readonly log = new Logger('PasswordReset');

  constructor(
    private readonly db: Db,
    private readonly users: UsersService,
    private readonly throttle: ResetThrottle,
    @Inject(EMAIL_TRANSPORT) private readonly email: EmailTransport,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  /**
   * Starts a reset for an active account and hands the link to the transport.
   *
   * Nothing about the outcome may differ between an address with an account and one
   * without: same status, same body, and an unknown, suspended or deleted address returns
   * before anything is written. A request over either hourly budget returns the same way.
   * The one difference left is how long the call takes, because a real request also waits
   * for the provider; that is written down in docs/security/password-reset.md.
   */
  async request(email: string, ip?: string): Promise<void> {
    const address = email.trim();
    if (!this.throttle.allow(address, ip)) return;

    const user = await this.users.findByEmail(address);
    if (!user || user.status !== 'active') return;

    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      // One live link per account: asking again retires the link sent a minute ago, so a
      // mailbox full of old links holds at most one that works.
      await client.query(
        'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
        [user.id],
      );
      await client.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, requested_ip)
         VALUES ($1, $2, now() + make_interval(mins => $3), $4)`,
        [user.id, sha256(token), this.cfg.passwordReset.ttlMinutes, inetOrNull(ip)],
      );
      await this.audit(client, user.id, 'auth.password_reset.requested');
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }

    const locale = user.localeCode === 'en' ? 'en' : 'ar';
    try {
      await this.email.send({
        to: user.email,
        subject: locale === 'ar' ? 'إعادة تعيين كلمة المرور' : 'Reset your password',
        text: this.body(locale, this.link(token, locale)),
      });
    } catch (e) {
      // The link is already stored and stays valid; the person can ask again. The answer
      // cannot change here, because a different answer would say the address exists.
      this.log.error(`reset email to ${user.email} failed: ${(e as Error).message}`);
    }
  }

  /**
   * Spends a reset link: sets the new password, marks every open link of that account used,
   * and ends the account's sessions and access tokens.
   *
   * Every failure - unknown token, spent, expired, suspended account - throws the same 400.
   */
  async confirm(
    token: string,
    newPassword: string,
  ): Promise<{ sessionsRevoked: number; epoch: number }> {
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<{
        id: string;
        user_id: string;
        expires_at: Date;
        used_at: Date | null;
        status: string;
      }>(
        `SELECT t.id, t.user_id, t.expires_at, t.used_at, u.status
           FROM password_reset_tokens t
           JOIN users u ON u.id = t.user_id
          WHERE t.token_hash = $1
          FOR UPDATE OF t`,
        [sha256(token)],
      );
      const row = found.rows[0];
      if (!row || row.used_at || row.expires_at.getTime() <= Date.now() || row.status !== 'active') {
        await client.query('ROLLBACK');
        throw new BadRequestException(RESET_TOKEN_INVALID);
      }

      const hash = await argon2.hash(newPassword, ARGON);
      await client.query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [
        hash,
        row.user_id,
      ]);
      await client.query(
        'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
        [row.user_id],
      );
      // A password change is a security event: every session ends here, in this
      // transaction, and the raised epoch stops the access tokens already issued.
      const revoked = await revokeSessionsNow(client, row.user_id);
      await this.audit(client, row.user_id, 'auth.password_reset.completed', {
        sessions_revoked: revoked.sessionsRevoked,
      });
      await client.query('COMMIT');
      return revoked;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  private link(token: string, locale: 'ar' | 'en'): string {
    const base = (
      this.cfg.passwordReset.urlBase ??
      this.cfg.webOrigins[0] ??
      'http://localhost:3000'
    ).replace(/\/+$/, '');
    return `${base}/${locale}/reset-password?token=${encodeURIComponent(token)}`;
  }

  private body(locale: 'ar' | 'en', link: string): string {
    const minutes = this.cfg.passwordReset.ttlMinutes;
    if (locale === 'ar') {
      return [
        'مرحبًا،',
        '',
        'وصلنا طلب لإعادة تعيين كلمة المرور لحسابك.',
        'افتح هذا الرابط لاختيار كلمة مرور جديدة:',
        link,
        '',
        `الرابط صالح ${minutes} دقيقة، ولكل مرة واحدة. لو مش انت اللي طلبت، تجاهل الرسالة.`,
      ].join('\n');
    }
    return [
      'Hello,',
      '',
      'We received a request to reset the password on your account.',
      'Open this link to choose a new password:',
      link,
      '',
      `The link is valid for ${minutes} minutes and works once. If this was not you, ignore this message.`,
    ].join('\n');
  }

  /**
   * The audit row records the event and nothing that identifies the person: no address, no
   * token, and no address digest presented as if it were anonymisation. What an operator
   * needs here is that it happened, and how many sessions ended.
   */
  private async audit(
    client: PoolClient,
    userId: string,
    action: string,
    changes: Record<string, unknown> = {},
  ): Promise<void> {
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, changes)
       VALUES ($1, $2, 'user', $1, $3)`,
      [userId, action, JSON.stringify(changes)],
    );
  }
}

/** Postgres refuses a value that is not an address, so anything odd is stored as null. */
function inetOrNull(ip: string | undefined): string | null {
  const v = ip?.trim();
  return v && isIP(v) ? v : null;
}
