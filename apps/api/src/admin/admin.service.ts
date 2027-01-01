import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PoolClient } from 'pg';
import { Db } from '../db/db.module';
import {
  REVIEW_TABLE_SPECS,
  ReviewTable,
  ReviewTableSpec,
  isReviewTable,
  reviewTableSpec,
  VERIFICATION_TABLES,
} from './allowed-tables';
import { ipSha256 } from './admin-users.service';
import { ApproveDto, RejectDto, ReviewActionResponse } from './dto/approve.dto';
import {
  AdminSummary,
  AuditActions,
  AuditActionsQuery,
  AuditList,
  AuditQuery,
  LicenceInfo,
  ModerationCounts,
  ReviewListQuery,
  ReviewQueue,
  ReviewRow,
  ReviewSummary,
  ReviewTableSummary,
} from './dto/filter.dto';

export interface Actor {
  /** The authenticated user id; the verification_audit reviewer and the audit_logs actor. */
  id: string;
  ip: string;
}

interface RowState {
  status: string;
  license_id: string | null;
}

/** A refused write, already shaped as the API's error body. */
export class ReviewError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/**
 * The admin review console's reads and writes (WP12, order 042).
 *
 * Every write goes through the database's own gate rather than around it:
 *  - a verification row is approved with fn_approve_verified(), the only route
 *    to 'verified' that migration 0012 allows, and the session context the guard
 *    consumes is set explicitly first (set_config('app.actor' / 'app.reason' /
 *    'app.confidence', …, true));
 *  - a rejection sets verification_status = 'rejected' with the same session
 *    context, so the AFTER trigger verification_status_audit records who refused
 *    the row, when, and why. fn_approve_verified() cannot do this: it only writes
 *    'verified';
 *  - a picture is displayed or a 3D file published only through the guards the
 *    schema already carries (media_display_guard, license_guard). This service
 *    pre-checks the same rules so the reviewer gets a named error instead of a
 *    constraint violation.
 *
 * Table and column names interpolated into SQL come from allowed-tables.ts only.
 */
@Injectable()
export class AdminService {
  constructor(private readonly db: Db) {}

  // ---------------------------------------------------------------- summary

  async summary(): Promise<AdminSummary> {
    const users = await this.db.query<{ count: string }>('SELECT count(*) AS count FROM users');
    const moderation = await this.db.query<{ status: string; count: string }>(
      `SELECT status, count(*) AS count FROM (
         SELECT status::text AS status FROM community_posts
         UNION ALL
         SELECT status::text AS status FROM comments
       ) t GROUP BY status`,
    );
    const counts: ModerationCounts = { published: 0, hidden: 0, removed: 0, total: 0 };
    for (const row of moderation) {
      const n = Number(row.count);
      if (row.status === 'published') counts.published += n;
      else if (row.status === 'hidden') counts.hidden += n;
      else if (row.status === 'removed') counts.removed += n;
      counts.total += n;
    }
    const audit = await this.db.query<{ count: string }>(
      'SELECT count(*) AS count FROM verification_audit',
    );
    const review = await this.tableSummaries();
    return {
      users: Number(users[0]?.count ?? 0),
      moderation: counts,
      review,
      pending: review.reduce((sum, t) => sum + t.pending, 0),
      auditEvents: Number(audit[0]?.count ?? 0),
    };
  }

  async reviewSummary(): Promise<ReviewSummary> {
    const tables = await this.tableSummaries();
    return { tables, pending: tables.reduce((sum, t) => sum + t.pending, 0) };
  }

  private async tableSummaries(): Promise<ReviewTableSummary[]> {
    const out: ReviewTableSummary[] = [];
    for (const spec of REVIEW_TABLE_SPECS) {
      const rows = await this.db.query<{ status: string; count: string }>(
        `SELECT t.${spec.statusColumn}::text AS status, count(*) AS count
           FROM public.${spec.table} t GROUP BY 1`,
      );
      const counts: Record<string, number> = {};
      for (const status of spec.statuses) counts[status] = 0;
      let total = 0;
      let pending = 0;
      for (const row of rows) {
        const n = Number(row.count);
        counts[row.status] = (counts[row.status] ?? 0) + n;
        total += n;
        if (spec.pendingStatuses.includes(row.status)) pending += n;
      }
      out.push({
        table: spec.table,
        kind: spec.kind,
        statuses: [...spec.statuses],
        counts,
        total,
        pending,
      });
    }
    return out;
  }

  // ------------------------------------------------------------------ queue

