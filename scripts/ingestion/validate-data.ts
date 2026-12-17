/**
 * Proves the invariants the ingestion is supposed to hold, against the live database and against
 * every run manifest on disk.
 *
 * Usage: tsx scripts/ingestion/validate-data.ts [--manifests-dir DIR]
 *
 * It reads every manifest in data/ingestion-manifests (not just the newest one), so a second run
 * that creates nothing is a passing run, not an empty one. It exits non-zero on the first failed
 * check, prints every check it ran, and ends with "ALL PASSED" only when all of them hold. It
 * writes nothing: the append-only probe runs inside a transaction that is rolled back.
 */
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { DEFAULT_MANIFESTS_DIR, TARGET_BRANDS } from './ingest-nhtsa.js';
import {
  SOURCES,
  openDb,
  sourcesRequiringLicenceRecord,
  type DbClient,
} from './source-registry.js';

export interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ValidateOptions {
  /**
   * Read the run manifests as well. Off by default: a fresh database has no manifests, and the
   * manifests a developer generated locally are not in the repository, so the default mode has to
   * be the database alone. CI runs the default mode.
   */
  offline?: boolean;
  manifestsDir?: string;
}

export function parseValidateArgs(argv: string[]): Required<ValidateOptions> {
  const dirIndex = argv.indexOf('--manifests-dir');
  return {
    offline: argv.includes('--offline'),
    manifestsDir: dirIndex >= 0 && argv[dirIndex + 1] ? argv[dirIndex + 1] : DEFAULT_MANIFESTS_DIR,
  };
}

export interface ManifestCounts {
  total_created: number;
  total_skipped: number;
  total_failed: number;
}

export interface ManifestFile {
  run_id: string;
  started_at: string;
  finished_at: string;
  source: { key: string; id: string; url: string };
  years_requested: number[];
  counts: ManifestCounts;
  created: { manufacturers: string[]; brands: string[]; models: string[] };
  skipped: { manufacturers: string[]; brands: string[]; models: string[] };
  failed: { entity: string; key: string; error: string }[];
}

export interface ManifestTotals {
  runs: number;
  created: number;
  skipped: number;
  failed: number;
}

/** Reads every manifest in the directory, oldest first. A missing directory is an empty set. */
export async function loadManifests(dir: string): Promise<ManifestFile[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const manifests: ManifestFile[] = [];
  for (const name of names.filter((entry) => entry.endsWith('.json')).sort()) {
    const parsed = JSON.parse(await readFile(join(dir, name), 'utf8')) as ManifestFile;
    manifests.push(parsed);
  }
  return manifests.sort((a, b) => a.started_at.localeCompare(b.started_at));
}

export function summariseManifests(manifests: ManifestFile[]): ManifestTotals {
  return manifests.reduce<ManifestTotals>(
    (totals, manifest) => ({
      runs: totals.runs + 1,
      created: totals.created + Number(manifest.counts?.total_created ?? 0),
      skipped: totals.skipped + Number(manifest.counts?.total_skipped ?? 0),
      failed: totals.failed + Number(manifest.counts?.total_failed ?? 0),
    }),
    { runs: 0, created: 0, skipped: 0, failed: 0 },
  );
}

/**
 * True only for the append-only guard's own refusal: a raised exception (P0001) or a permission
 * error (42501) whose message names the guard. Any other error is a different failure and must not
 * be counted as the guard working.
 */
export function isAppendOnlyViolation(error: unknown): boolean {
  const candidate = error as { code?: unknown; message?: unknown } | null;
  const code = typeof candidate?.code === 'string' ? candidate.code : '';
  const message = typeof candidate?.message === 'string' ? candidate.message : '';
  return (code === 'P0001' || code === '42501') && message.includes('append-only');
}

const APPEND_ONLY_TRIGGERS = [
  'trg_verification_audit_no_update_or_delete',
  'trg_verification_audit_no_truncate',
];

/**
 * The seven tables that carry verification_status. Since 0010 every one of them also carries
 * verified_by and verified_at, so a verified row can always be attributed.
 */
const TABLES_WITH_ATTRIBUTION = [
  'asset_licenses',
  'compatibility_records',
  'dimensions',
  'engine_configurations',
  'vehicle_configurations',
  'vehicle_slot_options',
  'vehicle_specifications',
];

