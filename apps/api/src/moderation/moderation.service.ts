import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PoolClient } from 'pg';
import { ipSha256 } from '../admin/admin-users.service';
import { Db } from '../db/db.module';
import {
  CreateOfferReportDto,
  CreatePenaltyDto,
  OfferReportListQuery,
  PenaltyListQuery,
  ResolveOfferReportDto,
} from './moderation.dto';
import {
  PenaltyRow,
  SPAM_DUPLICATE_WINDOW_HOURS,
  SPAM_RATE_WINDOW_MINUTES,
  SpamVerdict,
  assessSpam,
  isPenaltyActive,
  normalizeForDuplicate,
  normalizeResolutionComment,
  penaltyExpiry,
  strongestPenalty,
  suggestedPenaltyLevel,
} from './moderation.domain';

export interface GateResult {
  /** A live warn: new content is held for pre-moderation, not blocked. */
  warned: boolean;
  penalty: PenaltyRow | null;
}

/**
 * Penalties, spam holds and part-offer reports (بلاغات عروض).
 *
 * Enforcement is one gate every creation path calls: suspend/ban refuse the
 * write with 403, warn lets it through but holds it for a moderator, and the
 * spam heuristics (rate / duplicate / links, in moderation.domain) hold
 * flagged content the same way. Nothing here deletes content - a moderator
 * decides through the existing admin moderation transitions.
 */
@Injectable()
export class ModerationService {
  constructor(private readonly db: Db) {}

  // -------------------------------------------------------------------------
  // Enforcement gate + spam assessment (called by community / parts creation)
  // -------------------------------------------------------------------------

  async activePenalty(userId: string): Promise<PenaltyRow | null> {
    const rows = await this.db.query<PenaltyRow>(
      `SELECT id, level, reason, starts_at, expires_at, revoked_at
         FROM user_penalties
        WHERE user_id = $1 AND revoked_at IS NULL AND starts_at <= now()
          AND (expires_at IS NULL OR expires_at > now())`,
      [userId],
    );
    return strongestPenalty(rows);
  }

  /**
   * Refuse posting / commenting / offer creation while suspended or banned.
   * A warn passes with `warned: true` so the caller holds the content.
   */
  async gate(
    userId: string,
    surface: 'post' | 'comment' | 'offer' | 'like' | 'save' | 'report' | 'upload',
  ): Promise<GateResult> {
    const penalty = await this.activePenalty(userId);
    if (!penalty) return { warned: false, penalty: null };
    if (penalty.level === 'warn') return { warned: true, penalty };
    throw new ForbiddenException({
      code: penalty.level === 'ban' ? 'USER_BANNED' : 'USER_SUSPENDED',
      message:
        penalty.level === 'ban'
          ? 'This account is banned from posting'
          : 'This account is suspended from posting',
      level: penalty.level,
      surface,
      reason: penalty.reason,
      expiresAt: penalty.expires_at,
    });
  }

  /** Spam verdict for a post/comment from the author's last day of content. */
  async assessCommunity(userId: string, text: string, warned: boolean): Promise<SpamVerdict> {
    const rows = await this.db.query<{ body: string | null; created_at: string }>(
      `SELECT body, created_at FROM community_posts
        WHERE user_id = $1 AND status NOT IN ('deleted','removed')
          AND created_at > now() - ($2 || ' hours')::interval
       UNION ALL
       SELECT body, created_at FROM comments
        WHERE user_id = $1 AND status NOT IN ('deleted','removed')
          AND created_at > now() - ($2 || ' hours')::interval
       ORDER BY created_at DESC LIMIT 100`,
      [userId, String(SPAM_DUPLICATE_WINDOW_HOURS)],
    );
    const rateCutoff = Date.now() - SPAM_RATE_WINDOW_MINUTES * 60_000;
    const normalized = normalizeForDuplicate(text);
    return assessSpam({
      text,
      recentCount: rows.filter((r) => new Date(r.created_at).getTime() > rateCutoff).length,
      duplicateCount:
        normalized.length === 0
          ? 0
          : rows.filter((r) => r.body && normalizeForDuplicate(r.body) === normalized).length,
      warned,
    });
  }

  /**
   * Spam verdict for a dealer offer. Duplicate = the same seller already has
   * a live offer over the same part fingerprint; rate counts the seller's
   * offers inside the same window as community content.
   */
  async assessOffer(
    sellerId: string,
    text: string,
    fingerprint: string,
    warned: boolean,
    excludeOfferId?: string,
  ): Promise<SpamVerdict> {
    const rows = await this.db.query<{ recent: number; duplicates: number }>(
      `SELECT
         (SELECT count(*)::int FROM part_offers
           WHERE seller_id = $1
             AND created_at > now() - ($3 || ' minutes')::interval) AS recent,
         (SELECT count(*)::int FROM part_offers o
            JOIN part_definitions d ON d.id = o.definition_id
           WHERE o.seller_id = $1 AND d.fingerprint = $2
             AND o.status IN ('draft','in_review','published')
             AND ($4::uuid IS NULL OR o.id <> $4)) AS duplicates`,
      [sellerId, fingerprint, String(SPAM_RATE_WINDOW_MINUTES), excludeOfferId ?? null],
    );
    return assessSpam({
      text,
      recentCount: rows[0]?.recent ?? 0,
      duplicateCount: rows[0]?.duplicates ?? 0,
      warned,
    });
  }

