/**
 * `model_assets_3d` — the licensed GLB a catalogue model is shown with.
 *
 * This is not v1's `assets_3d` table: that one is the LOD and compression
 * registry for vehicle_3d_models and is guarded by a publish trigger. This table
 * records the file URL and the licence that allows it to be served.
 */
export type ModelAsset3D = {
  id: string;
  model_id: string | null;
  glb_url: string;
  thumbnail_url: string | null;
  license_type: string;
  license_url: string | null;
  attribution: string | null;
  is_production_ready: boolean;
  verification_status: string;
  source_url: string | null;
  created_at: Date;
};
