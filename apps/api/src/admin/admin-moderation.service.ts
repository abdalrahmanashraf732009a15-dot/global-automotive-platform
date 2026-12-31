import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PoolClient } from 'pg';
import { Db } from '../db/db.module';
import { ModerationListQuery, ModerationStatus } from './admin.dto';
import { ipSha256 } from './admin-users.service';

export interface ModerationItem {
  type: 'post' | 'comment';
  id: string;
  author_id: string;
  title: string | null;
  body: string | null;
  image_url: string | null;
  report_count: number;
  status: string;
  created_at: string;
  updated_at: string;
}

/**
 * Allowed transitions (mechanics only - no policy):
 *   published <-> hidden, anything except removed -> removed (terminal).
 */
function canTransition(from: string, to: ModerationStatus): boolean {
  if (from === to) return false;
  if (from === 'removed') return false;
  if (from === 'published' && (to === 'hidden' || to === 'removed')) return true;
  if (from === 'hidden' && (to === 'published' || to === 'removed')) return true;
  return false;
}

@Injectable()
export class AdminModerationService {
  constructor(private readonly db: Db) {}

  async list(q: ModerationListQuery): Promise<{ total: number; items: ModerationItem[] }> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const parts: string[] = [];
    const params: unknown[] = [];
    const addPart = (type: 'post' | 'comment') => {
      if (type === 'post') {
        parts.push(
          `SELECT 'post' AS type, p.id, p.user_id AS author_id, p.title, p.body, p.image_url,
                  (SELECT count(*)::int FROM community_reports r WHERE r.post_id = p.id AND r.status = 'open') AS report_count,
                  p.status, p.created_at, p.updated_at
           FROM community_posts p`,
        );
      } else {
        parts.push(
          `SELECT 'comment' AS type, c.id, c.user_id AS author_id, NULL AS title, c.body, NULL AS image_url,
                  0 AS report_count, c.status, c.created_at, c.updated_at
           FROM comments c`,
        );
      }
    };
    if (!q.type || q.type === 'post') addPart('post');
    if (!q.type || q.type === 'comment') addPart('comment');
    const union = parts.join(' UNION ALL ');
    const where: string[] = [];
    if (q.status) {
      params.push(q.status);
      where.push(`status = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const totalRows = await this.db.query<{ count: string }>(
      `SELECT count(*) AS count FROM (${union}) t ${whereSql}`,
      params,
    );
    params.push(pageSize, (page - 1) * pageSize);
    const rows = await this.db.query<ModerationItem>(
      `SELECT * FROM (${union}) t ${whereSql}
       ORDER BY created_at DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return { total: Number(totalRows[0].count), items: rows };
  }

  async setStatus(
    actorId: string,
    type: 'post' | 'comment',
    id: string,
    status: ModerationStatus,
    reason: string,
    actorIp: string,
  ) {
    const table = type === 'post' ? 'community_posts' : 'comments';
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const cur = await client.query<{ status: string }>(
        `SELECT status FROM ${table} WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const row = cur.rows[0];
      if (!row)
        throw new NotFoundException({
          code: 'ITEM_NOT_FOUND',
          message: 'Moderation item not found',
        });
      if (!canTransition(row.status, status))
        throw new BadRequestException({
          code: 'INVALID_TRANSITION',
          message: `Cannot move from "${row.status}" to "${status}"`,
        });
      await client.query(`UPDATE ${table} SET status = $2, updated_at = now() WHERE id = $1`, [
        id,
        status,
      ]);
      await this.audit(client, actorId, `admin.moderation.${status}`, table, id, {
        before: row.status,
        after: status,
        reason,
        ip_sha256: ipSha256(actorIp),
      });
      await client.query('COMMIT');
      return { type, id, status, reason };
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
