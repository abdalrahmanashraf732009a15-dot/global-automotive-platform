import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PoolClient } from 'pg';
import { createHash } from 'node:crypto';
import { Db } from '../db/db.module';
import { ListUsersQuery } from './admin.dto';

export function ipSha256(ip: string): string {
  return createHash('sha256').update(Buffer.from(ip)).digest('hex').slice(0, 32);
}

export interface AdminUserRow {
  id: string;
  email: string;
  status: string;
  roles: string[];
  last_login_at: string | null;
  created_at: string;
}

@Injectable()
export class AdminUsersService {
  constructor(private readonly db: Db) {}

  async list(q: ListUsersQuery): Promise<{ total: number; items: AdminUserRow[] }> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.search) {
      params.push(`%${q.search}%`);
      where.push(`u.email ILIKE $${params.length}`);
    }
    if (q.role) {
      params.push(q.role);
      where.push(
        `EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.code = $${params.length})`,
      );
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const totalRows = await this.db.query<{ count: string }>(
      `SELECT count(*) AS count FROM users u ${whereSql}`,
      params,
    );
    params.push(pageSize, (page - 1) * pageSize);
    const rows = await this.db.query<AdminUserRow>(
      `SELECT u.id, u.email, u.status, u.last_login_at, u.created_at,
              COALESCE(array_agg(r.code ORDER BY r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       ${whereSql}
       GROUP BY u.id
       ORDER BY u.created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return { total: Number(totalRows[0].count), items: rows };
  }

  async getById(id: string): Promise<AdminUserRow & { active_sessions: number }> {
    const rows = await this.db.query<AdminUserRow>(
      `SELECT u.id, u.email, u.status, u.last_login_at, u.created_at,
              COALESCE(array_agg(r.code ORDER BY r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       WHERE u.id = $1
       GROUP BY u.id`,
      [id],
    );
    const user = rows[0];
    if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    const sessions = await this.db.query<{ count: string }>(
      'SELECT count(*) AS count FROM auth_sessions WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()',
      [id],
    );
    return { ...user, active_sessions: Number(sessions[0].count) };
  }

  /**
   * Replace the target's role set. Guards (mechanics, not policy):
   * - every role code must exist;
   * - an admin cannot change their own roles (lockout protection);
   * - the change cannot leave the platform without any admin.
   */
  async setRoles(actorId: string, targetId: string, roles: string[], actorIp: string) {
    if (actorId === targetId)
      throw new ForbiddenException({
        code: 'CANNOT_CHANGE_OWN_ROLE',
        message: 'You cannot change your own roles',
      });
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      /* Serialize role replacement: two admins demoting each other
         concurrently each counted 2 admins and both deleted, leaving
         zero despite the LAST_ADMIN guard below. */
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['vision:admin-roles']);
      const target = await client.query<{ id: string }>(
        'SELECT id FROM users WHERE id = $1 FOR UPDATE',
        [targetId],
      );
      if (!target.rows[0])
        throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });

      const known = await client.query<{ code: string }>('SELECT code FROM roles');
      const knownCodes = new Set(known.rows.map((r) => r.code));
      const uniqueRoles = [...new Set(roles)];
      const unknown = uniqueRoles.filter((r) => !knownCodes.has(r));
      if (unknown.length)
        throw new BadRequestException({
          code: 'UNKNOWN_ROLE',
          message: `Unknown role code(s): ${unknown.join(', ')}`,
        });

      const before = await client.query<{ code: string }>(
        'SELECT r.code FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = $1 ORDER BY r.code',
        [targetId],
      );
      const beforeCodes = before.rows.map((r) => r.code);
      const losesAdmin = beforeCodes.includes('admin') && !uniqueRoles.includes('admin');
      if (losesAdmin) {
        const admins = await client.query<{ count: string }>(
          `SELECT count(DISTINCT ur.user_id) AS count FROM user_roles ur
           JOIN roles r ON r.id = ur.role_id WHERE r.code = 'admin'`,
        );
        if (Number(admins.rows[0].count) <= 1)
          throw new BadRequestException({
            code: 'LAST_ADMIN',
            message: 'Cannot remove the last admin',
          });
      }

      await client.query('DELETE FROM user_roles WHERE user_id = $1', [targetId]);
      for (const code of uniqueRoles)
        await client.query(
          'INSERT INTO user_roles (user_id, role_id) SELECT $1, id FROM roles WHERE code = $2',
          [targetId, code],
        );
      await this.audit(client, actorId, 'admin.users.set_roles', 'user', targetId, {
        before: beforeCodes,
        after: uniqueRoles,
        ip_sha256: ipSha256(actorIp),
      });
      await client.query('COMMIT');
      return { id: targetId, roles: uniqueRoles };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  /** Revoke every live session of the target user (they must log in again). */
  async revokeSessions(actorId: string, targetId: string, actorIp: string) {
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const target = await client.query<{ id: string }>('SELECT id FROM users WHERE id = $1', [
        targetId,
      ]);
      if (!target.rows[0])
        throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
      /* Same per-user session lock refresh/logout/issue take: without
         it a rotation that locked the old row first inserted a fresh
         session outside this UPDATE's row set, leaving a live refresh
         token after revoke-all. */
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `vision:user-sessions:${targetId}`,
      ]);
      const res = await client.query(
        'UPDATE auth_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
        [targetId],
      );
      await this.audit(client, actorId, 'admin.users.sessions_revoke', 'user', targetId, {
        sessions_revoked: res.rowCount,
        ip_sha256: ipSha256(actorIp),
      });
      await client.query('COMMIT');
      return { id: targetId, sessionsRevoked: res.rowCount };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  private async audit(
    client: PoolClient,
    actor: string,
    action: string,
    entityType: string,
    entityId: string,
    changes: Record<string, unknown>,
  ): Promise<void> {
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, changes)
       VALUES ($1,$2,$3,$4,$5)`,
      [actor, action, entityType, entityId, JSON.stringify(changes)],
    );
  }
}