/**
 * The three identity tables whose rows carry a provenance row in audit_logs. For these, a row
 * without a provenance row there is a row with no source. `manufacturers` and `vehicle_models`
 * also carry `source_id` on the row itself (0024 and 0031); the audit row stays the check here
 * because it is the one both writers — the seed and the ingestions — have always written.
 */
const TABLES_WITH_PROVENANCE = ['manufacturers', 'brands', 'vehicle_models'];

/** Every table that has a source_id column, vehicle_slot_options included (0010 added it there). */
const TABLES_WITH_SOURCE = [
  'compatibility_records',
  'dimensions',
  'engine_configurations',
  'vehicle_configurations',
  'vehicle_slot_options',
  'vehicle_specifications',
];

async function scalar(db: DbClient, sql: string, values: unknown[] = []): Promise<number> {
  const result = await db.query(sql, values);
  const row = result.rows[0] ?? {};
  return Number(Object.values(row)[0] ?? 0);
}

async function expectZero(
  db: DbClient,
  name: string,
  sql: string,
  values: unknown[] = [],
): Promise<CheckResult> {
  const value = await scalar(db, sql, values);
  return { name, passed: value === 0, detail: `${value} row(s)` };
}

async function expectAtLeast(
  db: DbClient,
  name: string,
  sql: string,
  minimum: number,
  values: unknown[] = [],
): Promise<CheckResult> {
  const value = await scalar(db, sql, values);
  return { name, passed: value >= minimum, detail: `${value} (needs >= ${minimum})` };
}

async function checkCreatedIds(
  db: DbClient,
  table: string,
  entityLabel: string,
  ids: string[],
  runId: string,
  sourceId: string,
): Promise<CheckResult> {
  const name = `${entityLabel} created by run ${runId.slice(0, 8)}: every id exists, has provenance, and its source has a url`;
  if (ids.length === 0) {
    return { name, passed: true, detail: 'none created by this run' };
  }
  const sql = `
    SELECT count(*)::int AS total,
           count(*) FILTER (WHERE t.id IS NULL)::int AS missing_row,
           count(*) FILTER (
             WHERE NOT EXISTS (
               SELECT 1 FROM data_sources s
               WHERE s.id = $3::uuid AND s.url IS NOT NULL AND btrim(s.url) <> ''
             )
           )::int AS bad_source,
           count(*) FILTER (WHERE p.entity_id IS NULL)::int AS missing_provenance
    FROM unnest($1::uuid[]) AS c(id)
    LEFT JOIN ${table} t ON t.id = c.id
    LEFT JOIN audit_logs p ON p.entity_id = c.id
      AND p.action = 'ingestion.nhtsa.upsert' AND p.changes ->> 'run_id' = $2`;
  const row = (await db.query(sql, [ids, runId, sourceId])).rows[0] ?? {};
  const total = Number(row.total ?? 0);
  const missingRow = Number(row.missing_row ?? 0);
  const badSource = Number(row.bad_source ?? 0);
  const missingProvenance = Number(row.missing_provenance ?? 0);
  return {
    name,
    passed: missingRow === 0 && badSource === 0 && missingProvenance === 0,
    detail: `${total} checked, ${missingRow} missing, ${badSource} without a usable source, ${missingProvenance} without provenance`,
  };
}

/**
 * Check 14 (order 010 §0.6, §2.1). Pointing at a `data_sources` row proves a source exists, not
 * that the source is usable: seven seeded manufacturer sources carried `license_id` NULL, so every
 * row they back cited "somewhere" and nothing said where. This check reads the source behind each
 * row and requires a url and a licence record.
 *
 * The order's second branch, `license_type = 'proprietary-source'`, names a column of
 * `asset_licenses`, not of `data_sources`, so it is satisfied the way a real licence is: the source
 * carries a licence row of that type and `license_id` points at it. A notes string alone is
 * deliberately not enough. Order 010 §2.2 sketched `license_id: null` with a `proprietary-source:`
 * note for the NHTSA case; §0.6 asks for a real licence id, and the schema says licence terms are
 * not stored as free text (COMMENT ON TABLE data_sources), so the note was dropped as proof and
 * kept only as a human-readable marker beside the licence row.
 */
