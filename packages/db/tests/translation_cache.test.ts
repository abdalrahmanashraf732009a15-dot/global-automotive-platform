/**
 * WP22, the migration: translation_cache exists, refuses what it must, is idempotent on
 * its unit key, and disappears cleanly on the way down.
 *
 * This is the rollback test the order asks for, and it runs inside the Database job
 * because `pnpm db:rollback:test` chains it: ci.yml is frozen by the order, so the new
 * assertions ride the existing step rather than adding one.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { migrate } from '../src/migrate.js';
import { createScratchDb, type ScratchDb } from '../src/scratch-db.js';

interface SampleRow {
  entityType: string;
  entityKey: string;
  field: string;
  sourceLocale: string;
  targetLocale: string;
  sourceText: string;
  sourceHash: string;
  translatedText: string;
  provider: string;
  glossaryVersion: string | null;
  glossaryHits: number;
  untranslatedTokens: string[];
  sourceUrl: string;
  sourceRetrievedAt: string;
}

const artifact = JSON.parse(
  readFileSync(
    new URL('../../../docs/evidence/translation/sample-200.json', import.meta.url),
    'utf8',
  ),
) as { rows: SampleRow[] };

let scratch: ScratchDb;
let client: pg.Client;
let sourceId: string;

const insertRow = (row: SampleRow, id = sourceId): Promise<pg.QueryResult> =>
  client.query(
    `INSERT INTO translation_cache (
       entity_type, entity_key, field, source_locale, target_locale, source_text, source_hash,
       translated_text, provider, glossary_version, glossary_hits, untranslated_tokens,
       source_id, source_url, source_retrieved_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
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
      id,
      row.sourceUrl,
      row.sourceRetrievedAt,
    ],
  );

before(async () => {
  scratch = await createScratchDb('gap_translation');
  await migrate(scratch.url, 'up');
  client = new pg.Client({ connectionString: scratch.url });
  await client.connect();
  const licence = await client.query<{ id: string }>(
    `INSERT INTO asset_licenses (license_type, source_url, source_name, commercial_use_allowed, redistribution_allowed)
     VALUES ('proprietary-source', 'https://example.test/spec', 'Test source', true, false) RETURNING id`,
  );
  const source = await client.query<{ id: string }>(
    `INSERT INTO data_sources (name, url, retrieved_at, license_id)
     VALUES ('Test source', 'https://example.test/spec', '2026-12-04', $1) RETURNING id`,
    [licence.rows[0].id],
  );
  sourceId = source.rows[0].id;
});

after(async () => {
  await client?.end();
  await scratch?.drop();
});

test('the table exists with the unit key and the refusal constraints', async () => {
  const { rows } = await client.query<{ conname: string }>(
    `SELECT conname FROM pg_constraint WHERE conrelid = 'translation_cache'::regclass
     UNION ALL SELECT indexname FROM pg_indexes WHERE tablename = 'translation_cache'
     ORDER BY 1`,
  );
  const names = rows.map((row) => row.conname);
  for (const expected of [
    'uq_translation_cache_unit',
    'ck_translation_cache_source_text',
    'ck_translation_cache_translated_text',
    'ck_translation_cache_locales_differ',
    'ck_translation_cache_source_hash',
    'ck_translation_cache_provider',
    'ck_translation_cache_verified_needs_the_door',
  ]) {
    assert.ok(names.includes(expected), `missing constraint ${expected}`);
  }
  const trigger = await client.query(
    `SELECT 1 FROM pg_trigger WHERE tgname = 'trg_translation_cache_verification_status_audit'`,
  );
  assert.equal(trigger.rowCount, 1, 'the status trail trigger is not attached');
});

test('the 200 sample rows go in, and a re-run is an upsert rather than a duplicate', async () => {
  /* Inserted one at a time, exactly as the pipeline writes them, and each row points at the
     row that already carried its sentence. This is the property the order asked for: reuse
     inside one run, not only between runs. */
  for (const row of artifact.rows) {
    const shared = await client.query<{ id: string }>(
      `SELECT id FROM translation_cache WHERE source_hash = $1 AND target_locale = $2
        ORDER BY created_at ASC LIMIT 1`,
      [row.sourceHash, row.targetLocale],
    );
    const result = await client.query(
      `INSERT INTO translation_cache (
         entity_type, entity_key, field, source_locale, target_locale, source_text, source_hash,
         translated_text, provider, glossary_version, glossary_hits, untranslated_tokens,
         reused_from, source_id, source_url, source_retrieved_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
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
        shared.rows[0]?.id ?? null,
        sourceId,
        row.sourceUrl,
        row.sourceRetrievedAt,
      ],
    );
    assert.equal(result.rowCount, 1);
  }
  const first = await client.query<{ n: string }>(
    'SELECT count(*)::text AS n FROM translation_cache',
  );
  assert.equal(first.rows[0].n, '200');

  for (const row of artifact.rows) {
    await client.query(
      `INSERT INTO translation_cache (
         entity_type, entity_key, field, source_locale, target_locale, source_text, source_hash,
         translated_text, provider, source_id
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (entity_type, entity_key, field, target_locale) DO UPDATE SET
         translated_text = EXCLUDED.translated_text, updated_at = now()`,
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
        sourceId,
      ],
    );
  }
  const second = await client.query<{ n: string }>(
    'SELECT count(*)::text AS n FROM translation_cache',
  );
  assert.equal(second.rows[0].n, '200', 'a re-run duplicated the sample');
});

test('the sample shares one row per sentence instead of one per configuration', async () => {
  const shared = await client.query<{ n: string }>(
    'SELECT count(*)::text AS n FROM translation_cache WHERE reused_from IS NOT NULL',
  );
  assert.ok(Number(shared.rows[0].n) > 0, 'no row points at the row it was copied from');
  const sentences = await client.query<{ n: string }>(
    'SELECT count(DISTINCT source_hash)::text AS n FROM translation_cache',
  );
  assert.ok(
    Number(sentences.rows[0].n) < 200,
    'every unit has its own sentence, so the sample never exercised reuse',
  );
  const split = await client.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM (
       SELECT source_hash FROM translation_cache
        GROUP BY source_hash HAVING count(DISTINCT translated_text) > 1
     ) split`,
  );
  assert.equal(split.rows[0].n, '0', 'one sentence has more than one Arabic rendering');
});

