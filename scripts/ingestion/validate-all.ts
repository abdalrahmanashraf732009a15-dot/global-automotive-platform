/**
 * Proves the two rules the all-makes ingestion is supposed to hold, against the live database:
 * every manufacturer row has complete provenance, and no row claims to be verified.
 *
 * Usage:
 *   tsx scripts/ingestion/validate-all.ts                  # the database, nothing else
 *   tsx scripts/ingestion/validate-all.ts --offline        # + every run manifest in data/ingestion-manifests
 *   tsx scripts/ingestion/validate-all.ts --live           # + a fresh GetAllMakes call, to prove no make was invented
 *
 * What "complete provenance" means here, and why it is not a column:
 *
 * `manufacturers` carries no `source_id` and no `verification_status` — 0010 added those to the
 * tables that hold facts, and this table holds a name and a slug. So a row's source is recorded in
 * `audit_logs`, one row per created manufacturer, and "complete" is defined as all of:
 *
 *   - a provenance row exists for the manufacturer, with a non-empty `source_url`;
 *   - its `source_id` resolves to a `data_sources` row that has a url and a licence record
 *     (`license_id`, and that id resolves to `asset_licenses`);
 *   - it does not claim a status other than `unverified` — an absent status counts as unverified,
 *     because nothing claims otherwise, and a row written by this pipeline has to state it.
 *
 * It exits non-zero on the first failed check, prints every check it ran, and prints `ALL PASSED`
 * only when all of them hold. It writes nothing: the verification_audit probe only reads.
 */
import { readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_MANIFESTS_DIR, SOURCE_KEY } from './ingest-all-makes.js';
import { NhtsaClient } from './nhtsa-client.js';
import { openDb, type DbClient } from './source-registry.js';

/** The order asked for every make vPIC publishes: more than a thousand, not the ten-brand sample. */
export const MIN_VPIC_MANUFACTURERS = 1000;

export interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

export interface ValidateAllOptions {
  offline?: boolean;
  live?: boolean;
  manifestsDir?: string;
}

export function parseArgs(argv: string[]): Required<ValidateAllOptions> {
  const dirIndex = argv.indexOf('--manifests-dir');
  return {
    offline: argv.includes('--offline'),
    live: argv.includes('--live'),
    manifestsDir:
      dirIndex >= 0 && argv[dirIndex + 1] ? String(argv[dirIndex + 1]) : DEFAULT_MANIFESTS_DIR,
  };
}

interface ManifestFile {
  run_id: string;
  kind?: string;
  started_at: string;
  counts?: { total_created?: number; total_skipped?: number; total_failed?: number };
  created?: { manufacturers?: string[] };
  failed?: unknown[];
}

/** The all-makes manifests only: `ingest-nhtsa.ts` writes into the same directory. */
export async function loadAllMakesManifests(dir: string): Promise<ManifestFile[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const manifests: ManifestFile[] = [];
  for (const name of names.filter((entry) => entry.endsWith('.json')).sort()) {
    const parsed = JSON.parse(await readFile(join(dir, name), 'utf8')) as ManifestFile;
    if (parsed.kind === 'all-makes') {
      manifests.push(parsed);
    }
  }
  return manifests.sort((a, b) => a.started_at.localeCompare(b.started_at));
}

async function scalar(db: DbClient, sql: string, values: unknown[] = []): Promise<number> {
  const result = await db.query(sql, values);
  const row = result.rows[0] ?? {};
  return Number(Object.values(row)[0] ?? 0);
}

function result(name: string, bad: number, detail: string): CheckResult {
  return { name, passed: bad === 0, detail };
}

async function checkProvenanceExists(db: DbClient): Promise<CheckResult> {
  const bad = await scalar(
    db,
    `SELECT count(*)::int FROM manufacturers m
     WHERE NOT EXISTS (
       SELECT 1 FROM audit_logs p
       WHERE p.entity_type = 'manufacturers'
         AND p.entity_id = m.id
         AND p.changes ->> 'source_url' IS NOT NULL
         AND btrim(p.changes ->> 'source_url') <> ''
     )`,
  );
  const total = await scalar(db, 'SELECT count(*)::int FROM manufacturers');
  return result(
    'every manufacturer row has a provenance row in audit_logs with a non-empty source_url',
    bad,
    `${total} manufacturer(s), ${bad} without provenance`,
  );
}

async function checkProvenanceSourceUsable(db: DbClient): Promise<CheckResult> {
  const row =
    (
      await db.query(
        `SELECT
           count(*) FILTER (
             WHERE p.changes ->> 'source_id' IS NULL OR btrim(p.changes ->> 'source_id') = ''
           )::int AS no_source_id,
           count(*) FILTER (
             WHERE p.changes ->> 'source_id' IS NOT NULL AND s.id IS NULL
           )::int AS unknown_source,
           count(*) FILTER (
             WHERE s.id IS NOT NULL
               AND (btrim(coalesce(s.url, '')) = '' OR s.license_id IS NULL OR al.id IS NULL)
           )::int AS unusable_source
         FROM audit_logs p
         LEFT JOIN data_sources s ON s.id::text = p.changes ->> 'source_id'
         LEFT JOIN asset_licenses al ON al.id = s.license_id
         WHERE p.entity_type = 'manufacturers'`,
      )
    ).rows[0] ?? {};
  const noSourceId = Number(row.no_source_id ?? 0);
  const unknownSource = Number(row.unknown_source ?? 0);
  const unusableSource = Number(row.unusable_source ?? 0);
  return result(
    'every manufacturer provenance row names a source with a url and a licence record',
    noSourceId + unknownSource + unusableSource,
    `${noSourceId} without a source_id, ${unknownSource} pointing at no data_sources row, ` +
      `${unusableSource} whose source has no url or no licence record`,
  );
}

