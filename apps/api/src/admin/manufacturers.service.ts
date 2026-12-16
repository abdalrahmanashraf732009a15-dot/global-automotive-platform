import { Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import { Actor, AdminService } from './admin.service';
import { ipSha256 } from './admin-users.service';
import { CompanyStatusDto, CompanyStatusResponse } from './dto/approve.dto';
import { CompaniesList, CompaniesQuery, CompanyRow } from './dto/filter.dto';

/**
 * The catalogue's companies (WP12): the manufacturers the catalogue is built on,
 * with how much of the catalogue hangs off each one, and the switch that keeps a
 * company in the catalogue or out of it.
 *
 * It lives on /admin/manufacturers because WP17's outreach CRM owns
 * /admin/companies: two different things are called a company here, and the
 * catalogue's one is a manufacturers row with is_active as its status.
 */
@Injectable()
export class ManufacturersService {
  constructor(
    private readonly db: Db,
    private readonly admin: AdminService,
  ) {}

  async list(q: CompaniesQuery): Promise<CompaniesList> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const where: string[] = [];
    const params: unknown[] = [];
    if (q.search) {
      params.push(`%${q.search}%`);
      where.push(`(m.name ILIKE $${params.length} OR m.slug ILIKE $${params.length})`);
    }
    if (q.status) {
      params.push(q.status === 'active');
      where.push(`m.is_active = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = await this.db.query<{ count: string }>(
      `SELECT count(*) AS count FROM manufacturers m ${whereSql}`,
      params,
    );
    const pageParams = [...params, pageSize, (page - 1) * pageSize];
    const rows = await this.db.query<{
      id: string;
      name: string;
      slug: string;
      country_code: string | null;
      website: string | null;
      is_active: boolean;
      brands: string;
      models: string;
      created_at: Date;
    }>(
      `SELECT m.id, m.name, m.slug, m.country_code, m.website, m.is_active, m.created_at,
              (SELECT count(*) FROM brands b WHERE b.manufacturer_id = m.id) AS brands,
              (SELECT count(*) FROM vehicle_models vm
                 JOIN brands b ON b.id = vm.brand_id
                WHERE b.manufacturer_id = m.id) AS models
         FROM manufacturers m ${whereSql}
        ORDER BY m.name
        LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
      pageParams,
    );
    const items: CompanyRow[] = rows.map((row) => ({
      ...row,
      brands: Number(row.brands),
      models: Number(row.models),
      created_at: row.created_at.toISOString(),
    }));
    return { total: Number(total[0]?.count ?? 0), items };
  }

  async setStatus(id: string, dto: CompanyStatusDto, actor: Actor): Promise<CompanyStatusResponse> {
    return this.admin.transaction(async (client) => {
      const current = await client.query<{ is_active: boolean }>(
        'SELECT is_active FROM manufacturers WHERE id = $1 FOR UPDATE',
        [id],
      );
      const row = current.rows[0];
      if (!row)
        throw new NotFoundException({ code: 'COMPANY_NOT_FOUND', message: 'Company not found' });
      if (row.is_active !== dto.is_active) {
        await client.query(
          'UPDATE manufacturers SET is_active = $2, updated_at = now() WHERE id = $1',
          [id, dto.is_active],
        );
        await this.admin.audit(client, actor, 'admin.companies.set_status', 'manufacturer', id, {
          before: row.is_active,
          after: dto.is_active,
          ip_sha256: ipSha256(actor.ip),
        });
      }
      return { id, is_active: dto.is_active };
    });
  }
}
