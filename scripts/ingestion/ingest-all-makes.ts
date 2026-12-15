/**
 * WP19 — every make NHTSA vPIC publishes, written to the database as an unverified manufacturer.
 *
 * Usage:
 *   tsx scripts/ingestion/ingest-all-makes.ts               # every make vPIC returns
 *   tsx scripts/ingestion/ingest-all-makes.ts --dry-run     # fetch and report, write nothing
 *   tsx scripts/ingestion/ingest-all-makes.ts --limit 50    # the first 50 makes, for a smoke run
 *
 * The rules this run holds, in the words the pipeline's README uses:
 *
 * - **No invented make.** Every row is one row of a live `GetAllMakes` response. The vPIC make id
 *   and the vPIC spelling go into the row's provenance, and `validate-all.ts` fails if a row's name
 *   stops matching the name vPIC published for that id. Nothing here is typed by hand.
 * - **No row without a source.** The row carries the run's `source_id` (0024 put the column on
 *   `manufacturers`), and one `audit_logs` row per created manufacturer records what a column
 *   cannot: `source_url`, the endpoint, the fetch date and the vPIC identity. `validate-all.ts`
 *   proves every row has a source, that the source has a url and a licence record, and that the
 *   column and the provenance row name the same source.
 * - **`verification_status` starts `unverified`, always.** The column defaults to it and nothing
 *   here writes another value; the provenance row states it too, and the validator fails on any row
 *   or provenance row that claims another status. Nothing in this file can mark a row verified.
 * - **A NULL beats a guess.** `GetAllMakes` carries a make id and a name and nothing else: no
 *   country, no founded year, no website, no vehicle type. Those columns stay NULL rather than
 *   being inferred from a name.
 * - **A re-run adds nothing.** Rows are resolved by slug inside one transaction, so a second run
 *   creates zero manufacturers and its manifest says so.
 *
 * `GetAllMakes` is every vehicle type vPIC knows (cars, trucks, trailers, motorcycles, buses,
 * incomplete vehicles), not the passenger-car list: the order asked for every make, and the
 * response has no type field to filter on without asking vPIC a second question per make. The
 * car-only list is `GetMakesForVehicleType/car` and is what `ingest-nhtsa.ts` reads.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { slugify } from './ingest-nhtsa.js';
import { NhtsaClient, type Make } from './nhtsa-client.js';
import { ensureSourceRow, getSource, openDb, type DbClient } from './source-registry.js';

/** `manufacturers.name` and `manufacturers.slug` are `varchar(120)`. */
export const NAME_MAX = 120;

export const SOURCE_KEY = 'nhtsa-vpic';
export const ENDPOINT = 'GetAllMakes';

/** The same action strings `ingest-nhtsa.ts` uses, so one validator reads every run. */
export const PROVENANCE_ACTION = 'ingestion.nhtsa.upsert';
export const RUN_ACTION = 'ingestion.nhtsa.run';

export const DEFAULT_MANIFESTS_DIR = fileURLToPath(
  new URL('../../data/ingestion-manifests', import.meta.url),
);

/** Rows per statement. Large enough to keep a 12k-make run quick, small enough to stay readable. */
export const CHUNK_SIZE = 500;

export interface AcceptedMake {
  makeId: number;
  makeName: string;
  slug: string;
}

export type RejectedReason = 'empty name' | 'name too long' | 'no slug' | 'slug collision';

export interface RejectedMake {
  makeId: number;
  makeName: string;
  reason: RejectedReason;
}

export interface AdoptedMake {
  slug: string;
  existing_name: string;
  vpic_make_name: string;
  vpic_make_id: number;
}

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

export interface AllMakesManifest {
  run_id: string;
  kind: 'all-makes';
  started_at: string;
  finished_at: string;
  source: { key: string; id: string; url: string };
  endpoint: string;
  fetched_at: string;
  /** How many rows the API returned, before anything was filtered. */
  makes_returned: number;
  /** How many of them were planned for writing (all of them unless `--limit` was used). */
  makes_planned: number;
  counts: ManifestCounts;
  created: { manufacturers: string[]; brands: string[]; models: string[] };
  /** Adopted rows are counted in `counts.total_skipped`; their ids are already in the database. */
  skipped: { manufacturers: string[]; brands: string[]; models: string[] };
  adopted: AdoptedMake[];
  rejected: RejectedMake[];
  failed: { entity: string; key: string; error: string }[];
}

export function emptyCounts(): ManifestCounts {
  return {
    total_created: 0,
    total_skipped: 0,
    total_failed: 0,
    by_table: { manufacturers: { created: 0, skipped: 0, failed: 0 } },
  };
}

/**
 * Turns a vPIC response into the rows this run will write, deterministically: makes are taken in
 * ascending make id, so the same response always plans the same rows, and of two makes that share a
 * slug (vPIC spells the same company two ways: `BUILT RITE` and `BUILT-RITE`) the lower id wins and
 * the other is recorded as a collision rather than silently dropped.
 */
