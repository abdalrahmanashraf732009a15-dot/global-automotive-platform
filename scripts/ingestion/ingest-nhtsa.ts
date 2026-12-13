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
 * - provenance for every row it creates, in audit_logs, keyed to a run manifest, because the
 *   schema has no source_id on those three tables (see README);
 * - nothing at verification_status = 'verified'. It never touches that column at all, and
 *   validate-data.ts proves no verified row exists without a reviewer and a date;
 * - no body_style, no segment, no dimensions, no prices: vPIC does not carry them, and a guess
 *   in a data foundation is worse than a null.
 */
import { randomUUID } from 'node:crypto';
import { NhtsaClient, type Model } from './nhtsa-client.js';
import { buildProbePdf, parsePdf } from './pdf-parser.js';
import { ensureSourceRow, openDb, type DbClient, type DbRow } from './source-registry.js';
import { WikimediaClient } from './wikimedia-client.js';

export interface TargetBrand {
  name: string;
  slug: string;
  countryCode: string;
  /** The make name as vPIC spells it, checked against the live make list before any write. */
  vpicMake: string;
}

export const TARGET_BRANDS: readonly TargetBrand[] = [
  { name: 'BMW', slug: 'bmw', countryCode: 'DE', vpicMake: 'BMW' },
  { name: 'Mercedes-Benz', slug: 'mercedes-benz', countryCode: 'DE', vpicMake: 'MERCEDES-BENZ' },
  { name: 'Audi', slug: 'audi', countryCode: 'DE', vpicMake: 'AUDI' },
  { name: 'Toyota', slug: 'toyota', countryCode: 'JP', vpicMake: 'TOYOTA' },
  { name: 'Honda', slug: 'honda', countryCode: 'JP', vpicMake: 'HONDA' },
  { name: 'Nissan', slug: 'nissan', countryCode: 'JP', vpicMake: 'NISSAN' },
  { name: 'Hyundai', slug: 'hyundai', countryCode: 'KR', vpicMake: 'HYUNDAI' },
  { name: 'Kia', slug: 'kia', countryCode: 'KR', vpicMake: 'KIA' },
  { name: 'Chevrolet', slug: 'chevrolet', countryCode: 'US', vpicMake: 'CHEVROLET' },
  { name: 'Lexus', slug: 'lexus', countryCode: 'JP', vpicMake: 'LEXUS' },
];

export const DEFAULT_YEARS = [2024, 2025];

interface RunCounts {
  manufacturersCreated: number;
  manufacturersAdopted: number;
  brandsCreated: number;
  brandsAdopted: number;
  modelsCreated: number;
  modelsAdopted: number;
}

