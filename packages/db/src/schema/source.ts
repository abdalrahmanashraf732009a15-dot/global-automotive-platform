/**
 * `sources` — the register of where records come from. One row per URL, so the
 * same page cannot be recorded twice under two spellings of its name.
 * reliability_score is 0-100 and nullable: an unscored source is unscored, not
 * scored zero.
 */
export type Source = {
  id: string;
  url: string;
  name: string;
  type: string;
  reliability_score: number | null;
  last_fetched_at: Date | null;
  created_at: Date;
};