export function planMakes(makes: Make[]): { accepted: AcceptedMake[]; rejected: RejectedMake[] } {
  const accepted: AcceptedMake[] = [];
  const rejected: RejectedMake[] = [];
  const claimed = new Set<string>();

  const ordered = [...makes].sort((a, b) => a.makeId - b.makeId);
  for (const make of ordered) {
    const makeName = make.makeName.trim();
    if (makeName.length === 0) {
      rejected.push({ makeId: make.makeId, makeName: make.makeName, reason: 'empty name' });
      continue;
    }
    if (makeName.length > NAME_MAX) {
      rejected.push({ makeId: make.makeId, makeName, reason: 'name too long' });
      continue;
    }
    const slug = slugify(makeName);
    if (slug.length === 0) {
      rejected.push({ makeId: make.makeId, makeName, reason: 'no slug' });
      continue;
    }
    if (claimed.has(slug)) {
      rejected.push({ makeId: make.makeId, makeName, reason: 'slug collision' });
      continue;
    }
    claimed.add(slug);
    accepted.push({ makeId: make.makeId, makeName, slug });
  }

  return { accepted, rejected };
}

export function parseLimit(argv: string[]): number | null {
  const index = argv.indexOf('--limit');
  if (index < 0) {
    return null;
  }
  const raw = argv[index + 1];
  const value = Number.parseInt(raw ?? '', 10);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`--limit needs a positive whole number, got "${raw ?? ''}"`);
  }
  return value;
}

interface CreatedMake extends AcceptedMake {
  id: string;
}

interface ChunkResult {
  created: CreatedMake[];
  adopted: AdoptedMake[];
}

/**
 * Writes one chunk: a single `INSERT ... SELECT FROM unnest(...)` that lets the slug's unique
 * constraint decide what is new, then a lookup for the rows that already existed. `ON CONFLICT DO
 * NOTHING` is what makes a re-run harmless: an existing manufacturer keeps its name, its country
 * code and its own provenance, and this run only records that it adopted it.
 */
async function writeChunk(
  db: DbClient,
  chunk: AcceptedMake[],
  sourceId: string,
): Promise<ChunkResult> {
  const names = chunk.map((make) => make.makeName);
  const slugs = chunk.map((make) => make.slug);

  const inserted = await db.query(
    `INSERT INTO manufacturers (name, slug, source_id)
     SELECT t.name, t.slug, $3::uuid FROM unnest($1::text[], $2::text[]) AS t(name, slug)
     ON CONFLICT (slug) DO NOTHING
     RETURNING id, slug`,
    [names, slugs, sourceId],
  );

  const planned = new Map(chunk.map((make) => [make.slug, make]));
  const created: CreatedMake[] = [];
  const createdSlugs = new Set<string>();
  for (const row of inserted.rows) {
    const slug = String(row.slug);
    const make = planned.get(slug);
    if (!make) {
      throw new Error(`the database returned slug "${slug}", which this chunk never sent`);
    }
    createdSlugs.add(slug);
    created.push({ ...make, id: String(row.id) });
  }

  const existing = await db.query('SELECT id, name, slug FROM manufacturers WHERE slug = ANY($1)', [
    slugs,
  ]);
  const adopted: AdoptedMake[] = [];
  for (const row of existing.rows) {
    const slug = String(row.slug);
    if (createdSlugs.has(slug)) {
      continue;
    }
    const make = planned.get(slug);
    if (!make) {
      continue;
    }
    adopted.push({
      slug,
      existing_name: String(row.name),
      vpic_make_name: make.makeName,
      vpic_make_id: make.makeId,
    });
  }

  return { created, adopted };
}

/** One `audit_logs` row per created manufacturer: its source, its vPIC identity, and its status. */
async function recordProvenance(
  db: DbClient,
  created: CreatedMake[],
  runId: string,
  sourceId: string,
  sourceUrl: string,
  fetchedAt: string,
): Promise<void> {
  await db.query(
    `INSERT INTO audit_logs (action, entity_type, entity_id, changes)
     SELECT $1, 'manufacturers', x.id,
            jsonb_build_object(
              'run_id', $2::text,
              'source_id', $3::text,
              'source_url', $4::text,
              'source_key', $5::text,
              'origin', 'created',
              'verification_status', 'unverified',
              'endpoint', $6::text,
              'fetched_at', $7::text,
              'vpic_make_id', x.make_id,
              'vpic_make_name', x.make_name)
     FROM unnest($8::uuid[], $9::int[], $10::text[]) AS x(id, make_id, make_name)`,
    [
      PROVENANCE_ACTION,
      runId,
      sourceId,
      sourceUrl,
      SOURCE_KEY,
      ENDPOINT,
      fetchedAt,
      created.map((make) => make.id),
      created.map((make) => make.makeId),
      created.map((make) => make.makeName),
    ],
  );
}