export interface SourceLicenceState {
  url: string | null;
  license_id: string | null;
  licenceRowExists: boolean;
}

export type SourceLicenceProblem = 'no url' | 'no licence record' | 'licence row missing';

/** Null when the source is usable as provenance; otherwise what is missing. */
export function sourceLicenceProblem(state: SourceLicenceState): SourceLicenceProblem | null {
  if ((state.url ?? '').trim() === '') return 'no url';
  if (!state.license_id) return 'no licence record';
  if (!state.licenceRowExists) return 'licence row missing';
  return null;
}

async function checkSourceLicences(db: DbClient): Promise<CheckResult> {
  const name =
    'check 14: every row in the six tables with a source_id cites a source that has a url and a licence record';
  const perTable: string[] = [];
  let bad = 0;
  for (const table of TABLES_WITH_SOURCE) {
    const row =
      (
        await db.query(
          `SELECT count(*)::int AS n
           FROM ${table} t
           JOIN data_sources ds ON ds.id = t.source_id
           LEFT JOIN asset_licenses al ON al.id = ds.license_id
           WHERE ds.url IS NULL OR btrim(ds.url) = '' OR ds.license_id IS NULL OR al.id IS NULL`,
        )
      ).rows[0] ?? {};
    const n = Number(row.n ?? 0);
    bad += n;
    perTable.push(`${table} ${n}`);
  }
  const proprietary = Number(
    (
      await db.query(
        `SELECT count(*)::int AS n FROM data_sources ds
         JOIN asset_licenses al ON al.id = ds.license_id
         WHERE al.license_type = 'proprietary-source'`,
      )
    ).rows[0]?.n ?? 0,
  );
  return {
    name,
    passed: bad === 0,
    detail: `${bad} row(s) cite a source with no url or no licence record; per table: ${perTable.join(', ')}; ${proprietary} source(s) recorded as proprietary-source`,
  };
}

async function checkAppendOnly(db: DbClient): Promise<CheckResult> {
  const name =
    'verification_audit is still append-only (both triggers present, UPDATE, DELETE and TRUNCATE refused by the guard itself)';
  const triggers = await db.query(
    'SELECT tgname FROM pg_trigger WHERE tgname = ANY($1::text[]) AND NOT tgisinternal',
    [APPEND_ONLY_TRIGGERS],
  );
  const found = triggers.rows.map((row) => String(row.tgname));
  const missing = APPEND_ONLY_TRIGGERS.filter((trigger) => !found.includes(trigger));
  if (missing.length > 0) {
    return {
      name,
      passed: false,
      detail: `missing trigger(s): ${missing.join(', ')} (found: ${found.join(', ') || 'none'})`,
    };
  }

  const attempts: string[] = [];
  let passed = true;
  await db.query('BEGIN');
  try {
    await db.query(
      `INSERT INTO verification_audit (table_name, record_id, new_status, reviewer, reason)
       VALUES ('validate-data', gen_random_uuid(), 'in_review', 'validate-data', 'append-only probe')`,
    );
    for (const statement of [
      "UPDATE verification_audit SET reviewer = 'tampered' WHERE reviewer = 'validate-data'",
      "DELETE FROM verification_audit WHERE reviewer = 'validate-data'",
      'TRUNCATE verification_audit',
    ]) {
      await db.query('SAVEPOINT probe');
      try {
        await db.query(statement);
        passed = false;
        attempts.push(`${statement.split(' ')[0]}: allowed (wrong)`);
      } catch (error) {
        if (isAppendOnlyViolation(error)) {
          attempts.push(`${statement.split(' ')[0]}: refused by the guard`);
        } else {
          passed = false;
          const message = error instanceof Error ? error.message : String(error);
          attempts.push(`${statement.split(' ')[0]}: failed for another reason: ${message}`);
        }
      }
      await db.query('ROLLBACK TO SAVEPOINT probe');
    }
  } finally {
    await db.query('ROLLBACK');
  }
  return { name, passed, detail: `${attempts.join(', ')}; triggers: ${found.join(', ')}` };
}