test('it refuses a duplicate unit, a blank sentence, a same-locale pair, a bad hash and an invented provider', async () => {
  const row = artifact.rows[0];
  await assert.rejects(insertRow(row), /uq_translation_cache_unit|duplicate key/);
  await assert.rejects(
    insertRow({ ...row, entityKey: 'x#1:y', sourceText: '   ' }),
    /ck_translation_cache_source_text/,
  );
  await assert.rejects(
    insertRow({ ...row, entityKey: 'x#2:y', targetLocale: 'en' }),
    /ck_translation_cache_locales_differ/,
  );
  await assert.rejects(
    insertRow({ ...row, entityKey: 'x#3:y', sourceHash: 'not-a-hash' }),
    /ck_translation_cache_source_hash/,
  );
  await assert.rejects(
    insertRow({ ...row, entityKey: 'x#4:y', provider: 'deepl' }),
    /ck_translation_cache_provider/,
  );
});

test("'verified' is refused while fn_approve_verified does not cover the table", async () => {
  await assert.rejects(
    client.query(
      `UPDATE translation_cache SET verification_status = 'verified' WHERE entity_key = $1`,
      [artifact.rows[0].entityKey],
    ),
    /ck_translation_cache_verified_(needs_the_door|fields)/,
  );
  const status = await client.query<{ verification_status: string }>(
    'SELECT verification_status FROM translation_cache WHERE entity_key = $1',
    [artifact.rows[0].entityKey],
  );
  assert.equal(status.rows[0].verification_status, 'unverified');
});

test('down removes the table and up brings it back empty', async () => {
  await migrate(scratch.url, 'down');
  const gone = await client.query(`SELECT to_regclass('public.translation_cache') AS rel`);
  assert.equal(gone.rows[0].rel, null, 'the table survived the down migration');

  await migrate(scratch.url, 'up');
  const back = await client.query<{ n: string }>(
    'SELECT count(*)::text AS n FROM translation_cache',
  );
  assert.equal(back.rows[0].n, '0', 'the table came back with rows in it');
});