  async queue(table: string, q: ReviewListQuery): Promise<ReviewQueue> {
    const spec = this.spec(table);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.status) {
      if (!spec.statuses.includes(q.status))
        throw new BadRequestException({
          code: 'INVALID_STATUS',
          message: `${table} has no status "${q.status}"`,
        });
      params.push(q.status);
      where.push(`t.${spec.statusColumn}::text = $${params.length}`);
    }
    if (q.q) {
      params.push(`%${q.q}%`);
      where.push(`(${spec.labelSql}) ILIKE $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const licenceSelect =
      spec.licenceColumn !== null
        ? `, t.${spec.licenceColumn} AS license_id`
        : spec.table === 'asset_licenses'
          ? `, t.id AS license_id, t.license_type AS licence_type,
               public.image_licence_family(t.license_type) AS licence_family,
               public.license_is_approved(t.id) AS licence_approved`
          : ', NULL::uuid AS license_id';

    const totalRows = await this.db.query<{ count: string }>(
      `SELECT count(*) AS count FROM public.${spec.table} t ${whereSql}`,
      params,
    );
    const pageParams = [...params, pageSize, (page - 1) * pageSize];
    const rows = await this.db.query<{
      id: string;
      label: string | null;
      status: string;
      updated_at: Date;
      license_id: string | null;
      licence_type?: string;
      licence_family?: string | null;
      licence_approved?: boolean;
    }>(
      `SELECT t.id, (${spec.labelSql}) AS label, t.${spec.statusColumn}::text AS status,
              t.updated_at${licenceSelect}
         FROM public.${spec.table} t ${whereSql}
        ORDER BY t.updated_at DESC, t.id
        LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
      pageParams,
    );

    const licences = await this.licences(
      rows.filter((r) => r.licence_type === undefined).map((r) => r.license_id),
    );
    const items: ReviewRow[] = rows.map((row) => ({
      id: row.id,
      label: row.label,
      status: row.status,
      updated_at: row.updated_at.toISOString(),
      licence:
        row.licence_type !== undefined
          ? {
              id: row.id,
              type: row.licence_type,
              family: row.licence_family ?? null,
              approved: row.licence_approved === true,
            }
          : (licences.get(row.license_id ?? '') ?? null),
    }));

    return {
      table: spec.table,
      kind: spec.kind,
      statusColumn: spec.statusColumn,
      statuses: [...spec.statuses],
      total: Number(totalRows[0]?.count ?? 0),
      items,
    };
  }

  /** Licence facts for a set of ids, in one query. */
  async licences(ids: (string | null)[]): Promise<Map<string, LicenceInfo>> {
    const wanted = [...new Set(ids.filter((id): id is string => !!id))];
    const out = new Map<string, LicenceInfo>();
    if (wanted.length === 0) return out;
    const rows = await this.db.query<{
      id: string;
      type: string;
      family: string | null;
      approved: boolean;
    }>(
      `SELECT l.id, l.license_type AS type,
              public.image_licence_family(l.license_type) AS family,
              public.license_is_approved(l.id) AS approved
         FROM asset_licenses l WHERE l.id = ANY($1::uuid[])`,
      [wanted],
    );
    for (const row of rows)
      out.set(row.id, {
        id: row.id,
        type: row.type,
        family: row.family,
        approved: row.approved,
      });
    return out;
  }

  // ------------------------------------------------------------- approve/reject

  async approve(
    table: string,
    id: string,
    dto: ApproveDto,
    actor: Actor,
  ): Promise<ReviewActionResponse> {
    const spec = this.spec(table);
    const confidence = dto.confidence ?? 100;
    return this.transaction(async (client) => {
      const before = await this.lockRow(client, spec, id);
      const status = await this.applyApproval(
        client,
        spec,
        id,
        before,
        confidence,
        dto.reason,
        actor,
      );
      await this.audit(client, actor, 'admin.review.approve', spec.table, id, {
        before: before.status,
        after: status,
        reason: dto.reason,
        confidence: spec.kind === 'verification' ? confidence : undefined,
        ip_sha256: ipSha256(actor.ip),
      });
      return { table: spec.table, id, status };
    });
  }

  async reject(
    table: string,
    id: string,
    dto: RejectDto,
    actor: Actor,
  ): Promise<ReviewActionResponse> {
    const spec = this.spec(table);
    return this.transaction(async (client) => {
      const before = await this.lockRow(client, spec, id);
      const status = await this.applyRejection(client, spec, id, before, dto.reason, actor);
      await this.audit(client, actor, 'admin.review.reject', spec.table, id, {
        before: before.status,
        after: status,
        reason: dto.reason,
        ip_sha256: ipSha256(actor.ip),
      });
      return { table: spec.table, id, status };
    });
  }

