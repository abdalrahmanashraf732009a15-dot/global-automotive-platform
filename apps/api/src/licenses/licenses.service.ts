import { Injectable } from '@nestjs/common';
import { Db } from '../db/db.module';
import type { AssetLicenses, Selectable } from '@gap/db/src/db-types';

export interface PublicLicense {
  licenseType: string;
  sourceName: string;
  sourceUrl: string;
  attributionText: string | null;
}

/**
 * The API re-checks licence approval itself (rule C6). The database guard is the last line of
 * defence; this service means the API never serves an asset on the strength of a status column alone.
 * "Approved" mirrors the SQL function license_is_approved(): verified, commercial use allowed,
 * verified_by and verified_at set, and an evidence file attached.
 */
@Injectable()
export class LicensesService {
  constructor(private readonly db: Db) {}

  async isApproved(licenseId: string | null): Promise<boolean> {
    if (!licenseId) return false;
    const rows = await this.db.query<{ ok: boolean }>(
      `SELECT (verification_status = 'verified' AND commercial_use_allowed IS TRUE AND verified_by IS NOT NULL
               AND verified_at IS NOT NULL AND evidence_media_asset_id IS NOT NULL) AS ok
       FROM asset_licenses WHERE id = $1`,
      [licenseId],
    );
    return rows[0]?.ok === true;
  }

  async publicInfo(licenseId: string): Promise<PublicLicense | null> {
    if (!(await this.isApproved(licenseId))) return null;
    const rows = await this.db.query<
      Pick<
        Selectable<AssetLicenses>,
        'license_type' | 'source_name' | 'source_url' | 'attribution_text'
      >
    >(
      'SELECT license_type, source_name, source_url, attribution_text FROM asset_licenses WHERE id = $1',
      [licenseId],
    );
    const r = rows[0];
    return r
      ? {
          licenseType: r.license_type,
          sourceName: r.source_name,
          sourceUrl: r.source_url,
          attributionText: r.attribution_text,
        }
      : null;
  }
}
