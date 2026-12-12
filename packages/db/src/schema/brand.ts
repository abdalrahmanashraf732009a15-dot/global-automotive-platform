import type { VerificationStatus } from './verification.js';

/**
 * `brands` — the v1 table, extended by 2026121201_0010 rather than created
 * again. The v1 columns (manufacturer_id, name, slug, logo_asset_id, is_active)
 * stay; the v2 columns are the ones below them.
 *
 * manufacturer_id is nullable because a v2 brand carries no manufacturer; v1
 * rows all still carry one. `name` remains the v1 display name and `name_en`
 * mirrors it for rows that predate v2.
 */
export type Brand = {
  id: string;
  manufacturer_id: string | null;
  name: string;
  slug: string;
  logo_asset_id: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  name_en: string;
  name_ar: string | null;
  country_of_origin: string | null;
  founded_year: number | null;
  official_website: string | null;
  logo_url: string | null;
  parent_company_id: string | null;
  verification_status: VerificationStatus;
  source_url: string | null;
  source_name: string | null;
  collected_at: Date | null;
  verified_at: Date | null;
  reviewer_notes: string | null;
};