  // -------------------------------------------------------------------------
  // Penalties (admin/moderator)
  // -------------------------------------------------------------------------

  async createPenalty(actorId: string, dto: CreatePenaltyDto, actorIp: string) {
    if (actorId === dto.userId)
      throw new BadRequestException({
        code: 'SELF_PENALTY',
        message: 'A moderator cannot penalize their own account',
      });
    const expiresAt = penaltyExpiry(dto.level, dto.durationDays);
    return this.inTransaction(async (client) => {
      /* Serialise the staff-eligibility read against role replacement
         (setRoles takes vision:admin-roles): a target promoted to
         staff mid-create, or an actor demoted from admin, must not be
         read with stale roles. Then serialise against offer approval,
         which takes the penalty lock before re-reading the seller's
         penalty state. */
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['vision:admin-roles']);
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `vision:user-penalty:${dto.userId}`,
      ]);
      const user = (
        await client.query(
          `SELECT u.id,
                  EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                           WHERE ur.user_id = $2 AND r.code IN ('admin', 'super_admin'))
                    AS actor_is_admin,
                  EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                           WHERE ur.user_id = u.id
                             AND r.code IN ('admin', 'super_admin', 'moderator'))
                    AS target_is_staff
             FROM users u WHERE u.id = $1`,
          [dto.userId, actorId],
        )
      ).rows[0];
      if (!user) throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
      /* A moderator must not ban the admin (or another moderator) and
         lock the staff out of their own queue: penalising staff is an
         admin decision. */
      if (user.target_is_staff && !user.actor_is_admin)
        throw new ForbiddenException({
          code: 'STAFF_PENALTY',
          message: 'Only an admin can penalize a staff account',
        });
      const prior = (
        await client.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM user_penalties WHERE user_id = $1`,
          [dto.userId],
        )
      ).rows[0].n;
      const rows = (
        await client.query(
          `INSERT INTO user_penalties (user_id, level, reason, issued_by, expires_at)
           VALUES ($1,$2,$3,$4,$5)
           RETURNING id, user_id, level, reason, issued_by, starts_at, expires_at,
                     revoked_at, created_at`,
          [dto.userId, dto.level, dto.reason, actorId, expiresAt],
        )
      ).rows;
      await this.audit(
        client,
        actorId,
        `admin.moderation.penalty_${dto.level}`,
        'user_penalties',
        rows[0].id,
        {
          user_id: dto.userId,
          level: dto.level,
          reason: dto.reason,
          expires_at: expiresAt?.toISOString() ?? null,
          ip_sha256: ipSha256(actorIp),
        },
      );
      return { ...rows[0], suggestedLevel: suggestedPenaltyLevel(prior) };
    });
  }

  async listPenalties(q: PenaltyListQuery) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const status = q.status ?? 'active';
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.userId) {
      params.push(q.userId);
      where.push(`user_id = $${params.length}`);
    }
    if (status === 'active')
      where.push(`revoked_at IS NULL AND starts_at <= now()
                  AND (expires_at IS NULL OR expires_at > now())`);
    else if (status === 'expired')
      where.push(`revoked_at IS NULL AND expires_at IS NOT NULL AND expires_at <= now()`);
    else if (status === 'revoked') where.push(`revoked_at IS NOT NULL`);
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const totalRows = await this.db.query<{ count: string }>(
      `SELECT count(*) AS count FROM user_penalties ${whereSql}`,
      [...params],
    );
    params.push(pageSize, (page - 1) * pageSize);
    const items = await this.db.query(
      `SELECT id, user_id, level, reason, issued_by, starts_at, expires_at,
              revoked_at, revoked_by, revoke_reason, created_at
         FROM user_penalties ${whereSql}
        ORDER BY created_at DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return { total: Number(totalRows[0].count), items };
  }