export async function main(argv: string[]): Promise<number> {
  const dryRun = argv.includes('--dry-run');
  const limit = parseLimit(argv);
  const dirIndex = argv.indexOf('--manifests-dir');
  const manifestsDir =
    dirIndex >= 0 && argv[dirIndex + 1] ? String(argv[dirIndex + 1]) : DEFAULT_MANIFESTS_DIR;

  const client = new NhtsaClient();
  const source = getSource(SOURCE_KEY);
  const startedAt = new Date().toISOString();
  const makes = await client.allMakes();
  const fetchedAt = new Date().toISOString();
  const { accepted, rejected } = planMakes(makes);
  const planned = limit === null ? accepted : accepted.slice(0, limit);

  const manifest: AllMakesManifest = {
    run_id: randomUUID(),
    kind: 'all-makes',
    started_at: startedAt,
    finished_at: '',
    source: { key: source.key, id: dryRun ? 'dry-run' : '', url: source.url },
    endpoint: ENDPOINT,
    fetched_at: fetchedAt,
    makes_returned: makes.length,
    makes_planned: planned.length,
    counts: emptyCounts(),
    created: { manufacturers: [], brands: [], models: [] },
    skipped: { manufacturers: [], brands: [], models: [] },
    adopted: [],
    rejected,
    failed: [],
  };

  if (dryRun) {
    manifest.finished_at = new Date().toISOString();
    process.stdout.write(
      `vPIC returned ${makes.length} make(s); ${accepted.length} would be written, ` +
        `${rejected.length} rejected, ${limit === null ? accepted.length : planned.length} in this run\n`,
    );
    process.stdout.write(
      `vPIC calls: ${client.stats.network} over the network, ${client.stats.cached} from cache\n`,
    );
    process.stdout.write('dry run: nothing was written\n');
    return 0;
  }

  const db = await openDb();
  try {
    await db.query('BEGIN');
    manifest.source.id = await ensureSourceRow(db, SOURCE_KEY);

    for (let start = 0; start < planned.length; start += CHUNK_SIZE) {
      const chunk = planned.slice(start, start + CHUNK_SIZE);
      const { created, adopted } = await writeChunk(db, chunk, manifest.source.id);
      if (created.length > 0) {
        await recordProvenance(
          db,
          created,
          manifest.run_id,
          manifest.source.id,
          source.url,
          fetchedAt,
        );
      }
      manifest.counts.total_created += created.length;
      manifest.counts.total_skipped += adopted.length;
      manifest.counts.by_table.manufacturers.created += created.length;
      manifest.counts.by_table.manufacturers.skipped += adopted.length;
      manifest.created.manufacturers.push(...created.map((make) => make.id));
      manifest.adopted.push(...adopted);
      if (start > 0 && start % (CHUNK_SIZE * 4) === 0) {
        process.stderr.write(
          `  ${start + chunk.length}/${planned.length} make(s) handled: ` +
            `${manifest.counts.total_created} created, ${manifest.counts.total_skipped} adopted\n`,
        );
      }
    }

    manifest.finished_at = new Date().toISOString();
    const content = `${JSON.stringify(manifest, null, 2)}\n`;
    const digest = createHash('sha256').update(content).digest('hex');

    // The run record in audit_logs stays a summary: the twelve thousand ids live in the manifest
    // file, and the hash ties that file to this row.
    await db.query(
      `INSERT INTO audit_logs (action, entity_type, entity_id, changes)
       VALUES ($1, 'ingestion_run', $2, $3::jsonb)`,
      [
        RUN_ACTION,
        manifest.run_id,
        JSON.stringify({
          kind: manifest.kind,
          run_id: manifest.run_id,
          started_at: manifest.started_at,
          finished_at: manifest.finished_at,
          source: manifest.source,
          endpoint: manifest.endpoint,
          fetched_at: manifest.fetched_at,
          makes_returned: manifest.makes_returned,
          makes_planned: manifest.makes_planned,
          counts: manifest.counts,
          rejected: manifest.rejected.length,
          adopted: manifest.adopted.length,
          manifest_sha256: digest,
        }),
      ],
    );

    await db.query('COMMIT');

    await mkdir(manifestsDir, { recursive: true });
    const manifestPath = join(manifestsDir, `${manifest.run_id}.json`);
    await writeFile(manifestPath, content, 'utf8');

    process.stdout.write(`${JSON.stringify(manifest.counts)}\n`);
    process.stdout.write(`run_id: ${manifest.run_id}\n`);
    process.stdout.write(`manifest: ${manifestPath}\n`);
    process.stdout.write(
      `vPIC calls: ${client.stats.network} over the network, ${client.stats.cached} from cache\n`,
    );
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
