import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Db } from '../db/db.module';
import { Actor, AdminService } from './admin.service';
import { ipSha256 } from './admin-users.service';
import { Model3dStatusDto, Model3dStatusResponse } from './dto/approve.dto';
import { Model3dRow, Models3dList, Models3dQuery } from './dto/filter.dto';

/**
 * 3D models (WP12): the models the studio can load, the licence each one stands
 * on, and the switch that publishes or withdraws one.
 *
 * Publishing is the database's decision (license_guard in the baseline): a model
 * reaches 'published' only with an approved licence. This service asks first, so
 * a reviewer reads which licence is missing instead of a constraint violation.
 */
@Injectable()
export class Models3dService {
  constructor(
    private readonly db: Db,
    private readonly admin: AdminService,
  ) {}

  async list(q: Models3dQuery): Promise<Models3dList> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.status) {
      params.push(q.status);
      where.push(`m.status::text = $${params.length}`);
    }
    if (q.search) {
      params.push(`%${q.search}%`);
      where.push(`(m.name ILIKE $${params.length} OR g.code ILIKE $${params.length})`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = await this.db.query<{ count: string }>(
      `SELECT count(*) AS count FROM vehicle_3d_models m
         JOIN generations g ON g.id = m.generation_id ${whereSql}`,
      params,
    );
    const pageParams = [...params, pageSize, (page - 1) * pageSize];
    const rows = await this.db.query<{
      id: string;
      name: string;
      version: number;
      status: string;
      poly_count: number | null;
      source_note: string | null;
      vehicle: string | null;
      assets: string;
      created_at: Date;
      updated_at: Date;
      licence_id: string | null;
      licence_type: string | null;
      licence_family: string | null;
      licence_approved: boolean | null;
    }>(
      `SELECT m.id, m.name, m.version, m.status::text AS status, m.poly_count, m.source_note,
              b.name || ' ' || mo.name || ' · ' || g.code AS vehicle,
              (SELECT count(*) FROM assets_3d a WHERE a.vehicle_3d_model_id = m.id) AS assets,
              m.created_at, m.updated_at, l.id AS licence_id, l.license_type AS licence_type,
              public.image_licence_family(l.license_type) AS licence_family,
              public.license_is_approved(l.id) AS licence_approved
         FROM vehicle_3d_models m
         JOIN generations g ON g.id = m.generation_id
         JOIN vehicle_models mo ON mo.id = g.model_id
         JOIN brands b ON b.id = mo.brand_id
         LEFT JOIN asset_licenses l ON l.id = m.license_id
         ${whereSql}
        ORDER BY m.updated_at DESC, m.id
        LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
      pageParams,
    );
    const items: Model3dRow[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      version: row.version,
      status: row.status,
      poly_count: row.poly_count,
      source_note: row.source_note,
      vehicle: row.vehicle,
      licence: row.licence_id
        ? {
            id: row.licence_id,
            type: row.licence_type ?? '',
            family: row.licence_family,
            approved: row.licence_approved === true,
          }
        : null,
      assets: Number(row.assets),
      created_at: row.created_at.toISOString(),
      updated_at: row.updated_at.toISOString(),
    }));
    return { total: Number(total[0]?.count ?? 0), items };
  }

  async setStatus(id: string, dto: Model3dStatusDto, actor: Actor): Promise<Model3dStatusResponse> {
    return this.admin.transaction(async (client) => {
      const current = await client.query<{
        status: string;
        license_id: string | null;
        poly_count: number | null;
      }>(
        'SELECT status::text AS status, license_id::text AS license_id, poly_count FROM vehicle_3d_models WHERE id = $1 FOR UPDATE',
        [id],
      );
      const row = current.rows[0];
      if (!row)
        throw new NotFoundException({ code: 'MODEL_NOT_FOUND', message: '3D model not found' });
      if (row.status === dto.status) return { id, status: dto.status };

      // The transition is judged before the licence: an archived model is not
      // published again from here whatever licence it carries.
      if (dto.status === 'published' && row.status === 'archived')
        throw new BadRequestException({
          code: 'INVALID_TRANSITION',
          message: 'An archived model is not published again from this console',
        });

      if (dto.status === 'published') {
        // Standard 1 (0004): a published model needs a licence and a poly count.
        if (row.poly_count === null)
          throw new ConflictException({
            code: 'POLY_COUNT_REQUIRED',
            message: 'A published model needs its poly count recorded (standard 1)',
          });
        if (!row.license_id)
          throw new ConflictException({
            code: 'LICENCE_REQUIRED',
            message: 'A published model needs a licence',
          });
        const approved = await client.query<{ approved: boolean }>(
          'SELECT public.license_is_approved($1) AS approved',
          [row.license_id],
        );
        if (approved.rows[0]?.approved !== true)
          throw new ConflictException({
            code: 'LICENCE_NOT_APPROVED',
            message:
              'Published content needs an approved licence (verified, commercial use, evidence)',
          });
      }

      await client.query(
        "SELECT set_config('app.actor', $1, true), set_config('app.reason', $2, true)",
        [actor.id, `status ${row.status} -> ${dto.status}`],
      );
      await client.query(
        'UPDATE vehicle_3d_models SET status = $2, updated_at = now() WHERE id = $1',
        [id, dto.status],
      );
      await this.admin.audit(client, actor, 'admin.models3d.set_status', 'vehicle_3d_model', id, {
        before: row.status,
        after: dto.status,
        ip_sha256: ipSha256(actor.ip),
      });
      return { id, status: dto.status };
    });
  }
}