  /**
   * One approval, inside the caller's transaction. Shared by the single-row and
   * the bulk route so both go through exactly the same gate.
   */
  async applyApproval(
    client: PoolClient,
    spec: ReviewTableSpec,
    id: string,
    before: RowState,
    confidence: number,
    reason: string,
    actor: Actor,
  ): Promise<string> {
    /* Approval is a pending-state transition only. Archived/published and
       rejected/deprecated rows are terminal here; the generic and bulk
       routes must not resurrect them around a dedicated console gate. */
    if (!spec.pendingStatuses.includes(before.status)) {
      throw new ConflictException({
        code: before.status === 'verified' ? 'ALREADY_VERIFIED' : 'INVALID_TRANSITION',
        message: `Cannot approve a ${spec.table} row from ${before.status}`,
      });
    }
    if (spec.kind === 'verification') {
      if (before.status === 'verified')
        throw new ConflictException({
          code: 'ALREADY_VERIFIED',
          message: 'This row is already verified',
        });
      if (spec.table === 'asset_licenses') await this.requireLicenceEvidence(client, id);
      await this.setContext(client, actor, reason, confidence);
      try {
        await client.query('SELECT public.fn_approve_verified($1, $2, $3, $4, $5)', [
          spec.table,
          id,
          confidence,
          actor.id,
          reason,
        ]);
      } catch (err) {
        throw mapDbError(err);
      }
      return 'verified';
    }

    if (spec.kind === 'display') {
      if (!reason || reason.trim().length < 3)
        throw new BadRequestException({
          code: 'REASON_REQUIRED',
          message: 'Displaying a picture needs a reason that names its licence',
        });
      const licence = await this.requireDisplayableLicence(client, before.license_id);
      if (!reason.toLowerCase().includes(licence.family.toLowerCase()))
        throw new BadRequestException({
          code: 'REASON_MUST_NAME_LICENCE',
          message: `The reason must name the licence family (${licence.family})`,
        });
      await this.setContext(client, actor, reason, null);
      try {
        await client.query(
          `UPDATE public.media_assets
            SET display_status = 'displayed', display_verified_by = $2,
                display_verified_at = now(), display_reason = $3, display_note = $3,
                updated_at = now()
            WHERE id = $1`,
          [id, actor.id, reason],
        );
      } catch (err) {
        throw mapDbError(err);
      }
      return 'displayed';
    }

    // publish
    const approved = before.license_id
      ? await this.licenceApproved(client, before.license_id)
      : false;
    if (!approved)
      throw new ConflictException({
        code: 'LICENCE_NOT_APPROVED',
        message: 'Published content needs an approved licence (verified, commercial use, evidence)',
      });
    await this.setContext(client, actor, reason, null);
    try {
      await client.query(
        `UPDATE public.${spec.table} SET status = 'published', updated_at = now() WHERE id = $1`,
        [id],
      );
    } catch (err) {
      throw mapDbError(err);
    }
    return 'published';
  }

