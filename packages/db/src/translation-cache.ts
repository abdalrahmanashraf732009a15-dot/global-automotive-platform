/**
 * The database side of WP22: `translation_cache` (migration 0016) as a read-through cache,
 * and the provenance rows the sample needs before it can insert anything.
 *
 * It lives in @gap/db rather than beside the pipeline because `pg` is this package's
 * dependency: a script under scripts/ resolves a bare import from its own directory, and
 * the pipeline must run through `pnpm translate` (which executes inside @gap/db) without
 * reaching for a module that package does not have.
 */
import pg from 'pg';

export type Provider = 'agent-generated' | 'manual' | 'glossary' | 'google-translate';

export interface TranslationUnit {
  entityType: string;
  entityKey: string;
  field: string;
  sourceLocale: string;
  targetLocale: string;
  sourceText: string;
  sourceId: string;
  sourceUrl: string | null;
  sourceRetrievedAt: string | null;
}

export interface CacheRow extends TranslationUnit {
  id?: string;
  sourceHash: string;
  translatedText: string;
  provider: Provider;
  glossaryVersion: string | null;
  glossaryHits: number;
  untranslatedTokens: string[];
  reusedFrom: string | null;
  verificationStatus: string;
}

export interface CacheStats {
  rows: number;
  byProvider: Record<string, number>;
  byStatus: Record<string, number>;
  needsReview: number;
  locales: Record<string, number>;
}

export interface TranslationCache {
  findUnit(
    unit: Pick<TranslationUnit, 'entityType' | 'entityKey' | 'field' | 'targetLocale'>,
  ): Promise<CacheRow | undefined>;
  findByText(sourceHash: string, targetLocale: string): Promise<CacheRow | undefined>;
  upsert(rows: CacheRow[]): Promise<number>;
  stats(): Promise<CacheStats>;
}

interface DbRow {
  id: string;
  entity_type: string;
  entity_key: string;
  field: string;
  source_locale: string;
  target_locale: string;
  source_text: string;
  source_hash: string;
  translated_text: string;
  provider: string;
  glossary_version: string | null;
  glossary_hits: number;
  untranslated_tokens: string[];
  reused_from: string | null;
  source_id: string;
  source_url: string | null;
  source_retrieved_at: Date | string | null;
  verification_status: string;
}

const COLUMNS = `id, entity_type, entity_key, field, source_locale, target_locale, source_text,
  source_hash, translated_text, provider, glossary_version, glossary_hits, untranslated_tokens,
  reused_from, source_id, source_url, source_retrieved_at, verification_status`;

const toRow = (row: DbRow): CacheRow => ({
  id: row.id,
  entityType: row.entity_type,
  entityKey: row.entity_key,
  field: row.field,
  sourceLocale: row.source_locale,
  targetLocale: row.target_locale,
  sourceText: row.source_text,
  sourceHash: row.source_hash,
  translatedText: row.translated_text,
  provider: row.provider as Provider,
  glossaryVersion: row.glossary_version,
  glossaryHits: row.glossary_hits,
  untranslatedTokens: row.untranslated_tokens,
  reusedFrom: row.reused_from,
  sourceId: row.source_id,
  sourceUrl: row.source_url,
  sourceRetrievedAt:
    row.source_retrieved_at instanceof Date
      ? row.source_retrieved_at.toISOString().slice(0, 10)
      : row.source_retrieved_at,
  verificationStatus: row.verification_status,
});

const connectionStringOrThrow = (): string => {
  const url = process.env.DATABASE_URL ?? '';
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set: the cache is Postgres (translation_cache, migration 0016). ' +
        'Run `pnpm db:migrate:deploy` against a database first.',
    );
  }
  return url;
};

export class PgTranslationCache implements TranslationCache {
  private readonly client: pg.Client;

  constructor(connectionString = connectionStringOrThrow()) {
    this.client = new pg.Client({ connectionString });
  }

  async connect(): Promise<void> {
    await this.client.connect();
  }

  async close(): Promise<void> {
    await this.client.end();
  }

  async findUnit(
    unit: Pick<TranslationUnit, 'entityType' | 'entityKey' | 'field' | 'targetLocale'>,
  ): Promise<CacheRow | undefined> {
    const { rows } = await this.client.query<DbRow>(
      `SELECT ${COLUMNS} FROM translation_cache
        WHERE entity_type = $1 AND entity_key = $2 AND field = $3 AND target_locale = $4`,
      [unit.entityType, unit.entityKey, unit.field, unit.targetLocale],
    );
    return rows[0] ? toRow(rows[0]) : undefined;
  }

  async findByText(sourceHash: string, targetLocale: string): Promise<CacheRow | undefined> {
    const { rows } = await this.client.query<DbRow>(
      `SELECT ${COLUMNS} FROM translation_cache
        WHERE source_hash = $1 AND target_locale = $2
        ORDER BY created_at ASC
        LIMIT 1`,
      [sourceHash, targetLocale],
    );
    return rows[0] ? toRow(rows[0]) : undefined;
  }

