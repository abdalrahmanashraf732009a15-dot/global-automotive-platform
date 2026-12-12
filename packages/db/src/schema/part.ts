/**
 * `parts` — a part for sale or reference. brand_id is the part's maker (a
 * brands row), not the car it fits: fitment lives in `fitments`.
 */
export type Part = {
  id: string;
  slug: string;
  name_en: string;
  name_ar: string | null;
  category: string;
  subcategory: string | null;
  part_number: string | null;
  brand_id: string | null;
  manufacturer_name: string | null;
  description: string | null;
  image_url: string | null;
  verification_status: string;
  source_url: string | null;
  source_name: string | null;
  collected_at: Date | null;
  verified_at: Date | null;
  reviewer_notes: string | null;
  created_at: Date;
};
