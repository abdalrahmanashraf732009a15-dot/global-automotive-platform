import { Injectable } from '@nestjs/common';
import { Db } from '../db/db.module';
@Injectable()
export class ServiceCentersService {
  constructor(private readonly db: Db) {}
  async list(q: { market?: string; city?: string }) {
    const params: string[] = [];
    const where = [
      'is_placeholder = false',
      "verification_status NOT IN ('rejected', 'deprecated')",
    ];
    if (q.market) {
      params.push(q.market);
      where.push(`market_code = $${params.length}`);
    }
    if (q.city) {
      params.push(q.city);
      where.push(`city = $${params.length}`);
    }
    const rows = await this.db.query(
      `SELECT id, name, name_ar, market_code, city, address, phone, website,
              latitude, longitude, opening_hours, services, badges, verification_status
         FROM service_centers WHERE ${where.join(' AND ')}
        ORDER BY verification_status = 'verified' DESC, name LIMIT 200`,
      params,
    );
    return { data: rows, count: rows.length };
  }
}
