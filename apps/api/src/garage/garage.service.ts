import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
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

export interface GarageFavorite {
  id: string;
  kind: 'generation' | 'product' | 'build';
  generationId: string | null;
  productId: string | null;
  savedBuildId: string | null;
  label: string | null;
  createdAt: string;
}

export interface GarageSavedPost {
  id: string;
  body: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  createdAt: string;
  savedAt: string;
  likeCount: number;
  commentCount: number;
}

export interface GaragePage<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

/* A saved post is retrievable while it is published+public for
   everyone, or the saver's own live post (held/hidden/private own
   posts included, deleted/removed not). The overview counter and the
   saved-posts list share this predicate so they can never disagree. */
const RETRIEVABLE_SAVE = `((p.status = 'published' AND p.visibility = 'public')
               OR (p.user_id = cs.user_id AND p.status NOT IN ('deleted', 'removed')))`;

function pageParams(limit: number, offset: number): { pageSize: number; pageOffset: number } {
  return {
    pageSize: Math.min(Math.max(Math.trunc(limit) || 30, 1), 100),
    pageOffset: Math.min(Math.max(Math.trunc(offset) || 0, 0), 1_000_000),
  };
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
              (SELECT count(*)::int FROM community_saves cs
                 JOIN community_posts p ON p.id = cs.post_id
                WHERE cs.user_id = $1 AND ${RETRIEVABLE_SAVE}) AS saves`,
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
    input: { vehicleConfigurationId: string; clientId?: string } & GarageVehiclePatch,
  ): Promise<GarageVehicle> {
    const nickname = input.nickname?.trim().slice(0, 80) || null;
    const colorName = input.colorName?.trim().slice(0, 60) || null;
    const notes = input.notes?.trim() || null;
    const isPublic = input.isPublic ?? false;
    /* Idempotent add (clientId): the client-generated UUID becomes
       the row id. Same owner + same content replays the existing car;
       the same id under a different owner/content is a 409. Absent
       clientId keeps the behaviour there always was. */
    const replay = async (): Promise<GarageVehicle | null> => {
      if (!input.clientId) return null;
      const rows = await this.db.query<{
        user_id: string;
        vehicle_configuration_id: string;
        nickname: string | null;
        color_name: string | null;
        notes: string | null;
        is_public: boolean;
      }>(
        `SELECT user_id, vehicle_configuration_id, nickname, color_name, notes, is_public
           FROM user_vehicles WHERE id = $1`,
        [input.clientId],
      );
      const row = rows[0];
      if (!row) return null;
      if (
        row.user_id !== userId ||
        row.vehicle_configuration_id !== input.vehicleConfigurationId ||
        row.nickname !== nickname ||
        row.color_name !== colorName ||
        row.notes !== notes ||
        row.is_public !== isPublic
      )
        throw new ConflictException({
          code: 'CLIENT_ID_CONFLICT',
          message: 'clientId already belongs to different content',
        });
      return this.mine(userId, input.clientId);
    };
    const existing = await replay();
    if (existing) return existing;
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
    try {
      const rows = await this.db.query<{ id: string }>(
        `INSERT INTO user_vehicles
           (id, user_id, vehicle_configuration_id, nickname, color_name, notes, is_public)
         VALUES (COALESCE($7::uuid, gen_random_uuid()), $1, $2, $3, $4, $5, $6) RETURNING id`,
        [
          userId,
          input.vehicleConfigurationId,
          nickname,
          colorName,
          notes,
          isPublic,
          input.clientId ?? null,
        ],
      );
      return this.mine(userId, rows[0].id);
    } catch (err) {
      /* A parallel add won the same clientId: replay-or-conflict
         against the committed row. */
      if (input.clientId && (err as { code?: string }).code === '23505') {
        const winner = await replay();
        if (winner) return winner;
      }
      throw err;
    }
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
    /* Idempotent delete, owner-scoped in the DELETE itself: a repeat,
       another user's car and a car that never existed all answer the
       same {deleted: true} and only the caller's own row can go. */
    await this.db.query('DELETE FROM user_vehicles WHERE id = $1 AND user_id = $2', [id, userId]);
    return { deleted: true };
  }

  /** The caller's favorites, newest first, paginated. Exactly one
   *  target column is set per row (schema check); the label reads the
   *  target's real name — a build's name only when it is the caller's
   *  own or public, never another user's private build. */
  async favorites(userId: string, limit = 30, offset = 0): Promise<GaragePage<GarageFavorite>> {
    const { pageSize, pageOffset } = pageParams(limit, offset);
    const rows = await this.db.query<{
      id: string;
      generation_id: string | null;
      product_id: string | null;
      saved_build_id: string | null;
      label: string | null;
      created_at: string;
    }>(
      `SELECT f.id, f.generation_id, f.product_id, f.saved_build_id,
              CASE
                WHEN f.generation_id IS NOT NULL
                  THEN concat_ws(' ', b.name, vm.name, COALESCE(g.name, g.code))
                WHEN f.product_id IS NOT NULL THEN pr.name
                WHEN sb.user_id = f.user_id OR sb.visibility = 'public' THEN sb.name
              END AS label,
              f.created_at::text AS created_at
         FROM favorites f
         LEFT JOIN generations g ON g.id = f.generation_id
         LEFT JOIN vehicle_models vm ON vm.id = g.model_id
         LEFT JOIN brands b ON b.id = vm.brand_id
         LEFT JOIN products pr ON pr.id = f.product_id
         LEFT JOIN saved_builds sb ON sb.id = f.saved_build_id
        WHERE f.user_id = $1
        ORDER BY f.created_at DESC, f.id DESC
        LIMIT $2 OFFSET $3`,
      [userId, pageSize, pageOffset],
    );
    const totals = await this.db.query<{ total: number }>(
      'SELECT count(*)::int AS total FROM favorites WHERE user_id = $1',
      [userId],
    );
    const total = totals[0]?.total ?? rows.length;
    return {
      items: rows.map((r) => ({
        id: r.id,
        kind: r.generation_id ? 'generation' : r.product_id ? 'product' : 'build',
        generationId: r.generation_id,
        productId: r.product_id,
        savedBuildId: r.saved_build_id,
        label: r.label,
        createdAt: r.created_at,
      })),
      total,
      limit: pageSize,
      offset: pageOffset,
      hasMore: pageOffset + rows.length < total,
    };
  }

  /** Idempotent favorite removal, owner-scoped like vehicle removal. */
  async removeFavorite(userId: string, id: string): Promise<{ deleted: boolean }> {
    await this.db.query('DELETE FROM favorites WHERE id = $1 AND user_id = $2', [id, userId]);
    return { deleted: true };
  }

  /** The caller's retrievable saved posts, newest save first,
   *  paginated — the same predicate the overview counter uses. */
  async savedPosts(userId: string, limit = 30, offset = 0): Promise<GaragePage<GarageSavedPost>> {
    const { pageSize, pageOffset } = pageParams(limit, offset);
    const rows = await this.db.query<{
      id: string;
      body: string | null;
      image_url: string | null;
      image_alt: string | null;
      created_at: string;
      saved_at: string;
      like_count: number;
      comment_count: number;
    }>(
      `SELECT p.id, p.body, p.image_url, p.image_alt,
              p.created_at::text AS created_at, cs.created_at::text AS saved_at,
              (SELECT count(*)::int FROM likes l WHERE l.post_id = p.id) AS like_count,
              (SELECT count(*)::int FROM comments c WHERE c.post_id = p.id AND c.status = 'published') AS comment_count
         FROM community_saves cs
         JOIN community_posts p ON p.id = cs.post_id
        WHERE cs.user_id = $1 AND ${RETRIEVABLE_SAVE}
        ORDER BY cs.created_at DESC, p.id DESC
        LIMIT $2 OFFSET $3`,
      [userId, pageSize, pageOffset],
    );
    const totals = await this.db.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM community_saves cs
         JOIN community_posts p ON p.id = cs.post_id
        WHERE cs.user_id = $1 AND ${RETRIEVABLE_SAVE}`,
      [userId],
    );
    const total = totals[0]?.total ?? rows.length;
    return {
      items: rows.map((r) => ({
        id: r.id,
        body: r.body,
        imageUrl: r.image_url,
        imageAlt: r.image_alt,
        createdAt: r.created_at,
        savedAt: r.saved_at,
        likeCount: r.like_count,
        commentCount: r.comment_count,
      })),
      total,
      limit: pageSize,
      offset: pageOffset,
      hasMore: pageOffset + rows.length < total,
    };
  }

  /** Idempotent saved-post removal under the garage surface (the
   *  community unsave stays gated by the community-viewer surface). */
  async removeSavedPost(userId: string, postId: string): Promise<{ deleted: boolean }> {
    await this.db.query('DELETE FROM community_saves WHERE user_id = $1 AND post_id = $2', [
      userId,
      postId,
    ]);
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
