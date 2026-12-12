import type { VerificationStatus } from './verification.js';

/**
 * `models` — one catalogue model per brand. Trims and model years live in
 * `variants`, so a model is never repeated to carry another trim.
 */
export type Model = {
  id: string;
  brand_id: string;
  slug: string;
  name_en: string;
  name_ar: string | null;
  year_from: number | null;
  year_to: number | null;
  body_type: string | null;
  segment: string | null;
  image_url: string | null;
  verification_status: VerificationStatus;
  source_url: string | null;
  source_name: string | null;
  collected_at: Date | null;
  verified_at: Date | null;
  reviewer_notes: string | null;
  created_at: Date;
};
