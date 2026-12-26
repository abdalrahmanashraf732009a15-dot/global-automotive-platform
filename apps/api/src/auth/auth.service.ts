import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { APP_CONFIG, AppConfig } from '../config/env';
import { Db } from '../db/db.module';
import { UsersService } from '../users/users.service';
import type { AuthSessions, Selectable } from '@gap/db/src/db-types';

/** argon2id, 19 MiB memory, 2 passes, 1 lane. The same numbers appear in image 16 and the README. */
export const ARGON = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');

export interface IssuedTokens {
  access: string;
  expiresIn: number;
  refresh: string;
}

@Injectable()
export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly db: Db,
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  async login(email: string, password: string, userAgent?: string): Promise<IssuedTokens> {
    const user = await this.users.findByEmail(email);
    let ok = false;
    if (user?.passwordHash) {
      ok = await argon2.verify(user.passwordHash, password);
    } else {
      // Spend the same time as a real check so response time does not reveal which emails exist.
      this.dummyHash ??= argon2.hash('timing-equaliser', ARGON);
      await argon2.verify(await this.dummyHash, password);
    }
    if (!user || !ok || user.status !== 'active') {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Email or password is wrong',
      });
    }
    await this.users.touchLogin(user.id);
    return this.issue(user.id, randomUUID(), userAgent);
  }

  /** Rotates the refresh token. Presenting a token that was already rotated revokes the whole family. */
  async refresh(token: string | undefined, userAgent?: string): Promise<IssuedTokens> {
    if (!token)
      throw new UnauthorizedException({
        code: 'MISSING_REFRESH_TOKEN',
        message: 'Refresh cookie missing',
      });
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<
        Pick<Selectable<AuthSessions>, 'id' | 'user_id' | 'family_id' | 'expires_at' | 'revoked_at'>
      >(
        'SELECT id, user_id, family_id, expires_at, revoked_at FROM auth_sessions WHERE token_hash = $1 FOR UPDATE',
        [sha256(token)],
      );
      const s = found.rows[0];
      if (!s) {
        await client.query('ROLLBACK');
        throw new UnauthorizedException({
          code: 'INVALID_REFRESH_TOKEN',
          message: 'Refresh token is not valid',
        });
      }
      if (s.revoked_at) {
        await client.query(
          'UPDATE auth_sessions SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL',
          [s.family_id],
        );
        await client.query('COMMIT');
        throw new UnauthorizedException({
          code: 'REFRESH_TOKEN_REUSED',
          message: 'Refresh token was already used. Sign in again.',
        });
      }
      if (s.expires_at.getTime() <= Date.now()) {
        await client.query('ROLLBACK');
        throw new UnauthorizedException({
          code: 'REFRESH_TOKEN_EXPIRED',
          message: 'Refresh token expired. Sign in again.',
        });
      }
      const user = await this.users.findById(s.user_id);
      if (!user || user.status !== 'active') {
        await client.query(
          'UPDATE auth_sessions SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL',
          [s.family_id],
        );
        await client.query('COMMIT');
        throw new UnauthorizedException({
          code: 'INVALID_REFRESH_TOKEN',
          message: 'Refresh token is not valid',
        });
      }
      const fresh = randomBytes(48).toString('base64url');
      const inserted = await client.query<Pick<Selectable<AuthSessions>, 'id'>>(
        `INSERT INTO auth_sessions (user_id, family_id, token_hash, expires_at, user_agent)
         VALUES ($1,$2,$3, now() + make_interval(days => $4), $5) RETURNING id`,
        [
          s.user_id,
          s.family_id,
          sha256(fresh),
          this.cfg.refreshTtlDays,
          userAgent?.slice(0, 300) ?? null,
        ],
      );
      await client.query(
        'UPDATE auth_sessions SET revoked_at = now(), replaced_by = $2 WHERE id = $1',
        [s.id, inserted.rows[0].id],
      );
      await client.query('COMMIT');
      return { ...(await this.accessFor(s.user_id)), refresh: fresh };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.db.query(
      'UPDATE auth_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL',
      [sha256(token)],
    );
  }

  private async issue(userId: string, familyId: string, userAgent?: string): Promise<IssuedTokens> {
    const refresh = randomBytes(48).toString('base64url');
    await this.db.query(
      `INSERT INTO auth_sessions (user_id, family_id, token_hash, expires_at, user_agent)
       VALUES ($1,$2,$3, now() + make_interval(days => $4), $5)`,
      [
        userId,
        familyId,
        sha256(refresh),
        this.cfg.refreshTtlDays,
        userAgent?.slice(0, 300) ?? null,
      ],
    );
    return { ...(await this.accessFor(userId)), refresh };
  }

  private async accessFor(userId: string): Promise<{ access: string; expiresIn: number }> {
    const roles = await this.users.rolesOf(userId);
    /* The revocation epoch travels in the token, and the guard compares it with the
       account's on every authenticated request. That is what lets a password reset end
       the access tokens already issued instead of waiting out their 15 minutes
       (auth/session-security.ts raises it; jwt-auth.guard.ts enforces it). */
    const epoch = await this.db.query<{ session_epoch: number }>(
      'SELECT session_epoch FROM users WHERE id = $1',
      [userId],
    );
    const access = this.jwt.sign(
      { sub: userId, roles, ep: epoch[0]?.session_epoch ?? 0 },
      { expiresIn: this.cfg.accessTtlSeconds, algorithm: 'HS256' },
    );
    return { access, expiresIn: this.cfg.accessTtlSeconds };
  }
}