async function checkNoVerifiedClaim(db: DbClient): Promise<CheckResult> {
  const bad = await scalar(
    db,
    `SELECT count(*)::int FROM audit_logs
     WHERE entity_type = 'manufacturers'
       AND changes ? 'verification_status'
       AND changes ->> 'verification_status' <> 'unverified'`,
  );
  return result(
    'no manufacturer provenance row claims a status other than unverified',
    bad,
    `${bad} row(s) claiming something else`,
  );
}

async function checkUnverifiedStated(db: DbClient): Promise<CheckResult> {
  const bad = await scalar(
    db,
    `SELECT count(*)::int FROM audit_logs p
     WHERE p.entity_type = 'manufacturers'
       AND p.changes ->> 'source_key' = $1
       AND coalesce(p.changes ->> 'verification_status', '') <> 'unverified'`,
    [SOURCE_KEY],
  );
  return result(
    'every row written from vPIC states verification_status = unverified in its provenance',
    bad,
    `${bad} row(s) that do not`,
  );
}

async function checkVpicIdentity(db: DbClient): Promise<CheckResult> {
  const bad = await scalar(
    db,
    `SELECT count(*)::int FROM manufacturers m
     JOIN audit_logs p ON p.entity_type = 'manufacturers' AND p.entity_id = m.id
     WHERE p.changes ->> 'source_key' = $1
       AND (
         p.changes ->> 'vpic_make_id' IS NULL
         OR (p.changes ->> 'vpic_make_id') !~ '^[0-9]+$'
         OR upper(btrim(coalesce(p.changes ->> 'vpic_make_name', ''))) <> upper(btrim(m.name))
       )`,
    [SOURCE_KEY],
  );
  return result(
    'every vPIC row keeps the make id and the spelling vPIC published',
    bad,
    `${bad} row(s) whose recorded name or id does not match their provenance`,
  );
}

async function checkSlugMatchesName(db: DbClient): Promise<CheckResult> {
  // Scoped to the rows this pipeline wrote: a row it adopted keeps the slug its own author chose
  // (the seed's `Ford Motor Company` is `ford`, not `ford-motor-company`), and that is not a rename.
  const bad = await scalar(
    db,
    `SELECT count(*)::int FROM manufacturers m
     WHERE m.slug <> regexp_replace(
             regexp_replace(lower(m.name), '[^a-z0-9]+', '-', 'g'), '^-+|-+$', '', 'g')
       AND EXISTS (
         SELECT 1 FROM audit_logs p
         WHERE p.entity_type = 'manufacturers' AND p.entity_id = m.id
           AND p.changes ->> 'source_key' = $1
       )`,
    [SOURCE_KEY],
  );
  return result(
    'every manufacturer written from vPIC has a slug derived from its name (nothing renamed on the way in)',
    bad,
    `${bad} row(s) whose slug does not match their name`,
  );
}

async function checkNoDuplicates(db: DbClient): Promise<CheckResult> {
  const bad = await scalar(
    db,
    `SELECT (
       (SELECT count(*)::int FROM (SELECT slug FROM manufacturers GROUP BY slug HAVING count(*) > 1) a)
       + (SELECT count(*)::int FROM (SELECT name FROM manufacturers GROUP BY name HAVING count(*) > 1) b)
     )::int AS total`,
  );
  return result('no manufacturer shares a name or a slug with another', bad, `${bad} duplicate(s)`);
}

async function checkVolume(db: DbClient): Promise<CheckResult> {
  const vpicRows = await scalar(
    db,
    `SELECT count(*)::int FROM manufacturers m
     WHERE EXISTS (
       SELECT 1 FROM audit_logs p
       WHERE p.entity_type = 'manufacturers' AND p.entity_id = m.id
         AND p.changes ->> 'source_key' = $1
     )`,
    [SOURCE_KEY],
  );
  return {
    name: `at least ${MIN_VPIC_MANUFACTURERS} manufacturers are sourced from vPIC`,
    passed: vpicRows >= MIN_VPIC_MANUFACTURERS,
    detail: `${vpicRows} (needs >= ${MIN_VPIC_MANUFACTURERS})`,
  };
}

async function checkAuditTrail(db: DbClient): Promise<CheckResult> {
  const bad = await scalar(
    db,
    `SELECT count(*)::int FROM verification_audit
     WHERE table_name = 'manufacturers' AND new_status = 'verified'`,
  );
  return result(
    'the verification audit holds no verified manufacturers record',
    bad,
    `${bad} record(s)`,
  );
}

