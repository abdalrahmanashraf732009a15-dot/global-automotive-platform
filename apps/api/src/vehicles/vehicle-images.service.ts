import { Injectable } from '@nestjs/common';
import { Db } from '../db/db.module';
import {
  ImageDisplayStatus,
  ServableImage,
  resolveServableImage,
  servableImageSql,
} from './image-display';

/** A picture row with its publish state and its display decision side by side. */
export interface VehicleImageRecord {
  id: string;
  viewType: string;
  angle: string | null;
  colorName: string | null;
  isPrimary: boolean;
  altText: string | null;
  publishStatus: string;
  displayStatus: ImageDisplayStatus;
  displayStatusReason: string | null;
}

interface ImageRow {
  id: string;
  view_type: string;
  angle: string | null;
  color_name: string | null;
  is_primary: boolean;
  alt_text: string | null;
  status: string;
  display_status: ImageDisplayStatus;
  display_status_reason: string | null;
  storage_key: string;
  license_type: string | null;
}

/**
 * The pictures of one car row: the production year's pictures plus the ones tied
 * to the trim the configuration sits on, which is the same set the catalogue
 * reads. A trim-specific row and a year-wide row both belong to the car.
 */
const IMAGE_SELECT = `
SELECT i.id, i.view_type, i.angle, i.color_name, i.is_primary,
       m.alt_text, m.storage_key, i.status, i.display_status, i.display_status_reason,
       l.license_type
FROM vehicle_configurations vc
JOIN trims t ON t.id = vc.trim_id
JOIN production_years py ON py.id = t.production_year_id
JOIN vehicle_images i ON i.production_year_id = py.id AND (i.trim_id IS NULL OR i.trim_id = vc.trim_id)
JOIN media_assets m ON m.id = i.media_asset_id
LEFT JOIN asset_licenses l ON l.id = i.license_id
WHERE vc.id = $1`;

const IMAGE_ORDER = 'ORDER BY i.is_primary DESC, i.sort_order, i.created_at';

@Injectable()
export class VehicleImagesService {
  constructor(private readonly db: Db) {}

  /**
   * Every picture the car row has, in the order the page draws them, whatever its
   * publish state and display decision. This is the inspection read: it answers
   * "what pictures exist for this car and what has been decided about each one".
   */
  async listForVehicle(vehicleConfigurationId: string): Promise<VehicleImageRecord[]> {
    const rows = await this.db.query<ImageRow>(`${IMAGE_SELECT} ${IMAGE_ORDER}`, [
      vehicleConfigurationId,
    ]);
    return rows.map((row) => ({
      id: row.id,
      viewType: row.view_type,
      angle: row.angle,
      colorName: row.color_name,
      isPrimary: row.is_primary,
      altText: row.alt_text,
      publishStatus: row.status,
      displayStatus: row.display_status,
      displayStatusReason: row.display_status_reason,
    }));
  }

  /**
   * The pictures the page may draw for this car: published, and displayed under
   * the display rule (a generated picture only when its reason says so, and then
   * with the AI badge). Licence approval is not asked here: it is a separate gate
   * that stays with the licence (`license_is_approved()` and MediaService), which
   * is the whole point of the split this migration makes.
   */
  async findServableByVehicle(vehicleConfigurationId: string): Promise<ServableImage[]> {
    const rows = await this.db.query<ImageRow>(
      `${IMAGE_SELECT} AND ${servableImageSql()} AND i.status = 'published' ${IMAGE_ORDER}`,
      [vehicleConfigurationId],
    );
    const servable: ServableImage[] = [];
    for (const row of rows) {
      const image = resolveServableImage({
        id: row.id,
        storageKey: row.storage_key,
        altText: row.alt_text,
        displayStatus: row.display_status,
        displayStatusReason: row.display_status_reason,
        licenseType: row.license_type,
      });
      if (image) servable.push(image);
    }
    return servable;
  }
}
