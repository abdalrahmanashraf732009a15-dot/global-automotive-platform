/**
 * `specifications` — one value per variant, category and key. `value` holds the
 * figure when the spec is a number and `value_text` holds it when it is not, so
 * a spec is never forced into the wrong shape.
 *
 * verification_status is plain text here, exactly as the order states it: the
 * three-value vocabulary is not enforced on this table.
 */
export type Specification = {
  id: string;
  variant_id: string;
  category: string;
  key: string;
  value: string | null;
  value_text: string | null;
  unit: string | null;
  verification_status: string;
  source_url: string | null;
  source_name: string | null;
  collected_at: Date | null;
  verified_at: Date | null;
};
