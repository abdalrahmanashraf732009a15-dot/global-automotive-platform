import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import type { CameraPreset, CameraPresetList } from './camera-presets.types';

interface PresetRow {
  id: string;
  code: string;
  kind: 'exterior' | 'interior';
  position: number[];
  target: number[];
  fov: string;
  sort_order: number;
}

/**
 * Standard 3's interior views. camera_presets stores one row per named view; this
 * service reads them for one 3D model, optionally narrowed to a kind, and refuses a
 * model id that does not exist rather than returning an empty list that would read
 * as "this car has no interior".
 */
@Injectable()
export class CameraPresetsService {
  constructor(private readonly db: Db) {}

  async list(modelId: string, kind?: string): Promise<CameraPresetList> {
    if (kind !== undefined && kind !== 'exterior' && kind !== 'interior') {
      throw new BadRequestException(`kind must be exterior or interior, not ${kind}`);
    }
    const model = await this.db.query(
      `SELECT 1 FROM vehicle_3d_models
        WHERE id = $1 AND status = 'published' AND license_is_approved(license_id)`,
      [modelId],
    );
    if (model.length !== 1) throw new NotFoundException(`3D model ${modelId} does not exist`);

    const params: unknown[] = [modelId];
    let where = 'vehicle_3d_model_id = $1';
    if (kind) {
      params.push(kind);
      where += ' AND kind = $2';
    }
    const rows = await this.db.query<PresetRow>(
      `SELECT id, code, kind, position, target, fov, sort_order
         FROM camera_presets
        WHERE ${where}
        ORDER BY sort_order, code`,
      params,
    );
    const items: CameraPreset[] = rows.map((r) => ({
      id: r.id,
      code: r.code,
      kind: r.kind,
      position: r.position,
      target: r.target,
      fov: Number(r.fov),
      sortOrder: r.sort_order,
    }));
    return {
      modelId,
      kind: kind ?? null,
      items,
      interiorCount: items.filter((i) => i.kind === 'interior').length,
    };
  }
}