interface RunManifest {
  run_id: string;
  source_id: string;
  years: number[];
  counts: RunCounts;
  created: { manufacturers: string[]; brands: string[]; models: string[] };
  adopted: { manufacturers: string[]; brands: string[]; models: string[] };
  makes: { brand: string; vpic_make: string; vpic_make_id: number }[];
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeMake(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function upsertManufacturer(db: DbClient, brand: TargetBrand): Promise<[string, boolean]> {
  const inserted = await db.query(
    `INSERT INTO manufacturers (name, slug, country_code) VALUES ($1, $2, $3)
     ON CONFLICT (slug) DO NOTHING RETURNING id`,
    [brand.name, brand.slug, brand.countryCode],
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

async function upsertModel(
  db: DbClient,
  brandId: string,
  name: string,
  slug: string,
): Promise<[string, boolean]> {
  // status is left at its default ('draft'): an ingested model is never published on its own.
  const inserted = await db.query(
    `INSERT INTO vehicle_models (brand_id, name, slug) VALUES ($1, $2, $3)
     ON CONFLICT (slug) DO NOTHING RETURNING id`,
    [brandId, name, slug],
  );
  if (inserted.rows[0]) {
    return [inserted.rows[0].id as string, true];
  }
  const existing = await db.query('SELECT id FROM vehicle_models WHERE slug = $1', [slug]);
  return [existing.rows[0].id as string, false];
}

async function recordProvenance(
  db: DbClient,
  entityType: string,
  entityId: string,
  runId: string,
  sourceId: string,
  details: Record<string, unknown>,
): Promise<void> {
  await db.query(
    `INSERT INTO audit_logs (action, entity_type, entity_id, changes)
     VALUES ('ingestion.nhtsa.upsert', $1, $2, $3::jsonb)`,
    [
      entityType,
      entityId,
      JSON.stringify({ run_id: runId, source_id: sourceId, origin: 'created', ...details }),
    ],
  );
}

async function ingest(db: DbClient, years: number[], dryRun: boolean): Promise<RunManifest> {
  const client = new NhtsaClient();
  const runId = randomUUID();
  const counts: RunCounts = {
    manufacturersCreated: 0,
    manufacturersAdopted: 0,
    brandsCreated: 0,
    brandsAdopted: 0,
    modelsCreated: 0,
    modelsAdopted: 0,
  };
  const manifest: RunManifest = {
    run_id: runId,
    source_id: '',
    years,
    counts,
    created: { manufacturers: [], brands: [], models: [] },
    adopted: { manufacturers: [], brands: [], models: [] },
    makes: [],
  };

  const makes = await client.makesForVehicleType('car');
  const byNormalized = new Map(makes.map((make) => [normalizeMake(make.makeName), make]));

  const sourceId = dryRun ? 'dry-run' : await ensureSourceRow(db, 'nhtsa-vpic');
  manifest.source_id = sourceId;

  for (const brand of TARGET_BRANDS) {
    const make = byNormalized.get(normalizeMake(brand.vpicMake));
    if (!make) {
      throw new Error(
        `vPIC has no make "${brand.vpicMake}" in the car list: refusing to invent a mapping`,
      );
    }
    manifest.makes.push({ brand: brand.name, vpic_make: make.makeName, vpic_make_id: make.makeId });

    const modelsBySlug = new Map<string, Model>();
    for (const year of years) {
      for (const model of await client.modelsForMakeYear(make.makeName, year)) {
        const slug = `${brand.slug}-${slugify(model.modelName)}`;
        if (!modelsBySlug.has(slug)) {
          modelsBySlug.set(slug, model);
        }
      }
    }
    if (dryRun) {
      process.stdout.write(
        `${brand.name}: ${modelsBySlug.size} model(s) at vPIC make id ${make.makeId}\n`,
      );
      counts.modelsCreated += modelsBySlug.size;
      continue;
    }

    const [manufacturerId, manufacturerCreated] = await upsertManufacturer(db, brand);
    if (manufacturerCreated) {
      counts.manufacturersCreated += 1;
      manifest.created.manufacturers.push(manufacturerId);
      await recordProvenance(db, 'manufacturer', manufacturerId, runId, sourceId, {
        vpic_make_id: make.makeId,
        vpic_make_name: make.makeName,
        endpoint: 'GetMakesForVehicleType/car',
      });
    } else {
      counts.manufacturersAdopted += 1;
      manifest.adopted.manufacturers.push(manufacturerId);
    }

    const [brandId, brandCreated] = await upsertBrand(db, manufacturerId, brand);
    if (brandCreated) {
      counts.brandsCreated += 1;
      manifest.created.brands.push(brandId);
      await recordProvenance(db, 'brand', brandId, runId, sourceId, {
        vpic_make_id: make.makeId,
        vpic_make_name: make.makeName,
        endpoint: 'GetMakesForVehicleType/car',
      });
    } else {
      counts.brandsAdopted += 1;
      manifest.adopted.brands.push(brandId);
    }

    for (const [slug, model] of modelsBySlug) {
      const [modelId, created] = await upsertModel(db, brandId, model.modelName, slug);
      if (created) {
        counts.modelsCreated += 1;
        manifest.created.models.push(modelId);
        await recordProvenance(db, 'vehicle_model', modelId, runId, sourceId, {
          vpic_make_id: make.makeId,
          vpic_make_name: make.makeName,
          vpic_model_name: model.modelName,
          model_years: years,
          endpoint: 'GetModelsForMakeYear',
        });
      } else {
        counts.modelsAdopted += 1;
        manifest.adopted.models.push(modelId);
      }
    }
    process.stdout.write(
      `${brand.name}: ${modelsBySlug.size} model(s) at vPIC make id ${make.makeId}\n`,
    );
  }

  if (!dryRun) {
    await db.query(
      `INSERT INTO audit_logs (action, entity_type, entity_id, changes)
       VALUES ('ingestion.nhtsa.run', 'ingestion_run', $1, $2::jsonb)`,
      [runId, JSON.stringify(manifest)],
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

function parseYears(raw: string | undefined): number[] {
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

  if (verifyOnly) {
    await verifyClients();
    return 0;
  }

  const db = await openDb();
  try {
    await db.query('BEGIN');
    const manifest = await ingest(db, years, dryRun);
    if (dryRun) {
      await db.query('ROLLBACK');
      process.stdout.write('dry run: nothing was written\n');
    } else {
      await db.query('COMMIT');
      process.stdout.write(`${JSON.stringify(manifest.counts)}\n`);
      process.stdout.write(`run_id: ${manifest.run_id}\n`);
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

export type { DbRow };
