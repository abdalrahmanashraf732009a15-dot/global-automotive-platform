import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import type { PoolClient } from 'pg';
import { ipSha256 } from '../common/ip-hash';
import { APP_CONFIG, AppConfig } from '../config/env';
import { Db } from '../db/db.module';
import { EmailService } from '../notifications/email/email.service';
import type { AccountEmailLocale } from '../notifications/email/email.service';
import { UsersService } from '../users/users.service';
import { ARGON, sha256 } from './auth.service';
import { revokeSessionsNow } from './session-security';

/** 32 random bytes: 256 bits, base64url in the link, SHA-256 in the table. */
const TOKEN_BYTES = 32;

/** One answer for every request, so the response never says whether an address has an account. */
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
    private readonly email: EmailService,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  /**
   * Starts a reset for an active account and sends the link.
   *
   * Nothing about this method's result may differ between an address with an account and one
   * without: same status, same body, and an unknown, suspended or deleted address returns
   * before anything is written. The one difference left is how long the call takes, because a
   * real request also waits for the mail provider; that is written down in
   * docs/security/password-reset.md rather than hidden.
   */
  async request(email: string, ip?: string): Promise<void> {
    const user = await this.users.findByEmail(email.trim());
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
        [user.id, sha256(token), this.cfg.passwordResetTtlMinutes, inetOrNull(ip)],
      );
      await this.audit(client, user.id, 'auth.password_reset.requested', { ip_sha256: ipHash(ip) });
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }

    const locale: AccountEmailLocale = user.localeCode === 'en' ? 'en' : 'ar';
    try {
      await this.email.sendPasswordReset({
        to: user.email,
        link: this.link(token, locale),
        ttlMinutes: this.cfg.passwordResetTtlMinutes,
        locale,
      });
    } catch (e) {
      // The link is already stored and stays valid; the user can ask again. The response
      // cannot change here, because a different answer would say the address exists.
      this.log.error(`reset email to ${user.email} failed: ${(e as Error).message}`);
    }
  }

  /**
   * Spends a reset link: sets the new password, marks every open link of that account used,
   * and signs the account out everywhere.
   *
   * Every failure - unknown token, already used, expired, suspended account - throws the same
   * 400, so probing a token cannot tell an old link from a link that never existed.
   */
  async confirm(
    token: string,
    newPassword: string,
    ip?: string,
  ): Promise<{ sessionsRevoked: number }> {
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
      if (
        !row ||
        row.used_at ||
        row.expires_at.getTime() <= Date.now() ||
        row.status !== 'active'
      ) {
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
      // A password change is a security event: every session of the account ends now, access
      // tokens included. revokeSessionsNow (auth/session-security.ts) revokes the refresh
      // sessions and raises users.session_epoch in this same transaction, and the auth guard
      // refuses any access token issued under an older epoch, so nothing waits out its 15
      // minutes. See docs/security/password-reset.md and docs/security/session-revocation.md.
      const revoked = await revokeSessionsNow(client, row.user_id);
      await this.audit(client, row.user_id, 'auth.password_reset.completed', {
        sessions_revoked: revoked,
        ip_sha256: ipHash(ip),
      });
      await client.query('COMMIT');
      return { sessionsRevoked: revoked };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  private link(token: string, locale: AccountEmailLocale): string {
    const base = (
      this.cfg.passwordResetUrlBase ??
      this.cfg.webOrigins[0] ??
      'http://localhost:3000'
    ).replace(/\/+$/, '');
    return `${base}/${locale}/reset-password?token=${encodeURIComponent(token)}`;
  }

  private async audit(
    client: PoolClient,
    userId: string,
    action: string,
    changes: Record<string, unknown>,
  ): Promise<void> {
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, changes)
       VALUES ($1, $2, 'user', $1, $3)`,
      [userId, action, JSON.stringify(changes)],
    );
  }
}

/** Postgres refuses a value that is not an address, so anything odd is stored as "unknown". */
function inetOrNull(ip: string | undefined): string | null {
  const v = ip?.trim();
  return v && isIP(v) ? v : null;
}

function ipHash(ip: string | undefined): string | undefined {
  const v = ip?.trim();
  return v && isIP(v) ? ipSha256(v) : undefined;
}
