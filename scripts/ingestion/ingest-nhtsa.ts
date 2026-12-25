/**
 * Ingests manufacturers, brands and models for the ten target brands from NHTSA vPIC.
 *
 * Usage:
 *   tsx scripts/ingestion/ingest-nhtsa.ts                      # ingest
 *   tsx scripts/ingestion/ingest-nhtsa.ts --years 2023,2024     # choose the model years
 *   tsx scripts/ingestion/ingest-nhtsa.ts --dry-run             # fetch and report, write nothing
 *   tsx scripts/ingestion/ingest-nhtsa.ts --verify-clients      # exercise the three clients, no DB
 *
 * What it writes, and what it refuses to write:
 * - manufacturers, brands and vehicle_models, resolved by slug so a re-run adds nothing;
 * - one data_sources row for vPIC, through the registry, with its licence and its url;
 * - provenance for every row it creates, in audit_logs, keyed to the run id, because the schema
 *   has no source_id on those three tables (see README);
 * - a run manifest on disk, data/ingestion-manifests/<run_id>.json, holding exactly what the run
 *   created, skipped and failed, so validate-data.ts can read every run, not just the last one;
 * - nothing at verification_status = 'verified'. It never touches that column at all, and
 *   validate-data.ts proves no verified row exists without a reviewer and a date;
 * - no body_style, no segment, no dimensions, no prices, no country code: vPIC does not carry
 *   them, and a guess in a data foundation is worse than a null.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NhtsaClient } from './nhtsa-client.js';
import {
  describeLookupRefusal,
  lookupModel,
  MAKE_MISMATCH,
  type ModelLookup,
} from './model-lookup.js';
import { buildProbePdf, parsePdf } from './pdf-parser.js';
import { ensureSourceRow, getSource, openDb, type DbClient } from './source-registry.js';
import { WikimediaClient } from './wikimedia-client.js';

export interface TargetBrand {
  name: string;
  slug: string;
  /** The make name as vPIC spells it, checked against the live make list before any write. */
  vpicMake: string;
  /** Other spellings vPIC has used for the same maker, approved one by one. */
  aliases?: readonly string[];
}

export const TARGET_BRANDS: readonly TargetBrand[] = [
  { name: 'BMW', slug: 'bmw', vpicMake: 'BMW' },
  { name: 'Mercedes-Benz', slug: 'mercedes-benz', vpicMake: 'MERCEDES-BENZ' },
  { name: 'Audi', slug: 'audi', vpicMake: 'AUDI' },
  { name: 'Toyota', slug: 'toyota', vpicMake: 'TOYOTA' },
  { name: 'Honda', slug: 'honda', vpicMake: 'HONDA' },
  { name: 'Nissan', slug: 'nissan', vpicMake: 'NISSAN' },
  { name: 'Hyundai', slug: 'hyundai', vpicMake: 'HYUNDAI' },
  { name: 'Kia', slug: 'kia', vpicMake: 'KIA' },
  { name: 'Chevrolet', slug: 'chevrolet', vpicMake: 'CHEVROLET' },
  { name: 'Lexus', slug: 'lexus', vpicMake: 'LEXUS' },
];

export const DEFAULT_YEARS = [2024, 2025];

export const DEFAULT_MANIFESTS_DIR = fileURLToPath(
  new URL('../../data/ingestion-manifests', import.meta.url),
);

export interface TableCounts {
  created: number;
  skipped: number;
  failed: number;
}

export interface ManifestCounts {
  total_created: number;
  total_skipped: number;
  total_failed: number;
  by_table: Record<string, TableCounts>;
}

export interface ManifestEntities {
  manufacturers: string[];
  brands: string[];
  models: string[];
}

export interface ManifestFailure {
  entity: string;
  key: string;
  error: string;
}

/**
 * A row the run refused without failing: it stays in the manifest, with its reason, so it
 * can be replayed or reviewed. Nothing is written for it.
 */
export interface ManifestQuarantine {
  entity: string;
  key: string;
  reason: string;
  detail: Record<string, unknown>;
}