  /** Revoke a live penalty early; history stays, enforcement stops at once. */
  async revokePenalty(actorId: string, penaltyId: string, reason: string, actorIp: string) {
    return this.inTransaction(async (client) => {
      /* Staff-eligibility read serialises against role replacement,
         same lock createPenalty and setRoles take. */
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['vision:admin-roles']);
      const cur = (
        await client.query<
          PenaltyRow & { user_id: string; actor_is_admin?: boolean; owner_is_staff?: boolean }
        >(
          `SELECT id, user_id, level, reason, starts_at, expires_at, revoked_at,
                  EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                           WHERE ur.user_id = $2 AND r.code IN ('admin', 'super_admin'))
                    AS actor_is_admin,
                  EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                           WHERE ur.user_id = user_penalties.user_id
                             AND r.code IN ('admin', 'super_admin', 'moderator'))
                    AS owner_is_staff
             FROM user_penalties WHERE id = $1 FOR UPDATE`,
          [penaltyId, actorId],
        )
      ).rows[0];
      if (!cur)
        throw new NotFoundException({ code: 'PENALTY_NOT_FOUND', message: 'Penalty not found' });
      if (cur.user_id === actorId)
        throw new ForbiddenException({
          code: 'SELF_PENALTY',
          message: 'A moderator cannot revoke their own penalty',
        });
      if (!isPenaltyActive(cur))
        throw new BadRequestException({
          code: 'INVALID_TRANSITION',
          message: 'Penalty is already revoked or expired',
        });
      /* Mirrors creation: a staff penalty is lifted by an admin, not by
         the moderator who could never have issued it. */
      if (cur.owner_is_staff && !cur.actor_is_admin)
        throw new ForbiddenException({
          code: 'STAFF_PENALTY',
          message: 'Only an admin can revoke a staff penalty',
        });
      const rows = (
        await client.query(
          `UPDATE user_penalties
              SET revoked_at = now(), revoked_by = $2, revoke_reason = $3, updated_at = now()
            WHERE id = $1
           RETURNING id, user_id, level, reason, issued_by, starts_at, expires_at,
                     revoked_at, created_at`,
          [penaltyId, actorId, reason],
        )
      ).rows;
      await this.audit(
        client,
        actorId,
        'admin.moderation.penalty_revoked',
        'user_penalties',
        penaltyId,
        {
          user_id: cur.user_id,
          level: cur.level,
          reason,
          ip_sha256: ipSha256(actorIp),
        },
      );
      return rows[0];
    });
  }

  /** The signed-in user's own penalties, so a warn/suspension is never silent. */
  async myPenalties(userId: string) {
    const rows = await this.db.query<PenaltyRow & { revoke_reason: string | null }>(
      `SELECT id, level, reason, starts_at, expires_at, revoked_at, revoke_reason, created_at
         FROM user_penalties WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [userId],
    );
    return rows.map((r) => ({ ...r, active: isPenaltyActive(r) }));
  }

  // -------------------------------------------------------------------------
  // Part-offer reports (بلاغات عروض)
  // -------------------------------------------------------------------------

  /**
   * Report a live offer. Only offers a buyer can actually see (published,
   * unexpired, approved dealer) are reportable; the dealer cannot report
   * their own offer, and one open report per reporter is enforced here and
   * by the partial unique index.
   */
  async createOfferReport(reporterId: string, offerId: string, dto: CreateOfferReportDto) {
    /* A suspended/banned account must not flood the moderation queue
       with a report on every live offer. */
    await this.gate(reporterId, 'report');
    const offers = await this.db.query<{ seller_user_id: string }>(
      `SELECT s.user_id AS seller_user_id
         FROM part_offers o JOIN sellers s ON s.id = o.seller_id
        WHERE o.id = $1 AND o.status = 'published' AND o.expires_at > now()
          AND s.status = 'approved'
          AND NOT EXISTS (SELECT 1 FROM user_penalties up
                           WHERE up.user_id = s.user_id
                             AND up.level IN ('suspend', 'ban')
                             AND up.revoked_at IS NULL
                             AND up.starts_at <= now()
                             AND (up.expires_at IS NULL OR up.expires_at > now()))`,
      [offerId],
    );
    if (!offers[0]) throw new NotFoundException('offer not found');
    if (offers[0].seller_user_id === reporterId)
      throw new ForbiddenException({
        code: 'OWN_OFFER',
        message: 'A dealer cannot report their own offer',
      });
    try {
      const rows = await this.db.query(
        `INSERT INTO part_offer_reports (offer_id, reporter_id, category, reason)
         VALUES ($1,$2,$3,$4)
         RETURNING id, offer_id, reporter_id, category, reason, status, created_at`,
        [offerId, reporterId, dto.category, dto.reason],
      );
      return rows[0];
    } catch (err) {
      if ((err as { code?: string }).code === '23505')
        throw new ConflictException({
          code: 'OFFER_REPORT_EXISTS',
          message: 'You already have an open report on this offer',
        });
      throw err;
    }
  }

  /** Offer-report queue, oldest first, with the offer/dealer context inline. */
  async listOfferReports(q: OfferReportListQuery) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const status = q.status ?? 'open';
    const params: unknown[] = [status];
    let offerSql = '';
    if (q.offerId) {
      params.push(q.offerId);
      offerSql = ` AND r.offer_id = $${params.length}`;
    }
    const totalRows = await this.db.query<{ count: string }>(
      `SELECT count(*) AS count FROM part_offer_reports r WHERE r.status = $1${offerSql}`,
      [...params],
    );
    params.push(pageSize, (page - 1) * pageSize);
    const items = await this.db.query(
      `SELECT r.id, r.offer_id, r.reporter_id, r.category, r.reason, r.status,
              r.resolved_by, r.resolved_at, r.resolution_reason, r.resolution_comment, r.created_at,
              o.status AS offer_status, o.price_amount, o.currency_code, o.city,
              d.market_name, d.manufacturer, d.part_model,
              s.display_name AS dealer_name, s.slug AS dealer_slug,
              (SELECT count(*)::int FROM part_offer_reports r2
                WHERE r2.offer_id = r.offer_id AND r2.status = 'open') AS open_report_count
         FROM part_offer_reports r
         JOIN part_offers o ON o.id = r.offer_id
         JOIN part_definitions d ON d.id = o.definition_id
         JOIN sellers s ON s.id = o.seller_id
        WHERE r.status = $1${offerSql}
        ORDER BY r.created_at ASC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return { total: Number(totalRows[0].count), items };
  }

  /**
   * Close one open offer report exactly once, like community reports. With
   * `suspendOffer` on a resolved report the offer is suspended in the same
   * transaction (only from published/in_review, the legal moves); an offer
   * already sold/expired/suspended is left as it is and reported as such.
   */
  async resolveOfferReport(
    actorId: string,
    reportId: string,
    dto: ResolveOfferReportDto,
    actorIp: string,
  ) {
    // Reviewer decision: the comment is optional; the recorded resolution
    // reason is the decision type itself.
    const resolutionComment = normalizeResolutionComment(dto.comment, dto.reason);
    return this.inTransaction(async (client) => {
      const cur = (
        await client.query<{
          status: string;
          offer_id: string;
          reporter_id: string;
          seller_user_id: string;
        }>(
          `SELECT r.status, r.offer_id, r.reporter_id, s.user_id AS seller_user_id
             FROM part_offer_reports r
             JOIN part_offers o ON o.id = r.offer_id
             JOIN sellers s ON s.id = o.seller_id
            WHERE r.id = $1 FOR UPDATE OF r`,
          [reportId],
        )
      ).rows[0];
      if (!cur)
        throw new NotFoundException({
          code: 'OFFER_REPORT_NOT_FOUND',
          message: 'Part-offer report not found',
        });
      if (cur.seller_user_id === actorId || cur.reporter_id === actorId)
        throw new ForbiddenException({
          code: 'SELF_MODERATION',
          message: 'A moderator cannot resolve a report on their own offer or report',
        });
      if (cur.status !== 'open')
        throw new BadRequestException({
          code: 'INVALID_TRANSITION',
          message: `Report is already "${cur.status}"`,
        });
      let offerSuspended = false;
      if (dto.action === 'resolved' && dto.suspendOffer) {
        const offer = (
          await client.query<{ status: string }>(
            `SELECT status FROM part_offers WHERE id = $1 FOR UPDATE`,
            [cur.offer_id],
          )
        ).rows[0];
        if (offer && (offer.status === 'published' || offer.status === 'in_review')) {
          await client.query(
            `UPDATE part_offers
                SET status = 'suspended', stricter_review = true,
                    review_note = COALESCE($2, review_note), updated_at = now()
              WHERE id = $1`,
            [cur.offer_id, resolutionComment],
          );
          offerSuspended = true;
        }
      }
      await client.query(
        `UPDATE part_offer_reports
            SET status = $2, resolved_by = $3, resolved_at = now(),
                resolution_reason = $2, resolution_comment = $4
          WHERE id = $1`,
        [reportId, dto.action, actorId, resolutionComment],
      );
      await this.audit(
        client,
        actorId,
        `admin.moderation.offer_report_${dto.action}`,
        'part_offer_reports',
        reportId,
        {
          before: cur.status,
          after: dto.action,
          offer_id: cur.offer_id,
          offer_suspended: offerSuspended,
          resolution_reason: dto.action,
          comment: resolutionComment,
          ip_sha256: ipSha256(actorIp),
        },
      );
      return {
        id: reportId,
        offer_id: cur.offer_id,
        status: dto.action,
        reason: dto.action,
        resolution_reason: dto.action,
        comment: resolutionComment,
        resolution_comment: resolutionComment,
        offer_suspended: offerSuspended,
      };
    });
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

  private async inTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.db.pool.connect();
    try {
      await client.query('BEGIN');
      const out = await fn(client);
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }
}
