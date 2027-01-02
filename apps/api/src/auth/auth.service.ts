import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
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

  /**
   * Public registration, only when the deployment opened it
   * (PUBLIC_REGISTRATION=open; a preview refuses to boot with it open).
   * Creates an active account with the plain `user` role — never a staff
   * role — and signs it in with the same token pair as login.
   */
  async register(
    email: string,
    password: string,
    displayName?: string,
    locale?: string,
    userAgent?: string,
  ): Promise<IssuedTokens> {
    if (!this.cfg.publicRegistrationOpen) {
      throw new ForbiddenException({
        code: 'REGISTRATION_CLOSED',
        message: 'Registration is not open on this deployment',
      });
    }
    const cleanEmail = email.trim().toLowerCase();
    const hash = await argon2.hash(password, ARGON);
    const client = await this.db.pool.connect();
    let userId: string;
    try {
      await client.query('BEGIN');
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, status, locale_code)
         VALUES ($1, $2, 'active', $3) RETURNING id`,
        [cleanEmail, hash, locale?.slice(0, 10) ?? null],
      );
      userId = inserted.rows[0].id;
      await client.query(
        `INSERT INTO user_roles (user_id, role_id)
         SELECT $1, id FROM roles WHERE code = 'user'`,
        [userId],
      );
      const name = displayName?.trim();
      if (name) {
        // Handle is derived, never chosen by the caller, and carries the
        // user id suffix so two people with the same name cannot collide.
        const base =
          name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 30) || 'user';
        await client.query(
          `INSERT INTO user_profiles (user_id, display_name, handle, is_public)
           VALUES ($1, $2, $3, false)`,
          [userId, name.slice(0, 80), `${base}-${userId.slice(0, 8)}`],
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException({
          code: 'EMAIL_TAKEN',
          message: 'An account with this email already exists. Sign in instead.',
        });
      }
      throw error;
    } finally {
      client.release();
    }
    return this.issue(userId, randomUUID(), userAgent);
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
      /* Serialise against revoke-all/logout for this user: find the
         owner unlocked, take the per-user session advisory lock, then
         lock and re-read the row. Locking the row first let a
         revoke-all wait on it while the rotation inserted a fresh
         session outside its UPDATE's row set, leaving a live refresh
         token after "revoke every session". */
      const owner = await client.query<{ user_id: string }>(
        'SELECT user_id FROM auth_sessions WHERE token_hash = $1',
        [sha256(token)],
      );
      if (owner.rows[0])
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
          `vision:user-sessions:${owner.rows[0].user_id}`,
        ]);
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
    /* Same per-user session lock as refresh/revoke-all, so a rotation
       in another tab cannot insert a live session after this revoke. */
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const owner = await client.query<{ user_id: string; family_id: string }>(
        'SELECT user_id, family_id FROM auth_sessions WHERE token_hash = $1',
        [sha256(token)],
      );
      if (owner.rows[0]) {
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
          `vision:user-sessions:${owner.rows[0].user_id}`,
        ]);
        /* The whole family, not only the presented token: a rotation that
           completed just before this logout inserted a live successor in
           the same family, and revoking only the old token left that
           successor usable after an explicit sign-out. */
        await client.query(
          'UPDATE auth_sessions SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL',
          [owner.rows[0].family_id],
        );
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  private async issue(userId: string, familyId: string, userAgent?: string): Promise<IssuedTokens> {
    const refresh = randomBytes(48).toString('base64url');
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `vision:user-sessions:${userId}`,
      ]);
      await client.query(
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
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
    return { ...(await this.accessFor(userId)), refresh };
  }

  private async accessFor(userId: string): Promise<{ access: string; expiresIn: number }> {
    const roles = await this.users.rolesOf(userId);
    const access = this.jwt.sign(
      { sub: userId, roles },
      { expiresIn: this.cfg.accessTtlSeconds, algorithm: 'HS256' },
    );
    return { access, expiresIn: this.cfg.accessTtlSeconds };
  }
}