async function checkManifests(db: DbClient, manifests: ManifestFile[]): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  const runsWithCreates = manifests.filter((m) => Number(m.counts?.total_created ?? 0) > 0);
  const runsWithNothingNew = manifests.filter(
    (m) => Number(m.counts?.total_created ?? 0) === 0 && Number(m.counts?.total_skipped ?? 0) > 0,
  );

  results.push({
    name: 'at least one all-makes run manifest is on disk (an empty set proves nothing)',
    passed: manifests.length > 0,
    detail: `${manifests.length} run(s)`,
  });

  let missing = 0;
  let checked = 0;
  for (const manifest of runsWithCreates) {
    const ids = manifest.created?.manufacturers ?? [];
    checked += ids.length;
    if (ids.length === 0) {
      continue;
    }
    const row =
      (
        await db.query(
          `SELECT
             count(*) FILTER (WHERE t.id IS NULL)::int AS missing_row,
             count(*) FILTER (WHERE p.entity_id IS NULL)::int AS missing_provenance
           FROM unnest($1::uuid[]) AS c(id)
           LEFT JOIN manufacturers t ON t.id = c.id
           LEFT JOIN audit_logs p ON p.entity_id = c.id
             AND p.entity_type = 'manufacturers'
             AND p.changes ->> 'run_id' = $2`,
          [ids, manifest.run_id],
        )
      ).rows[0] ?? {};
    missing += Number(row.missing_row ?? 0) + Number(row.missing_provenance ?? 0);
  }
  results.push(
    result(
      'every manufacturer a run manifest says it created exists and has that run’s provenance',
      missing,
      `${checked} id(s) checked across ${runsWithCreates.length} run(s), ${missing} missing`,
    ),
  );

  results.push({
    name: 'a later run created nothing and adopted what was already there (the ingestion is idempotent)',
    passed: runsWithCreates.length > 0 && runsWithNothingNew.length > 0,
    detail:
      `${runsWithCreates.length} run(s) created rows, ` +
      `${runsWithNothingNew.length} later run(s) created none and adopted the rest`,
  });

  return results;
}

async function checkLive(db: DbClient): Promise<CheckResult> {
  // A fresh cache directory per run: the point of --live is a real call, not the cached response
  // the ingestion itself wrote.
  const client = new NhtsaClient({ cacheDir: join(tmpdir(), `gap-nhtsa-live-${Date.now()}`) });
  const makes = await client.allMakes();
  const byId = new Map(makes.map((make) => [make.makeId, make.makeName.trim().toUpperCase()]));

  const rows = await db.query(
    `SELECT m.name, p.changes ->> 'vpic_make_id' AS make_id
     FROM manufacturers m
     JOIN audit_logs p ON p.entity_type = 'manufacturers' AND p.entity_id = m.id
     WHERE p.changes ->> 'source_key' = $1`,
    [SOURCE_KEY],
  );

  let unknownId = 0;
  let renamed = 0;
  for (const row of rows.rows) {
    const id = Number(row.make_id);
    const liveName = byId.get(id);
    if (liveName === undefined) {
      unknownId += 1;
      continue;
    }
    if (liveName !== String(row.name).trim().toUpperCase()) {
      renamed += 1;
    }
  }
  return result(
    'every vPIC row still exists in a live GetAllMakes response, under the name vPIC publishes',
    unknownId + renamed,
    `${rows.rows.length} row(s) checked against ${makes.length} live make(s); ` +
      `${unknownId} with an id vPIC no longer publishes, ${renamed} renamed at vPIC`,
  );
}

export async function validateAll(
  db: DbClient,
  options: ValidateAllOptions = {},
): Promise<CheckResult[]> {
  const { offline = false, live = false, manifestsDir = DEFAULT_MANIFESTS_DIR } = options;
  const results: CheckResult[] = [];

  results.push(await checkProvenanceExists(db));
  results.push(await checkProvenanceSourceUsable(db));
  results.push(await checkNoVerifiedClaim(db));
  results.push(await checkUnverifiedStated(db));
  results.push(await checkVpicIdentity(db));
  results.push(await checkSlugMatchesName(db));
  results.push(await checkNoDuplicates(db));
  results.push(await checkVolume(db));
  results.push(await checkAuditTrail(db));

  if (offline) {
    results.push(...(await checkManifests(db, await loadAllMakesManifests(manifestsDir))));
  }
  if (live) {
    results.push(await checkLive(db));
  }

  return results;
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  const options = parseArgs(argv);
  const modes = ['database only'];
  if (options.offline) {
    modes.push(`manifests in ${options.manifestsDir}`);
  }
  if (options.live) {
    modes.push('a live GetAllMakes call');
  }
  process.stdout.write(`mode: ${modes.join(' + ')}\n`);

  const db = await openDb();
  try {
    const results = await validateAll(db, options);
    for (const check of results) {
      process.stdout.write(`${check.passed ? 'PASS' : 'FAIL'}  ${check.name} — ${check.detail}\n`);
    }
    const failed = results.filter((check) => !check.passed);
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
