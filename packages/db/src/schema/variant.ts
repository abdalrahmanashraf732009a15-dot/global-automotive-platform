import type { VerificationStatus } from './verification.js';

/**
 * `variants` — a trim in a market for a model year. This is the row the
 * catalogue card and the fitment checks point at.
 *
 * price_amount arrives from PostgreSQL as a string (numeric keeps its digits);
 * price_source and price_date say where the figure came from, because a price
 * without a source and a date is not a price the site may print.
 */
export type Variant = {
  id: string;
  model_id: string;
  slug: string;
  name_en: string;
  name_ar: string | null;
  year: number;
  trim: string | null;
  market: string | null;
  price_amount: string | null;
  price_currency: string | null;
  price_source: string | null;
  price_date: Date | null;
  verification_status: VerificationStatus;
  source_url: string | null;
  source_name: string | null;
  collected_at: Date | null;
  verified_at: Date | null;
  reviewer_notes: string | null;
  created_at: Date;
};
