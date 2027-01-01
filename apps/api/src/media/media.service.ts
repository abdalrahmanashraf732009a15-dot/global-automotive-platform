import { Injectable } from '@nestjs/common';
import { Db } from '../db/db.module';
import { LicensesService, PublicLicense } from '../licenses/licenses.service';
import { isGeneratedLicenseType } from '../vehicles/image-display';
import type { MediaAssets, Selectable, VehicleImages } from '@gap/db/src/db-types';

export interface PublicImage {
  id: string;
  viewType: string;
  angle: string | null;
  colorName: string | null;
  altText: string | null;
  isPrimary: boolean;
  license: PublicLicense;
}

@Injectable()
export class MediaService {
  constructor(
    private readonly db: Db,
    private readonly licenses: LicensesService,
  ) {}

  /**
   * Published images for a trim, each with its licence. An image whose licence is missing or not
   * approved is dropped, even if the row says published (rule C6: refuse media with no licence evidence).
   */
  async imagesForTrim(productionYearId: string, trimId: string): Promise<PublicImage[]> {
    // Join projection: vehicle_images columns from the generated types + alt_text from media_assets.
    const rows = await this.db.query<
      Pick<
        Selectable<VehicleImages>,
        'id' | 'view_type' | 'angle' | 'color_name' | 'is_primary' | 'license_id'
      > & { alt_text: Selectable<MediaAssets>['alt_text'] }
    >(
      `SELECT i.id, i.view_type, i.angle, i.color_name, m.alt_text, i.is_primary, i.license_id
       FROM vehicle_images i JOIN media_assets m ON m.id = i.media_asset_id
       WHERE i.production_year_id = $1 AND (i.trim_id IS NULL OR i.trim_id = $2) AND i.status = 'published'
         AND i.display_status = 'displayed' AND m.display_status = 'displayed'
       ORDER BY i.is_primary DESC, i.sort_order, i.created_at`,
      [productionYearId, trimId],
    );
    const out: PublicImage[] = [];
    for (const r of rows) {
      const license = r.license_id ? await this.licenses.publicInfo(r.license_id) : null;
      if (!license || isGeneratedLicenseType(license.licenseType)) continue;
      out.push({
        id: r.id,
        viewType: r.view_type,
        angle: r.angle,
        colorName: r.color_name,
        altText: r.alt_text,
        isPrimary: r.is_primary,
        license,
      });
    }
    return out;
  }
}