  /** Idempotent on (entity_type, entity_key, field, target_locale): a re-run updates. */
  async upsert(rows: CacheRow[]): Promise<number> {
    let written = 0;
    for (const row of rows) {
      const result = await this.client.query(
        `INSERT INTO translation_cache (
           entity_type, entity_key, field, source_locale, target_locale, source_text,
           source_hash, translated_text, provider, glossary_version, glossary_hits,
           untranslated_tokens, reused_from, source_id, source_url, source_retrieved_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         ON CONFLICT (entity_type, entity_key, field, target_locale) DO UPDATE SET
           source_text = EXCLUDED.source_text,
           source_hash = EXCLUDED.source_hash,
           translated_text = EXCLUDED.translated_text,
           provider = EXCLUDED.provider,
           glossary_version = EXCLUDED.glossary_version,
           glossary_hits = EXCLUDED.glossary_hits,
           untranslated_tokens = EXCLUDED.untranslated_tokens,
           reused_from = EXCLUDED.reused_from,
           source_id = EXCLUDED.source_id,
           source_url = EXCLUDED.source_url,
           source_retrieved_at = EXCLUDED.source_retrieved_at,
           updated_at = now()
         WHERE translation_cache.translated_text IS DISTINCT FROM EXCLUDED.translated_text
            OR translation_cache.source_hash IS DISTINCT FROM EXCLUDED.source_hash
            OR translation_cache.provider IS DISTINCT FROM EXCLUDED.provider
            OR translation_cache.untranslated_tokens IS DISTINCT FROM EXCLUDED.untranslated_tokens`,
        [
          row.entityType,
          row.entityKey,
          row.field,
          row.sourceLocale,
          row.targetLocale,
          row.sourceText,
          row.sourceHash,
          row.translatedText,
          row.provider,
          row.glossaryVersion,
          row.glossaryHits,
          row.untranslatedTokens,
          row.reusedFrom,
          row.sourceId,
          row.sourceUrl,
          row.sourceRetrievedAt,
        ],
      );
      written += result.rowCount ?? 0;
    }
    return written;
  }

  async stats(): Promise<CacheStats> {
    const byProvider = await this.client.query<{ provider: string; n: string }>(
      'SELECT provider, count(*)::text AS n FROM translation_cache GROUP BY provider ORDER BY provider',
    );
    const byStatus = await this.client.query<{ verification_status: string; n: string }>(
      'SELECT verification_status, count(*)::text AS n FROM translation_cache GROUP BY verification_status ORDER BY verification_status',
    );
    const locales = await this.client.query<{ target_locale: string; n: string }>(
      'SELECT target_locale, count(*)::text AS n FROM translation_cache GROUP BY target_locale ORDER BY target_locale',
    );
    const review = await this.client.query<{ n: string }>(
      'SELECT count(*)::text AS n FROM translation_cache WHERE cardinality(untranslated_tokens) > 0',
    );
    const byStatusMap = Object.fromEntries(
      byStatus.rows.map((r) => [r.verification_status, Number(r.n)]),
    );
    return {
      rows: Object.values(byStatusMap).reduce((a, b) => a + b, 0),
      byProvider: Object.fromEntries(byProvider.rows.map((r) => [r.provider, Number(r.n)])),
      byStatus: byStatusMap,
      needsReview: Number(review.rows[0]?.n ?? 0),
      locales: Object.fromEntries(locales.rows.map((r) => [r.target_locale, Number(r.n)])),
    };
  }
}

export interface SourceCitation {
  sourceUrl: string;
  sourceRetrievedAt: string | null;
}

/**
 * A `data_sources` row per source URL the sample cites, with the licence reading that source
 * actually supports.
 *
 * A manufacturer's or importer's specification page is a proprietary document: the platform
 * reads numbers and option names from it and may not redistribute it. So the row records
 * `commercial_use_allowed: false`, `modification_allowed: false`, `redistribution_allowed:
 * false` and `attribution_required: true`, with the publisher named in `attribution_text` —
 * order 010 §0.6 refuses a source with neither a licence nor a recorded reading, and a reading
 * that claims rights the document does not grant is worse than no reading at all. (WP21's
 * `scripts/parts/provenance.ts` is the same shape; it is not on this base yet, so the insert
 * lives here rather than importing a file this branch does not have.)
 *
 * The source is looked up first, so a re-run adds nothing.
 */
export async function ensureDataSources(citations: SourceCitation[]): Promise<Map<string, string>> {
  const client = new pg.Client({ connectionString: connectionStringOrThrow() });
  await client.connect();
  const ids = new Map<string, string>();
  try {
    const urls = [
      ...new Set(citations.map((citation) => citation.sourceUrl).filter(Boolean)),
    ].sort();
    for (const url of urls) {
      const found = await client.query<{ id: string }>(
        'SELECT id FROM data_sources WHERE url = $1',
        [url],
      );
      if (found.rows[0]) {
        ids.set(url, found.rows[0].id);
        continue;
      }
      const retrievedAt =
        citations.find((citation) => citation.sourceUrl === url)?.sourceRetrievedAt ?? null;
      const publisher = new URL(url).hostname;
      const licence = await client.query<{ id: string }>(
        `INSERT INTO asset_licenses
           (license_type, source_url, source_name, commercial_use_allowed, modification_allowed,
            attribution_required, attribution_text, redistribution_allowed, notes)
         VALUES ('proprietary-source', $1, $2, false, false, true, $3, false, $4)
         RETURNING id`,
        [
          url,
          `Catalogue source ${url}`,
          `${publisher} — ${url}`,
          'Manufacturer or importer specification page: a proprietary document. Only factual numbers and option names are read; no text, images or logos are reused, and nothing is redistributed. Recorded by the WP22 translation sample as a reading, not as a grant.',
        ],
      );
      const source = await client.query<{ id: string }>(
        `INSERT INTO data_sources (name, url, retrieved_at, notes, license_id)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          `Catalogue source ${publisher}`,
          url,
          retrievedAt,
          'proprietary-source: manufacturer document, commercial use not granted. Only factual numbers and option names are copied.',
          licence.rows[0].id,
        ],
      );
      ids.set(url, source.rows[0].id);
    }
  } finally {
    await client.end();
  }
  return ids;
}
