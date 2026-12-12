import type { ImageDisplayStatus, ImageOwnerType } from './verification.js';

/**
 * `images` — one row per picture, pointing at whatever it illustrates.
 *
 * The name shadows the DOM's Image type when imported; import it as
 * `Image as ImageRow` where both are in scope.
 *
 * display_status is the gate: only 'displayed' rows may be served, and
 * display_status_reason says why a withheld row is withheld.
 */
export type Image = {
  id: string;
  owner_type: ImageOwnerType;
  owner_id: string;
  url: string;
  thumbnail_url: string | null;
  license_type: string;
  license_url: string | null;
  attribution: string | null;
  display_status: ImageDisplayStatus;
  display_status_reason: string | null;
  source_url: string | null;
  created_at: Date;
};
