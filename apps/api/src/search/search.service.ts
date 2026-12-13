import { Injectable } from '@nestjs/common';
import { Db } from '../db/db.module';
import { ArabicNormalizer } from './arabic-normalizer';
import { SearchHit, SearchKind, SearchResult, SearchScope } from './search.dto';

/** One row of search_catalog(), as pg returns it. */
interface SearchRow {
  kind: SearchKind;
  entity_id: string;
  title: string;
  subtitle: string | null;
  slug: string | null;
  score: number;
  /* count(*) OVER () is bigint, and pg hands a bigint back as a string. */
  total_count: string;
}

/**
 * The most terms one query may carry. A query is a handful of words; the cap is
 * there so a pasted paragraph cannot turn into a hundred-way OR.
 */
const MAX_TERMS = 12;

/**
 * LIKE metacharacters are stripped from a term before it reaches the SQL that
 * builds its patterns. Without this, a query of "%" would match the whole
 * catalogue and "_" would match any single character. Letters, digits, spaces
 * and hyphens survive: the search never needs the rest.
 */
function sanitizeTerm(term: string): string {
  return term.replace(/[%_\\]/g, '').trim();
}

/**
 * Catalogue search. The work is one call to search_catalog(), which migration
 * 0011 defines: the query is folded and its synonyms expanded here, the database
 * does the matching with pg_trgm and unaccent. There is no search service, no
 * external index and no cache: a search answer is per-query, so it is not
 * stored.
 */
@Injectable()
export class SearchService {
  constructor(private readonly db: Db) {}

  async search(q: { q: string; scope: SearchScope; take: number }): Promise<SearchResult> {
    const started = Date.now();
    const normalized = ArabicNormalizer.normalize(q.q);
    const expansion = ArabicNormalizer.expandSynonyms(normalized);
    const terms = expansion.terms
      .map(sanitizeTerm)
      .filter((term) => term.length > 0)
      .slice(0, MAX_TERMS);

    /* A query that folds away to nothing ("؟؟" or a lone diacritic) is answered
       with an empty result rather than a database round trip. */
    const items: SearchHit[] = [];
    if (terms.length === 0 && expansion.concepts.length === 0) {
      return {
        query: q.q,
        normalized,
        terms,
        concepts: expansion.concepts,
        scope: q.scope,
        total: 0,
        tookMs: Date.now() - started,
        items,
      };
    }

    const rows = await this.db.query<SearchRow>(
      `SELECT kind, entity_id, title, subtitle, slug, score, total_count
       FROM search_catalog($1::text[], $2::text[], $3, $4)`,
      [terms, expansion.concepts, q.scope, q.take],
    );

    return {
      query: q.q,
      normalized,
      terms,
      concepts: expansion.concepts,
      scope: q.scope,
      total: rows.length ? Number(rows[0].total_count) : 0,
      tookMs: Date.now() - started,
      items: rows.map((row) => ({
        kind: row.kind,
        id: row.entity_id,
        title: row.title,
        subtitle: row.subtitle,
        slug: row.slug,
        score: row.score,
      })),
    };
  }
}