  async applyRejection(
    client: PoolClient,
    spec: ReviewTableSpec,
    id: string,
    before: RowState,
    reason: string,
    actor: Actor,
  ): Promise<string> {
    /* Rejection is a live-state transition (pending review or an explicit
       takedown of a live row), never a no-op audit on a terminal row and
       never a rewrite of deprecated/archived history. */
    const rejectable =
      spec.kind === 'verification'
        ? ['unverified', 'in_review', 'verified']
        : spec.kind === 'display'
          ? ['displayed']
          : ['draft', 'in_review', 'published'];
    if (!rejectable.includes(before.status)) {
      throw new ConflictException({
        code: 'INVALID_TRANSITION',
        message: `Cannot reject a ${spec.table} row from ${before.status}`,
      });
    }
    await this.setContext(client, actor, reason, null);
    if (spec.kind === 'verification') {
      /* Rejecting a licence must also withdraw what it displayed: the
         web image gates read media_assets.display_status, so a
         displayed record kept being served under a rejected licence. */
      if (spec.table === 'asset_licenses') {
        await client.query(
          `UPDATE public.vehicle_images SET status = 'draft', display_status = 'withheld',
              display_status_reason = 'licence revoked', display_status_updated_at = now(),
              display_status_updated_by = $2, updated_at = now() WHERE license_id = $1`,
          [id, actor.id],
        );
        await client.query(
          `UPDATE public.media_assets
              SET status = 'draft', display_status = 'not_displayed', updated_at = now()
            WHERE license_id = $1`,
          [id],
        );
        /* The revocation guard also counts published 3D/product content:
           leaving it published made the rejection itself fail and roll
           back, so the licence stayed verified and the content live. */
        for (const table of ['assets_3d', 'vehicle_3d_models', 'product_images']) {
          await client.query(
            `UPDATE public.${table} SET status = 'draft', updated_at = now() WHERE license_id = $1`,
            [id],
          );
        }
      }
      await client.query(
        `UPDATE public.${spec.table}
            SET verification_status = 'rejected', updated_at = now()
          WHERE id = $1`,
        [id],
      );
      return 'rejected';
    }
    if (spec.kind === 'display') {
      await client.query(
        `UPDATE public.media_assets
            SET display_status = 'not_displayed', display_verified_by = $2,
                display_verified_at = now(), display_reason = $3, display_note = $3,
                updated_at = now()
          WHERE id = $1`,
        [id, actor.id, reason],
      );
      return 'not_displayed';
    }
    await client.query(
      `UPDATE public.${spec.table} SET status = 'archived', updated_at = now() WHERE id = $1`,
      [id],
    );
    return 'archived';
  }

  /** license_is_approved() as the database answers it, inside the caller's transaction. */
  private async licenceApproved(client: PoolClient, licenseId: string): Promise<boolean> {
    const rows = await client.query<{ approved: boolean }>(
      'SELECT public.license_is_approved($1) AS approved',
      [licenseId],
    );
    return rows.rows[0]?.approved === true;
  }

  private async requireLicenceEvidence(client: PoolClient, id: string): Promise<void> {
    const rows = await client.query<{ evidence: string | null }>(
      'SELECT evidence_media_asset_id::text AS evidence FROM asset_licenses WHERE id = $1',
      [id],
    );
    if (!rows.rows[0]?.evidence)
      throw new ConflictException({
        code: 'LICENCE_EVIDENCE_REQUIRED',
        message:
          'An asset licence is approved only with evidence attached (evidence_media_asset_id)',
      });
  }

  private async requireDisplayableLicence(
    client: PoolClient,
    licenseId: string | null,
  ): Promise<{ family: string; approved: boolean }> {
    if (!licenseId)
      throw new BadRequestException({
        code: 'NO_LICENCE',
        message: 'A picture is displayed only under a recorded licence',
      });
    const rows = await client.query<{
      family: string | null;
      approved: boolean;
    }>(
      `SELECT public.image_licence_family(l.license_type) AS family,
              public.license_is_approved(l.id) AS approved
         FROM asset_licenses l WHERE l.id = $1`,
      [licenseId],
    );
    const row = rows.rows[0];
    if (!row)
      throw new BadRequestException({ code: 'NO_LICENCE', message: 'The licence row is missing' });
    if (!row.family)
      throw new BadRequestException({
        code: 'LICENCE_NOT_DISPLAYABLE',
        message: 'This licence is not one of the seven a picture may be displayed under',
      });
    if (!row.approved)
      throw new ConflictException({
        code: 'LICENCE_NOT_APPROVED',
        message: 'The licence is not approved (verified, commercial use and evidence are required)',
      });
    return { family: row.family, approved: row.approved };
  }

  private async setContext(
    client: PoolClient,
    actor: Actor,
    reason: string,
    confidence: number | null,
  ): Promise<void> {
    await client.query(
      `SELECT set_config('app.actor', $1, true),
              set_config('app.reason', $2, true),
              set_config('app.confidence', $3, true)`,
      [actor.id, reason, confidence === null ? '' : String(confidence)],
    );
  }

  async lockRow(client: PoolClient, spec: ReviewTableSpec, id: string): Promise<RowState> {
    const rows = await client.query<{ status: string; license_id: string | null }>(
      `SELECT t.${spec.statusColumn}::text AS status${
        spec.licenceColumn
          ? `, t.${spec.licenceColumn}::text AS license_id`
          : ', NULL::text AS license_id'
      }
         FROM public.${spec.table} t WHERE t.id = $1 FOR UPDATE`,
      [id],
    );
    const row = rows.rows[0];
    if (!row)
      throw new NotFoundException({ code: 'RECORD_NOT_FOUND', message: 'Record not found' });
    return { status: row.status, license_id: row.license_id };
  }

