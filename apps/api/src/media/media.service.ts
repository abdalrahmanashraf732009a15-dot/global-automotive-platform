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
  /* The file's storage key, the same key the summary's imageKey carries for
     the primary image: without it a client could name the gallery rows but
     never draw one. Only published, displayed, licence-approved rows reach
     this list, so the key is never an unlicensed picture's. */
  storageKey: string;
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
      > &
        Pick<Selectable<MediaAssets>, 'alt_text' | 'storage_key'>
    >(
      `SELECT i.id, i.view_type, i.angle, i.color_name, m.alt_text, m.storage_key, i.is_primary, i.license_id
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
        storageKey: r.storage_key,
        isPrimary: r.is_primary,
        license,
      });
    }
    return out;
  }
}