export interface RunManifest {
  run_id: string;
  started_at: string;
  finished_at: string;
  source: { key: string; id: string; url: string };
  years_requested: number[];
  makes: { brand: string; vpic_make_name: string; vpic_make_id: number }[];
  counts: ManifestCounts;
  created: ManifestEntities;
  skipped: ManifestEntities;
  failed: ManifestFailure[];
  quarantined: ManifestQuarantine[];
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizeMake(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function emptyCounts(): ManifestCounts {
  return {
    total_created: 0,
    total_skipped: 0,
    total_failed: 0,
    by_table: {
      manufacturers: { created: 0, skipped: 0, failed: 0 },
      brands: { created: 0, skipped: 0, failed: 0 },
      vehicle_models: { created: 0, skipped: 0, failed: 0 },
    },
  };
}

function bump(counts: ManifestCounts, table: string, kind: keyof TableCounts): void {
  const row = counts.by_table[table];
  if (!row) {
    throw new Error(`no counter for table ${table}`);
  }
  row[kind] += 1;
  counts.total_created += kind === 'created' ? 1 : 0;
  counts.total_skipped += kind === 'skipped' ? 1 : 0;
  counts.total_failed += kind === 'failed' ? 1 : 0;
}

async function upsertManufacturer(
  db: DbClient,
  brand: TargetBrand,
  sourceId: string,
): Promise<[string, boolean]> {
  // country_code is left NULL: vPIC does not publish a manufacturer country, and a hard-coded
  // "DE"/"JP"/"US" per brand would be an unsourced claim in a table that has no column to cite it.
  // source_id is the run's registered source (0024 put the column on this table): the row states
  // its own source, and the provenance row below keeps the identity vPIC published.
  const inserted = await db.query(
    `INSERT INTO manufacturers (name, slug, source_id) VALUES ($1, $2, $3)
     ON CONFLICT (slug) DO NOTHING RETURNING id`,
    [brand.name, brand.slug, sourceId],
  );
  if (inserted.rows[0]) {
    return [inserted.rows[0].id as string, true];
  }
  const existing = await db.query('SELECT id FROM manufacturers WHERE slug = $1', [brand.slug]);
  return [existing.rows[0].id as string, false];
}

async function upsertBrand(
  db: DbClient,
  manufacturerId: string,
  brand: TargetBrand,
): Promise<[string, boolean]> {
  const inserted = await db.query(
    `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1, $2, $3)
     ON CONFLICT (slug) DO NOTHING RETURNING id`,
    [manufacturerId, brand.name, brand.slug],
  );
  if (inserted.rows[0]) {
    return [inserted.rows[0].id as string, true];
  }
  const existing = await db.query('SELECT id FROM brands WHERE slug = $1', [brand.slug]);
  return [existing.rows[0].id as string, false];
}

/**
 * Find this record's model inside its own brand. Read-only: a miss or an ambiguity is
 * refused here, and nothing is written on the way to finding that out.
 */
export async function lookupModelInBrand(
  db: DbClient,
  brandId: string,
  name: string,
  aliases: readonly string[] = [],
): Promise<ModelLookup> {
  return lookupModel(db, brandId, name, aliases);
}

/**
 * The id of the model this record belongs to, or a refusal.
 *
 * The lookup runs first and is the whole decision: found is the only outcome that answers
 * with an id. A miss and an ambiguity both throw, and nothing is written on the way to
 * finding that out — this function creates no model. A model slug is unique inside its
 * brand (0046), so a lookup that is not scoped by the brand would answer with another
 * brand's row.
 */
export async function upsertModel(
  db: DbClient,
  brandId: string,
  name: string,
  aliases: readonly string[] = [],
): Promise<[string, false]> {
  const lookup = await lookupModelInBrand(db, brandId, name, aliases);
  if (lookup.kind === 'found') {
    return [lookup.modelId, false];
  }
  throw new Error(describeLookupRefusal(lookup));
}

/**
 * Whether a vPIC make belongs to this brand. A row that carries another maker's make is
 * quarantined as `make_mismatch` before it ever reaches the model lookup, so a source
 * that answers with the wrong make cannot file a car under this brand.
 */
export function isApprovedMake(makeName: string, brand: TargetBrand): boolean {
  const approved = [brand.vpicMake, ...(brand.aliases ?? [])].map(normalizeMake);
  return approved.includes(normalizeMake(makeName));
}

async function recordProvenance(
  db: DbClient,
  entityType: string,
  entityId: string,
  runId: string,
  sourceId: string,
  sourceUrl: string,
  details: Record<string, unknown>,
): Promise<void> {
  await db.query(
    `INSERT INTO audit_logs (action, entity_type, entity_id, changes)
     VALUES ('ingestion.nhtsa.upsert', $1, $2, $3::jsonb)`,
    [
      entityType,
      entityId,
      JSON.stringify({
        run_id: runId,
        source_id: sourceId,
        source_url: sourceUrl,
        origin: 'created',
        ...details,
      }),
    ],
  );
}

interface FoundModel {
  modelName: string;
  makeName: string;
  years: number[];
}

/**
 * What the run needs from vPIC. Narrow on purpose: a test drives the real `ingest` with a
 * stub that answers these two calls, so the quarantine and the lookup are exercised
 * through the code that ships, not through a copy of it.
 */
export type VpicSource = Pick<NhtsaClient, 'makesForVehicleType' | 'modelsForMakeYear' | 'stats'>;

export async function ingest(
  db: DbClient,
  years: number[],
  dryRun: boolean,
  manifestsDir: string,
  client: VpicSource = new NhtsaClient(),
): Promise<RunManifest> {
  const source = getSource('nhtsa-vpic');
  const manifest: RunManifest = {
    run_id: randomUUID(),
    started_at: new Date().toISOString(),
    finished_at: '',
    source: { key: source.key, id: dryRun ? 'dry-run' : '', url: source.url },
    years_requested: years,
    makes: [],
    counts: emptyCounts(),
    created: { manufacturers: [], brands: [], models: [] },
    skipped: { manufacturers: [], brands: [], models: [] },
    failed: [],
    quarantined: [],
  };
  const runId = manifest.run_id;

  const makes = await client.makesForVehicleType('car');
  const byNormalized = new Map(makes.map((make) => [normalizeMake(make.makeName), make]));

  if (!dryRun) {
    manifest.source.id = await ensureSourceRow(db, 'nhtsa-vpic');
  }
  const sourceId = manifest.source.id;
  const sourceUrl = manifest.source.url;

  for (const brand of TARGET_BRANDS) {
    const make = byNormalized.get(normalizeMake(brand.vpicMake));
    if (!make) {
      throw new Error(
        `vPIC has no make "${brand.vpicMake}" in the car list: refusing to invent a mapping`,
      );
    }
    manifest.makes.push({
      brand: brand.name,
      vpic_make_name: make.makeName,
      vpic_make_id: make.makeId,
    });

    // The years a model was actually returned for, not the years that were asked for.
    const modelsBySlug = new Map<string, FoundModel>();
    for (const year of years) {
      for (const model of await client.modelsForMakeYear(make.makeName, year)) {
        const slug = `${brand.slug}-${slugify(model.modelName)}`;
        /* The make is checked on the row as it arrived, before rows are folded together
           by slug: two rows of one slug that disagree about their make must not collapse
           into one entry whose make is whichever arrived first. */
        if (!isApprovedMake(model.makeName, brand)) {
          manifest.quarantined.push({
            entity: 'vehicle_models',
            key: `${brand.slug}/${slug}`,
            reason: MAKE_MISMATCH,
            detail: {
              vpic_make_name: model.makeName,
              vpic_model_name: model.modelName,
              model_year: model.modelYear,
              brand: brand.name,
              approved_makes: [brand.vpicMake, ...(brand.aliases ?? [])],
            },
          });
          continue;
        }
        const found = modelsBySlug.get(slug);
        if (found) {
          if (!found.years.includes(model.modelYear)) {
            found.years.push(model.modelYear);
          }
        } else {
          modelsBySlug.set(slug, {
            modelName: model.modelName,
            makeName: model.makeName,
            years: [model.modelYear],
          });
        }
      }
    }

    if (dryRun) {
      process.stdout.write(
        `${brand.name}: ${modelsBySlug.size} model(s) at vPIC make id ${make.makeId}\n`,
      );
      continue;
    }

    const [manufacturerId, manufacturerCreated] = await upsertManufacturer(db, brand, sourceId);
    if (manufacturerCreated) {
      bump(manifest.counts, 'manufacturers', 'created');
      manifest.created.manufacturers.push(manufacturerId);
      await recordProvenance(db, 'manufacturers', manufacturerId, runId, sourceId, sourceUrl, {
        vpic_make_id: make.makeId,
        vpic_make_name: make.makeName,
        endpoint: 'GetMakesForVehicleType/car',
      });
    } else {
      bump(manifest.counts, 'manufacturers', 'skipped');
      manifest.skipped.manufacturers.push(manufacturerId);
    }

    const [brandId, brandCreated] = await upsertBrand(db, manufacturerId, brand);
    if (brandCreated) {
      bump(manifest.counts, 'brands', 'created');
      manifest.created.brands.push(brandId);
      await recordProvenance(db, 'brands', brandId, runId, sourceId, sourceUrl, {
        vpic_make_id: make.makeId,
        vpic_make_name: make.makeName,
        endpoint: 'GetMakesForVehicleType/car',
      });
    } else {
      bump(manifest.counts, 'brands', 'skipped');
      manifest.skipped.brands.push(brandId);
    }

    for (const [slug, model] of modelsBySlug) {
      /* The lookup answers, or refuses. A refused row is recorded with its reason and the
         run carries on: one model the catalogue does not hold must not take the batch down
         with it, and it must not be created here either. */
      let looked: [string, false];
      try {
        looked = await upsertModel(db, brandId, model.modelName);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        manifest.failed.push({
          entity: 'vehicle_models',
          key: `${brand.slug}/${slug}`,
          error: reason,
        });
        bump(manifest.counts, 'vehicle_models', 'failed');
        continue;
      }
      const [modelId] = looked;
      bump(manifest.counts, 'vehicle_models', 'skipped');
      manifest.skipped.models.push(modelId);
    }
    process.stdout.write(
      `${brand.name}: ${modelsBySlug.size} model(s) at vPIC make id ${make.makeId}\n`,
    );
  }

  manifest.finished_at = new Date().toISOString();
  if (!dryRun) {
    await db.query(
      `INSERT INTO audit_logs (action, entity_type, entity_id, changes)
       VALUES ('ingestion.nhtsa.run', 'ingestion_run', $1, $2::jsonb)`,
      [runId, JSON.stringify(manifest)],
    );
    await mkdir(manifestsDir, { recursive: true });
    await writeFile(
      join(manifestsDir, `${runId}.json`),
      `${JSON.stringify(manifest, null, 2)}\n`,
      'utf8',
    );
  }
  process.stderr.write(
    `vPIC calls: ${client.stats.network} over the network, ${client.stats.cached} from cache\n`,
  );
  return manifest;
}

async function verifyClients(): Promise<void> {
  const nhtsa = new NhtsaClient();
  const makes = await nhtsa.makesForVehicleType('car');
  process.stdout.write(`NHTSA vPIC: ${makes.length} makes for vehicle type car\n`);

  const commons = new WikimediaClient();
  const titles = await commons.searchFiles('BMW 3 Series filetype:bitmap', 3);
  process.stdout.write(`Wikimedia Commons: ${titles.length} file hit(s)\n`);
  for (const title of titles) {
    const info = await commons.fileInfo(title);
    if (info) {
      process.stdout.write(
        `  ${info.title} | ${info.mime} | ${info.licenseShortName} | reusable=${info.reusable}\n`,
      );
    }
  }

  const probe = buildProbePdf('Compression ratio 10.5 : 1');
  const parsed = parsePdf(probe);
  const ok = parsed.text.includes('Compression ratio 10.5');
  process.stdout.write(
    `pdf-parser: probe PDF parsed, ${parsed.textLength} chars, ${parsed.decodedStreams} stream(s), read=${ok}\n`,
  );
  if (!ok) {
    throw new Error('pdf-parser did not read the probe PDF it built');
  }
}

export function parseYears(raw: string | undefined): number[] {
  if (!raw) {
    return DEFAULT_YEARS;
  }
  const years = raw
    .split(',')
    .map((value) => Number.parseInt(value.trim(), 10))
    .filter((value) => Number.isInteger(value) && value >= 1980 && value <= 2100);
  if (years.length === 0) {
    throw new Error(`--years needs at least one year, got "${raw}"`);
  }
  return years;
}

export async function main(argv: string[]): Promise<number> {
  const verifyOnly = argv.includes('--verify-clients');
  const dryRun = argv.includes('--dry-run');
  const yearsIndex = argv.indexOf('--years');
  const years = parseYears(yearsIndex >= 0 ? argv[yearsIndex + 1] : undefined);
  const dirIndex = argv.indexOf('--manifests-dir');
  const manifestsDir = dirIndex >= 0 ? argv[dirIndex + 1] : DEFAULT_MANIFESTS_DIR;

  if (verifyOnly) {
    await verifyClients();
    return 0;
  }

  const db = await openDb();
  try {
    await db.query('BEGIN');
    const manifest = await ingest(db, years, dryRun, manifestsDir);
    if (dryRun) {
      await db.query('ROLLBACK');
      process.stdout.write('dry run: nothing was written\n');
    } else {
      await db.query('COMMIT');
      process.stdout.write(`${JSON.stringify(manifest.counts)}\n`);
      process.stdout.write(`run_id: ${manifest.run_id}\n`);
      process.stdout.write(`manifest: ${join(manifestsDir, `${manifest.run_id}.json`)}\n`);
    }
    return 0;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    await db.end();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error: unknown) => {
      process.stderr.write(
        `${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`,
      );
      process.exit(1);
    },
  );
}
