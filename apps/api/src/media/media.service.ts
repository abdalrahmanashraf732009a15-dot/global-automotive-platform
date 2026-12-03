import { Injectable } from '@nestjs/common';
import { Db } from '../db/db.module';
import { LicensesService, PublicLicense } from '../licenses/licenses.service';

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
    const rows = await this.db.query<{
      id: string;
      view_type: string;
      angle: string | null;
      color_name: string | null;
      alt_text: string | null;
      is_primary: boolean;
      license_id: string | null;
    }>(
      `SELECT i.id, i.view_type, i.angle, i.color_name, m.alt_text, i.is_primary, i.license_id
       FROM vehicle_images i JOIN media_assets m ON m.id = i.media_asset_id
       WHERE i.production_year_id = $1 AND (i.trim_id IS NULL OR i.trim_id = $2) AND i.status = 'published'
       ORDER BY i.is_primary DESC, i.sort_order, i.created_at`,
      [productionYearId, trimId],
    );
    const out: PublicImage[] = [];
    for (const r of rows) {
      const license = r.license_id ? await this.licenses.publicInfo(r.license_id) : null;
      if (!license) continue;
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
