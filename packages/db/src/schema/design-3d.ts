/**
 * `designs_3d` — a saved studio configuration. config is the option set the
 * studio wrote; thumbnail_url is what the gallery shows. A public design is one
 * whose is_public flag the owner set, and the partial index serves that feed.
 */
export type Design3D = {
  id: string;
  user_id: string | null;
  base_model_id: string | null;
  name: string | null;
  config: unknown;
  thumbnail_url: string | null;
  is_public: boolean;
  created_at: Date;
  updated_at: Date;
};
