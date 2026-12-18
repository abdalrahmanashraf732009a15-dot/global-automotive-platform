import { Injectable } from '@nestjs/common';
import { Db } from '../db/db.module';
import { isAllowedLicenseType } from '../media/media-upload.service';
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
 * verified_by and verified_at set, an evidence file attached, and a licence type the platform can
 * honour in that row's own scope (Order 018 for 2D: CC-BY-SA, NC and ND refused; order 068 §4 for
 * 3D: CC-BY-SA allowed with credit, NC and ND still refused; migration 0042 added the scope).
 */
@Injectable()
export class LicensesService {
  constructor(private readonly db: Db) {}

  async isApproved(licenseId: string | null): Promise<boolean> {
    if (!licenseId) return false;
    const rows = await this.db.query<{
      verification_status: string;
      commercial_use_allowed: boolean | null;
      verified_by: string | null;
      verified_at: Date | null;
      evidence_media_asset_id: string | null;
      license_type: string;
      license_scope: string | null;
    }>(
      `SELECT verification_status, commercial_use_allowed, verified_by, verified_at,
              evidence_media_asset_id, license_type, license_scope
       FROM asset_licenses WHERE id = $1`,
      [licenseId],
    );
    const r = rows[0];
    if (!r) return false;
    return (
      r.verification_status === 'verified' &&
      r.commercial_use_allowed === true &&
      r.verified_by !== null &&
      r.verified_at !== null &&
      r.evidence_media_asset_id !== null &&
      isAllowedLicenseType(r.license_type, r.license_scope === '3d' ? '3d' : '2d')
    );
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
