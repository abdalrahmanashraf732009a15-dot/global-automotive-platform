import type { FitmentStatus } from './verification.js';

/**
 * `fitments` — sparse on purpose: a row exists only where a part is known to fit
 * a variant. No row means nothing is claimed, which is different from claiming
 * "does not fit".
 */
export type Fitment = {
  id: string;
  part_id: string;
  variant_id: string;
  fitment_status: FitmentStatus;
  notes: string | null;
  source_url: string | null;
  source_name: string | null;
  verified_at: Date | null;
  created_at: Date;
};
