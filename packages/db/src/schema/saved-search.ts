/**
 * `saved_searches` — the query and the filter set a user asked to keep. filters
 * is the JSON the search screen sends, stored as it arrived.
 */
export type SavedSearch = {
  id: string;
  user_id: string;
  query: string;
  filters: unknown | null;
  created_at: Date;
};
