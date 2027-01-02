import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PoolClient } from 'pg';
import { Db } from '../db/db.module';
import {
  ModerationListQuery,
  ModerationStatus,
  ReportListQuery,
  ReportResolution,
} from './admin.dto';
import { ipSha256 } from './admin-users.service';
import { normalizeResolutionComment } from '../moderation/moderation.domain';
import { surfaceOpen } from '../config/surface-flags';
import { assertPublicExternalPhotoUrl } from '../media/external-photo-url';
import { uploadedPhotoRef } from '../media/uploaded-photo';

export interface ModerationItem {
  type: 'post' | 'comment';
  id: string;
  author_id: string;
  title: string | null;
  body: string | null;
  image_url: string | null;
  report_count: number;
  spam_score: number;
  spam_reasons: string[];
  status: string;
  created_at: string;
  updated_at: string;
}

/**
 * Allowed transitions (mechanics only - no policy):
 *   held -> published/hidden/removed (spam/warned pre-moderation release;
 *   held is entered only by the spam gate, never by a moderator action),
 *   published <-> hidden, anything except removed -> removed (terminal).
 */
function canTransition(from: string, to: ModerationStatus): boolean {
  if (from === to) return false;
  if (from === 'removed' || to === 'held') return false;
  if (from === 'held') return to === 'published' || to === 'hidden' || to === 'removed';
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
                  p.spam_score, p.spam_reasons, p.status, p.created_at, p.updated_at
           FROM community_posts p`,
        );
      } else {
        parts.push(
          `SELECT 'comment' AS type, c.id, c.user_id AS author_id, NULL AS title, c.body, NULL AS image_url,
                  0 AS report_count, c.spam_score, c.spam_reasons, c.status, c.created_at, c.updated_at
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
      const cur = await client.query<{
        status: string;
        user_id: string;
        image_url: string | null;
        held_at: string | null;
      }>(
        `SELECT status, user_id, ${type === 'post' ? 'image_url, held_at' : 'NULL AS image_url, NULL AS held_at'}
           FROM ${table} WHERE id = $1 FOR UPDATE`,
        [id],
      );
      const row = cur.rows[0];
      if (!row)
        throw new NotFoundException({
          code: 'ITEM_NOT_FOUND',
          message: 'Moderation item not found',
        });
      if (row.user_id === actorId)
        throw new ForbiddenException({
          code: 'SELF_MODERATION',
          message: 'A moderator cannot moderate their own content',
        });
      if (!canTransition(row.status, status))
        throw new BadRequestException({
          code: 'INVALID_TRANSITION',
          message: `Cannot move from "${row.status}" to "${status}"`,
        });
      /* First publication is where a photo becomes public, so it re-runs
         the creation gates on the stored row: an uploaded local-disk photo
         cannot be first-published while its upload surface is hard-closed
         (production, until durable storage is proven), and a
         legacy/imported external link must still be a public http(s) host.
         Held -> hidden -> published must not skip the gate: a post with no
         recorded publication in the audit log has never been public,
         whichever state it sits in now — including legacy/imported hidden
         rows that were never held (held_at NULL). Re-publishing a post
         with a recorded prior publication is unaffected. */
      let firstPublication = row.status === 'held';
      if (status === 'published' && row.status === 'hidden') {
        const prior = await client.query(
          `SELECT 1 FROM audit_logs
            WHERE entity_type = $1 AND entity_id = $2
              AND action = 'admin.moderation.published' LIMIT 1`,
          [table, id],
        );
        firstPublication = prior.rows.length === 0;
      }
      if (firstPublication && status === 'published' && row.image_url) {
        const uploaded = uploadedPhotoRef(row.image_url);
        if (uploaded) {
          const surface =
            uploaded.kind === 'community' ? 'communityPhotoUpload' : 'partPhotoUpload';
          if (!surfaceOpen(surface)) {
            throw new ForbiddenException({
              code: 'FEATURE_CLOSED',
              message: `The ${surface} surface is not open on this deployment`,
            });
          }
        } else {
          assertPublicExternalPhotoUrl(row.image_url);
        }
      }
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

  /**
   * Community reports queue. Defaults to open reports, oldest first, so the
   * queue drains in arrival order; each row carries the reported post's title
   * and current status so a moderator can judge without a second lookup.
   */
  async listReports(q: ReportListQuery) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const status = q.status ?? 'open';
    const totalRows = await this.db.query<{ count: string }>(
      `SELECT count(*) AS count FROM community_reports WHERE status = $1`,
      [status],
    );
    const items = await this.db.query(
      `SELECT r.id, r.post_id, r.reporter_id, r.reason, r.status, r.created_at,
              r.resolved_by, r.resolved_at, r.resolution_reason, r.resolution_comment,
              p.title AS post_title, p.body AS post_body,
              p.image_url AS post_image_url, p.user_id AS post_author_id,
              p.status AS post_status,
              rp.display_name AS reporter_name, rp.handle AS reporter_handle,
              ap.display_name AS post_author_name, ap.handle AS post_author_handle,
              xp.display_name AS resolved_by_name, xp.handle AS resolved_by_handle
         FROM community_reports r
         JOIN community_posts p ON p.id = r.post_id
         LEFT JOIN user_profiles rp ON rp.user_id = r.reporter_id
         LEFT JOIN user_profiles ap ON ap.user_id = p.user_id
         LEFT JOIN user_profiles xp ON xp.user_id = r.resolved_by
        WHERE r.status = $1
        ORDER BY r.created_at ASC
        LIMIT $2 OFFSET $3`,
      [status, pageSize, (page - 1) * pageSize],
    );
    return { total: Number(totalRows[0].count), items };
  }

  /**
   * Close one open report as resolved or dismissed. The transition and its
   * audit row commit together; a report that is already closed refuses with
   * INVALID_TRANSITION instead of silently overwriting the first decision.
   */
  async resolveReport(
    actorId: string,
    reportId: string,
    action: ReportResolution,
    comment: string | null | undefined,
    actorIp: string,
  ) {
    // Reviewer decision: the comment is optional; the recorded resolution
    // reason is the decision type itself.
    const resolutionComment = normalizeResolutionComment(comment);
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const cur = await client.query<{
        status: string;
        post_id: string;
        reporter_id: string;
        author_id: string;
      }>(
        `SELECT r.status, r.post_id, r.reporter_id, p.user_id AS author_id
           FROM community_reports r JOIN community_posts p ON p.id = r.post_id
          WHERE r.id = $1 FOR UPDATE OF r`,
        [reportId],
      );
      const row = cur.rows[0];
      if (!row)
        throw new NotFoundException({
          code: 'REPORT_NOT_FOUND',
          message: 'Community report not found',
        });
      if (row.author_id === actorId || row.reporter_id === actorId)
        throw new ForbiddenException({
          code: 'SELF_MODERATION',
          message: 'A moderator cannot resolve a report on their own content or report',
        });
      if (row.status !== 'open')
        throw new BadRequestException({
          code: 'INVALID_TRANSITION',
          message: `Report is already "${row.status}"`,
        });
      await client.query(
        `UPDATE community_reports
            SET status = $2, resolved_by = $3, resolved_at = now(),
                resolution_reason = $2, resolution_comment = $4
          WHERE id = $1`,
        [reportId, action, actorId, resolutionComment],
      );
      await this.audit(
        client,
        actorId,
        `admin.moderation.report_${action}`,
        'community_reports',
        reportId,
        {
          before: row.status,
          after: action,
          post_id: row.post_id,
          resolution_reason: action,
          comment: resolutionComment,
          ip_sha256: ipSha256(actorIp),
        },
      );
      await client.query('COMMIT');
      return {
        id: reportId,
        post_id: row.post_id,
        status: action,
        reason: action,
        resolution_reason: action,
        comment: resolutionComment,
        resolution_comment: resolutionComment,
      };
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
