/**
 * `user_favorites` — a saved variant or part.
 *
 * This is not v1's `favorites` table: that one holds a build, product or
 * generation target and keeps its own constraint. The v2 table enforces exactly
 * one target per row, so a favourite can never point at two things or at none.
 */
export type UserFavorite = {
  id: string;
  user_id: string;
  variant_id: string | null;
  part_id: string | null;
  created_at: Date;
};
