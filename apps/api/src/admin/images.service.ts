import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Db } from '../db/db.module';
import { Actor, AdminService } from './admin.service';
import { ipSha256 } from './admin-users.service';
import { ImageDisplayDto, ImageDisplayResponse } from './dto/approve.dto';
import { ImageRow, ImagesList, ImagesQuery, LicenceInfo } from './dto/filter.dto';

/**
 * Pictures (WP12): every media asset with the licence it stands on, and the
 * switch that decides whether the site may show it.
 *
 * The rule is the database's (order 018/022, migration 0019): a picture is
 * displayed only under one of seven licence families, on an approved licence, by
 * a named person, with a reason that names the family. This service asks the same
 * questions first so the reviewer reads a sentence instead of a constraint
 * violation, then writes through the guard with the session context set.
 */
@Injectable()
export class ImagesService {
  constructor(
    private readonly db: Db,
    private readonly admin: AdminService,
  ) {}

  async list(q: ImagesQuery): Promise<ImagesList> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.display) {
      params.push(q.display);
      where.push(`a.display_status = $${params.length}`);
    }
    if (q.search) {
      params.push(`%${q.search}%`);
      where.push(`(a.storage_key ILIKE $${params.length} OR a.alt_text ILIKE $${params.length})`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = await this.db.query<{ count: string }>(
      `SELECT count(*) AS count FROM media_assets a ${whereSql}`,
      params,
    );
    const pageParams = [...params, pageSize, (page - 1) * pageSize];
    const rows = await this.db.query<{
      id: string;
      storage_key: string;
      mime_type: string;
      byte_size: string;
      width: number | null;
      height: number | null;
      alt_text: string | null;
      status: string;
      display_status: string;
      display_reason: string | null;
      created_at: Date;
      updated_at: Date;
      licence_id: string | null;
      licence_type: string | null;
      licence_family: string | null;
      licence_approved: boolean | null;
    }>(
      `SELECT a.id, a.storage_key, a.mime_type, a.byte_size::text AS byte_size, a.width, a.height,
              a.alt_text, a.status::text AS status, a.display_status, a.display_reason,
              a.created_at, a.updated_at, l.id AS licence_id, l.license_type AS licence_type,
              public.image_licence_family(l.license_type) AS licence_family,
              public.license_is_approved(l.id) AS licence_approved
         FROM media_assets a
         LEFT JOIN asset_licenses l ON l.id = a.license_id
         ${whereSql}
        ORDER BY a.updated_at DESC, a.id
        LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
      pageParams,
    );
    const items: ImageRow[] = rows.map((row) => ({
      id: row.id,
      storage_key: row.storage_key,
      mime_type: row.mime_type,
      byte_size: row.byte_size,
      width: row.width,
      height: row.height,
      alt_text: row.alt_text,
      status: row.status,
      display_status: row.display_status,
      display_reason: row.display_reason,
      licence: row.licence_id
        ? {
            id: row.licence_id,
            type: row.licence_type ?? '',
            family: row.licence_family,
            approved: row.licence_approved === true,
          }
        : null,
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    }));
    return { total: Number(total[0]?.count ?? 0), items };
  }

  async setDisplay(id: string, dto: ImageDisplayDto, actor: Actor): Promise<ImageDisplayResponse> {
    return this.admin.transaction(async (client) => {
      const current = await client.query<{
        display_status: string;
        license_id: string | null;
      }>(
        'SELECT display_status, license_id::text AS license_id FROM media_assets WHERE id = $1 FOR UPDATE',
        [id],
      );
      const row = current.rows[0];
      if (!row)
        throw new NotFoundException({ code: 'IMAGE_NOT_FOUND', message: 'Picture not found' });
      // A request to display is judged before the no-op check: a picture that is
      // already displayed still has to name its licence family, so the reason rule
      // cannot be skipped by repeating the current state.
      if (dto.display_status === 'displayed') {
        const reason = (dto.reason ?? '').trim();
        if (reason.length < 3)
          throw new BadRequestException({
            code: 'REASON_REQUIRED',
            message: 'Displaying a picture needs a reason that names its licence',
          });
        const licence = await this.licence(client, row.license_id);
        const family = licence.family ?? '';
        if (!reason.toLowerCase().includes(family.toLowerCase()))
          throw new BadRequestException({
            code: 'REASON_MUST_NAME_LICENCE',
            message: `The reason must name the licence family (${family})`,
          });
        await this.context(client, actor, reason);
        await client.query(
          `UPDATE media_assets
              SET display_status = 'displayed', display_verified_by = $2,
                  display_verified_at = now(), display_reason = $3, display_note = $3,
                  updated_at = now()
            WHERE id = $1`,
          [id, actor.id, reason],
        );
      } else {
        if (row.display_status === dto.display_status)
          return { id, display_status: dto.display_status };
        const reason = (dto.reason ?? '').trim() || 'withdrawn from display by a reviewer';
        await this.context(client, actor, reason);
        await client.query(
          `UPDATE media_assets
              SET display_status = 'not_displayed', display_verified_by = $2,
                  display_verified_at = now(), display_reason = $3, display_note = $3,
                  updated_at = now()
            WHERE id = $1`,
          [id, actor.id, reason],
        );
      }
      await this.admin.audit(client, actor, 'admin.images.set_display', 'media_asset', id, {
        before: row.display_status,
        after: dto.display_status,
        reason: dto.reason ?? null,
        ip_sha256: ipSha256(actor.ip),
      });
      return { id, display_status: dto.display_status };
    });
  }

  private async licence(
    client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> },
    licenseId: string | null,
  ): Promise<LicenceInfo> {
    if (!licenseId)
      throw new BadRequestException({
        code: 'NO_LICENCE',
        message: 'A picture is displayed only under a recorded licence',
      });
    const result = (await client.query(
      `SELECT l.id, l.license_type AS type,
              public.image_licence_family(l.license_type) AS family,
              public.license_is_approved(l.id) AS approved
         FROM asset_licenses l WHERE l.id = $1`,
      [licenseId],
    )) as { rows: LicenceInfo[] };
    const licence = result.rows[0];
    if (!licence)
      throw new BadRequestException({ code: 'NO_LICENCE', message: 'The licence row is missing' });
    if (!licence.family)
      throw new BadRequestException({
        code: 'LICENCE_NOT_DISPLAYABLE',
        message: 'This licence is not one of the seven a picture may be displayed under',
      });
    if (!licence.approved)
      throw new ConflictException({
        code: 'LICENCE_NOT_APPROVED',
        message: 'The licence is not approved (verified, commercial use and evidence are required)',
      });
    return licence;
  }

  private async context(
    client: { query: (sql: string, params?: unknown[]) => Promise<unknown> },
    actor: Actor,
    reason: string,
  ): Promise<void> {
    await client.query(
      `SELECT set_config('app.actor', $1, true), set_config('app.reason', $2, true)`,
      [actor.id, reason],
    );
  }
}