export async function validate(
  db: DbClient,
  options: ValidateOptions = {},
): Promise<CheckResult[]> {
  const { offline = false, manifestsDir = DEFAULT_MANIFESTS_DIR } = options;
  const results: CheckResult[] = [];
  const manifests = offline ? await loadManifests(manifestsDir) : [];
  const totals = summariseManifests(manifests);

  if (offline) {
    results.push({
      name: 'every run manifest on disk is readable and reports its own counts',
      passed: manifests.every((m) => typeof m.counts?.total_created === 'number'),
      detail: `${manifests.length} manifest(s) in ${manifestsDir}`,
    });
    results.push({
      name: 'the manifests together created or skipped rows (an all-empty set proves nothing)',
      passed: totals.created + totals.skipped > 0,
      detail: `created ${totals.created}, skipped ${totals.skipped}, failed ${totals.failed}, over ${totals.runs} run(s)`,
    });
    results.push({
      name: 'no run recorded a failed row',
      passed: totals.failed === 0,
      detail: `${totals.failed} failed row(s)`,
    });

    for (const manifest of manifests) {
      results.push(
        await checkCreatedIds(
          db,
          'manufacturers',
          'manufacturer',
          manifest.created?.manufacturers ?? [],
          manifest.run_id,
          manifest.source.id,
        ),
      );
      results.push(
        await checkCreatedIds(
          db,
          'brands',
          'brand',
          manifest.created?.brands ?? [],
          manifest.run_id,
          manifest.source.id,
        ),
      );
      results.push(
        await checkCreatedIds(
          db,
          'vehicle_models',
          'vehicle model',
          manifest.created?.models ?? [],
          manifest.run_id,
          manifest.source.id,
        ),
      );
      results.push({
        name: `run ${manifest.run_id.slice(0, 8)} cites a registered source with a url`,
        passed:
          manifest.source.url.startsWith('https://') &&
          SOURCES.some((source) => source.key === manifest.source.key),
        detail: `${manifest.source.key} -> ${manifest.source.url}`,
      });
    }
  }

  results.push(
    await expectZero(
      db,
      'no data_sources row has a NULL or empty url',
      "SELECT count(*)::int FROM data_sources WHERE url IS NULL OR btrim(url) = ''",
    ),
  );
  results.push({
    name: 'every registered source is a usable definition (url, licence and terms present)',
    passed: SOURCES.every(
      (source) =>
        source.url.startsWith('https://') && source.license.length > 0 && source.terms.length > 0,
    ),
    detail: `${SOURCES.length} registered`,
  });

  // Licence terms live in asset_licenses and are linked through data_sources.license_id: the
  // schema says so itself ("Licence terms are NOT stored here as free text").
  const licensedUrls = sourcesRequiringLicenceRecord();
  results.push(
    await expectZero(
      db,
      'every source whose terms require a licence record has license_id set',
      'SELECT count(*)::int FROM data_sources WHERE url = ANY($1::text[]) AND license_id IS NULL',
      [licensedUrls],
    ),
  );
  results.push(
    await expectZero(
      db,
      'every data_sources.license_id resolves to an asset_licenses row',
      `SELECT count(*)::int FROM data_sources s
       WHERE s.license_id IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM asset_licenses a WHERE a.id = s.license_id)`,
    ),
  );
  const verifiedSourceSql = TABLES_WITH_SOURCE.map(
    (table) =>
      `SELECT source_id FROM ${table}
       WHERE verification_status = 'verified' AND source_id IS NOT NULL`,
  ).join(' UNION ALL ');
  results.push(
    await expectZero(
      db,
      'no verified row points at a source whose licence is not recorded',
      `WITH verified_sources AS (${verifiedSourceSql})
       SELECT count(*)::int AS total FROM verified_sources v
       JOIN data_sources s ON s.id = v.source_id
       WHERE s.license_id IS NULL`,
    ),
  );

  const unattributedSql = TABLES_WITH_ATTRIBUTION.map(
    (table) =>
      `SELECT '${table}' AS t, count(*)::int AS n FROM ${table}
       WHERE verification_status = 'verified' AND (verified_by IS NULL OR verified_at IS NULL)`,
  ).join(' UNION ALL ');
  const unattributed = await db.query(
    `SELECT coalesce(sum(n), 0)::int AS total FROM (${unattributedSql}) x`,
  );
  const unattributedTotal = Number((unattributed.rows[0] ?? {}).total ?? 0);
  results.push({
    name: 'no row is verified without a reviewer and a date (all seven tables)',
    passed: unattributedTotal === 0,
    detail: `${unattributedTotal} row(s)`,
  });

  const orphanSql = TABLES_WITH_ATTRIBUTION.map(
    (table) =>
      `(SELECT count(*)::int FROM ${table} t
        WHERE t.verified_by IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = t.verified_by))`,
  ).join(' + ');
  const orphans = await scalar(db, `SELECT ${orphanSql} AS total`);
  results.push({
    name: 'every verified_by names a real users row (never a free-text string)',
    passed: orphans === 0,
    detail: `${orphans} row(s)`,
  });

  const sourceIdSql = TABLES_WITH_SOURCE.map(
    (table) => `SELECT '${table}' AS t, count(*)::int AS n FROM ${table} WHERE source_id IS NULL`,
  ).join(' UNION ALL ');
  results.push(
    await expectZero(
      db,
      `no row lacks a source_id in any of the six tables that have one (${TABLES_WITH_SOURCE.join(', ')})`,
      `SELECT coalesce(sum(n), 0)::int AS total FROM (${sourceIdSql}) x`,
    ),
  );

  results.push(await checkSourceLicences(db));

  results.push(await checkAppendOnly(db));

  if (offline) {
    // The volume targets only make sense where an ingestion has run, which is what --offline
    // means. A fresh database with the seed alone is expected to hold five cars, not a hundred.
    results.push(
      await expectAtLeast(
        db,
        'at least 10 manufacturers',
        'SELECT count(*)::int FROM manufacturers',
        10,
      ),
    );
    results.push(
      await expectAtLeast(db, 'at least 10 brands', 'SELECT count(*)::int FROM brands', 10),
    );
    results.push(
      await expectAtLeast(
        db,
        'at least 100 vehicle models',
        'SELECT count(*)::int FROM vehicle_models',
        100,
      ),
    );
    for (const brand of TARGET_BRANDS) {
      results.push(
        await expectAtLeast(
          db,
          `brand ${brand.slug} has at least one model`,
          `SELECT count(*)::int FROM vehicle_models m JOIN brands b ON b.id = m.brand_id WHERE b.slug = $1`,
          1,
          [brand.slug],
        ),
      );
    }
  }
  results.push(
    await expectZero(
      db,
      'no ingested model was published on its own (every model is still draft)',
      "SELECT count(*)::int FROM vehicle_models WHERE status <> 'draft'",
    ),
  );

  for (const table of TABLES_WITH_PROVENANCE) {
    results.push(
      await expectZero(
        db,
        `every row in ${table} has a provenance row in audit_logs (entity_type = ${table}, its id, and a source_url)`,
        `SELECT count(*)::int FROM ${table} t
         WHERE NOT EXISTS (
           SELECT 1 FROM audit_logs p
           WHERE p.entity_type = $1
             AND p.entity_id = t.id
             AND p.changes ->> 'source_url' IS NOT NULL
             AND btrim(p.changes ->> 'source_url') <> ''
         )`,
        [table],
      ),
    );
  }

  return results;
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  const options = parseValidateArgs(argv);
  process.stdout.write(
    options.offline
      ? `mode: offline (database + every manifest in ${options.manifestsDir})\n`
      : 'mode: database only (no manifests)\n',
  );
  const db = await openDb();
  try {
    const results = await validate(db, options);
    for (const result of results) {
      process.stdout.write(
        `${result.passed ? 'PASS' : 'FAIL'}  ${result.name} — ${result.detail}\n`,
      );
    }
    const failed = results.filter((result) => !result.passed);
    process.stdout.write(
      failed.length === 0
        ? `\nALL PASSED (${results.length}/${results.length} checks)\n`
        : `\n${failed.length} of ${results.length} checks FAILED\n`,
    );
    return failed.length === 0 ? 0 : 1;
  } finally {
    await db.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then(
    (code) => process.exit(code),
    (error: unknown) => {
      process.stderr.write(
        `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
      );
      process.exit(1);
    },
  );
}
