import { Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';

export interface GarageVehicle {
  id: string;
  vehicleConfigurationId: string;
  make: string;
  model: string;
  trim: string | null;
  year: number | null;
  nickname: string | null;
  colorName: string | null;
  notes: string | null;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GarageBuild {
  id: string;
  name: string;
  visibility: string;
  vehicleConfigurationId: string;
  updatedAt: string;
}

export interface GarageOverview {
  vehicles: GarageVehicle[];
  builds: GarageBuild[];
  counts: { vehicles: number; builds: number; favorites: number; communitySaves: number };
  activity: { kind: 'vehicle' | 'build'; label: string; at: string }[];
}

export interface GarageVehiclePatch {
  nickname?: string | null;
  colorName?: string | null;
  notes?: string | null;
  isPublic?: boolean;
}

interface VehicleRow {
  id: string;
  vehicle_configuration_id: string;
  make: string;
  model: string;
  trim: string | null;
  year: number | null;
  nickname: string | null;
  color_name: string | null;
  notes: string | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

/* The catalogue joins a garage row reads its car's name through — the same
   shape vehicles.service.ts uses, generations LEFT because a row may carry
   its model on the production year instead. */
const VEHICLE_SELECT = `
  SELECT uv.id, uv.vehicle_configuration_id, b.name AS make, vm.name AS model,
         t.name AS trim, py.model_year AS year, uv.nickname, uv.color_name,
         uv.notes, uv.is_public, uv.created_at::text AS created_at,
         uv.updated_at::text AS updated_at
    FROM user_vehicles uv
    JOIN vehicle_configurations vc ON vc.id = uv.vehicle_configuration_id
    JOIN trims t ON t.id = vc.trim_id
    JOIN production_years py ON py.id = t.production_year_id
    LEFT JOIN generations g ON g.id = py.generation_id
    JOIN vehicle_models vm ON vm.id = COALESCE(g.model_id, py.model_id)
    JOIN brands b ON b.id = vm.brand_id`;

/**
 * My Garage over the tables that already exist (`user_vehicles`,
 * `saved_builds`, `favorites`, `community_saves`) — no schema change.
 * Everything is scoped to the caller: another user's garage row answers
 * 404, the same as a row that does not exist, so ids cannot be probed.
 * Maintenance and track-day records have no table, so none are invented;
 * the counters and activity here are all real rows.
 */
@Injectable()
export class GarageService {
  constructor(private readonly db: Db) {}

  private toVehicle(r: VehicleRow): GarageVehicle {
    return {
      id: r.id,
      vehicleConfigurationId: r.vehicle_configuration_id,
      make: r.make,
      model: r.model,
      trim: r.trim,
      year: r.year,
      nickname: r.nickname,
      colorName: r.color_name,
      notes: r.notes,
      isPublic: r.is_public,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  async overview(userId: string): Promise<GarageOverview> {
    const vehicleRows = await this.db.query<VehicleRow>(
      `${VEHICLE_SELECT} WHERE uv.user_id = $1 ORDER BY uv.updated_at DESC`,
      [userId],
    );
    const buildRows = await this.db.query<{
      id: string;
      name: string;
      visibility: string;
      vehicle_configuration_id: string;
      updated_at: string;
    }>(
      `SELECT id, name, visibility, vehicle_configuration_id, updated_at::text AS updated_at
         FROM saved_builds WHERE user_id = $1 ORDER BY updated_at DESC`,
      [userId],
    );
    const countRows = await this.db.query<{ favorites: number; saves: number }>(
      `SELECT (SELECT count(*)::int FROM favorites WHERE user_id = $1) AS favorites,
              (SELECT count(*)::int FROM community_saves WHERE user_id = $1) AS saves`,
      [userId],
    );
    const vehicles = vehicleRows.map((r) => this.toVehicle(r));
    const builds: GarageBuild[] = buildRows.map((r) => ({
      id: r.id,
      name: r.name,
      visibility: r.visibility,
      vehicleConfigurationId: r.vehicle_configuration_id,
      updatedAt: r.updated_at,
    }));
    const activity = [
      ...vehicles.map((v) => ({
        kind: 'vehicle' as const,
        label: v.nickname || `${v.make} ${v.model}`,
        at: v.updatedAt,
      })),
      ...builds.map((b) => ({ kind: 'build' as const, label: b.name, at: b.updatedAt })),
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 10);
    return {
      vehicles,
      builds,
      counts: {
        vehicles: vehicles.length,
        builds: builds.length,
        favorites: countRows[0]?.favorites ?? 0,
        communitySaves: countRows[0]?.saves ?? 0,
      },
      activity,
    };
  }

  async add(
    userId: string,
    input: { vehicleConfigurationId: string } & GarageVehiclePatch,
  ): Promise<GarageVehicle> {
    const known = await this.db.query<{ id: string }>(
      'SELECT id FROM vehicle_configurations WHERE id = $1',
      [input.vehicleConfigurationId],
    );
    if (!known[0]) {
      throw new NotFoundException({
        code: 'VEHICLE_NOT_FOUND',
        message: 'That car is not in the catalogue',
      });
    }
    const rows = await this.db.query<{ id: string }>(
      `INSERT INTO user_vehicles
         (user_id, vehicle_configuration_id, nickname, color_name, notes, is_public)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [
        userId,
        input.vehicleConfigurationId,
        input.nickname?.trim().slice(0, 80) || null,
        input.colorName?.trim().slice(0, 60) || null,
        input.notes?.trim() || null,
        input.isPublic ?? false,
      ],
    );
    return this.mine(userId, rows[0].id);
  }

  async update(userId: string, id: string, patch: GarageVehiclePatch): Promise<GarageVehicle> {
    const current = await this.mine(userId, id);
    await this.db.query(
      `UPDATE user_vehicles
          SET nickname = $3, color_name = $4, notes = $5, is_public = $6, updated_at = now()
        WHERE id = $1 AND user_id = $2`,
      [
        id,
        userId,
        patch.nickname === undefined
          ? current.nickname
          : patch.nickname?.trim().slice(0, 80) || null,
        patch.colorName === undefined
          ? current.colorName
          : patch.colorName?.trim().slice(0, 60) || null,
        patch.notes === undefined ? current.notes : patch.notes?.trim() || null,
        patch.isPublic ?? current.isPublic,
      ],
    );
    return this.mine(userId, id);
  }

  async remove(userId: string, id: string): Promise<{ deleted: boolean }> {
    await this.mine(userId, id);
    await this.db.query('DELETE FROM user_vehicles WHERE id = $1 AND user_id = $2', [id, userId]);
    return { deleted: true };
  }

  private async mine(userId: string, id: string): Promise<GarageVehicle> {
    const rows = await this.db.query<VehicleRow>(
      `${VEHICLE_SELECT} WHERE uv.id = $1 AND uv.user_id = $2`,
      [id, userId],
    );
    if (!rows[0]) {
      throw new NotFoundException({
        code: 'GARAGE_VEHICLE_NOT_FOUND',
        message: 'Garage vehicle not found',
      });
    }
    return this.toVehicle(rows[0]);
  }
}