  async audit(
    client: PoolClient,
    actor: Actor,
    action: string,
    entityType: string,
    entityId: string,
    changes: Record<string, unknown>,
  ): Promise<void> {
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, changes)
       VALUES ($1,$2,$3,$4,$5)`,
      [actor.id, action, entityType, entityId, JSON.stringify(changes)],
    );
  }

  async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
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

  spec(table: string): ReviewTableSpec {
    if (!isReviewTable(table))
      throw new BadRequestException({
        code: 'INVALID_TABLE',
        message: `Not a reviewable table: ${table}`,
      });
    return reviewTableSpec(table as ReviewTable);
  }

  // ------------------------------------------------------------------- audit

  async auditTrail(q: AuditQuery): Promise<AuditList> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.table) {
      if (!VERIFICATION_TABLES.includes(q.table as ReviewTable))
        throw new BadRequestException({
          code: 'INVALID_TABLE',
          message: `The verification trail has no rows for ${q.table}`,
        });
      params.push(q.table);
      where.push(`table_name = $${params.length}`);
    }
    if (q.reviewer) {
      params.push(q.reviewer);
      where.push(`reviewer = $${params.length}`);
    }
    if (q.recordId) {
      params.push(q.recordId);
      where.push(`record_id = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = await this.db.query<{ count: string }>(
      `SELECT count(*) AS count FROM verification_audit ${whereSql}`,
      params,
    );
    const pageParams = [...params, pageSize, (page - 1) * pageSize];
    const rows = await this.db.query<{
      id: string;
      table_name: string;
      record_id: string;
      old_status: string | null;
      new_status: string;
      confidence_level: number | null;
      reviewer: string | null;
      reason: string | null;
      at: Date;
    }>(
      `SELECT id::text AS id, table_name, record_id, old_status::text AS old_status,
              new_status::text AS new_status, confidence_level, reviewer, reason, at
         FROM verification_audit ${whereSql}
        ORDER BY at DESC, id DESC
        LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
      pageParams,
    );
    return {
      total: Number(total[0]?.count ?? 0),
      items: rows.map((row) => ({ ...row, at: row.at.toISOString() })),
    };
  }

  async auditActions(q: AuditActionsQuery): Promise<AuditActions> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.action) {
      params.push(q.action);
      where.push(`action = $${params.length}`);
    }
    if (q.actor) {
      params.push(q.actor);
      where.push(`actor_user_id = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = await this.db.query<{ count: string }>(
      `SELECT count(*) AS count FROM audit_logs ${whereSql}`,
      params,
    );
    const pageParams = [...params, pageSize, (page - 1) * pageSize];
    const rows = await this.db.query<{
      id: string;
      actor_user_id: string | null;
      action: string;
      entity_type: string;
      entity_id: string | null;
      changes: Record<string, unknown> | null;
      created_at: Date;
    }>(
      `SELECT id, actor_user_id, action, entity_type, entity_id, changes, created_at
         FROM audit_logs ${whereSql}
        ORDER BY created_at DESC, id
        LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
      pageParams,
    );
    return {
      total: Number(total[0]?.count ?? 0),
      items: rows.map((row) => ({ ...row, created_at: row.created_at.toISOString() })),
    };
  }
}

/** A database refusal, translated into the API's own error codes. */
export function mapDbError(err: unknown): Error {
  const e = err as { code?: string; constraint?: string; message?: string };
  const text = `${e.constraint ?? ''} ${e.message ?? ''}`;
  if (e.code === 'no_data_found')
    return new NotFoundException({
      code: 'RECORD_NOT_FOUND',
      message: 'Record not found or already verified',
    });
  if (e.code === 'invalid_parameter_value')
    return new BadRequestException({ code: 'TABLE_NOT_ALLOWED', message: text.trim() });
  if (e.code === 'check_violation' && /ck_license_verified_fields/.test(text))
    return new ConflictException({
      code: 'LICENCE_EVIDENCE_REQUIRED',
      message: 'An asset licence is approved only with evidence attached (evidence_media_asset_id)',
    });
  if (e.code === 'check_violation' && /licen[cs]e/.test(text))
    return new ConflictException({
      code: 'LICENCE_NOT_APPROVED',
      message: 'Published content needs an approved licence (verified, commercial use, evidence)',
    });
  if (e.code === 'insufficient_privilege')
    return new BadRequestException({
      code: 'VERIFICATION_GUARD',
      message: 'The verification guard refused this write',
    });
  return err instanceof Error ? err : new Error(String(err));
}
