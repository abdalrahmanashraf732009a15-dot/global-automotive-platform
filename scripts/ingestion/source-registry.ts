/**
 * The allow-list of sources this pipeline may write from, and the only way it opens a database.
 *
 * The rule this file enforces is the one the schema enforces: a row without a source is not
 * allowed. 0010 makes `data_sources.url` NOT NULL and UNIQUE, and every row the ingestion creates
 * has to resolve to an entry here. Nothing in the pipeline can invent a source or pass a bare URL
 * around: it names a key, and the key has to be registered with its licence and its terms.
 */
import { createRequire } from 'node:module';
import { databaseUrl } from '../../packages/db/src/env.js';

export interface SourceLicence {
  /**
   * True when the source's terms have to be recorded as an `asset_licenses` row and linked from
   * `data_sources.license_id`. The schema says so itself: "Licence terms are NOT stored here as
   * free text: link asset_licenses through license_id".
   */
  record: boolean;
  /** Written into asset_licenses.license_type when record is true. */
  licenseType: string;
  commercialUseAllowed: boolean;
  modificationAllowed: boolean | null;
  attributionRequired: boolean | null;
  redistributionAllowed: boolean | null;
  /** What the licence row says about where this reading of the terms comes from. */
  recordNotes: string;
}

export interface SourceDefinition {
  key: string;
  name: string;
  /** Never null: 0010 refuses a data_sources row without a url. */
  url: string;
  license: string;
  terms: string;
  notes: string;
  licence: SourceLicence;
}

export const SOURCES: readonly SourceDefinition[] = [
  {
    key: 'nhtsa-vpic',
    name: 'NHTSA vPIC (Vehicle Product Information Catalog)',
    url: 'https://vpic.nhtsa.dot.gov/api/',
    license: 'Public domain, U.S. Government work (17 U.S.C. 105)',
    terms:
      'Free public API, no key. Documented guidance is a handful of requests per second, so the ' +
      'client spaces its calls out and caches every response on disk.',
    notes:
      'Source of makes and models only: the make identifier, the make name, the model name and the ' +
      'model year the row was published for. It carries no dimensions, no prices and no trims.',
    licence: {
      record: true,
      licenseType: 'public-domain-us-government',
      commercialUseAllowed: true,
      modificationAllowed: true,
      attributionRequired: false,
      redistributionAllowed: true,
      recordNotes:
        'Public domain as a U.S. Government work, 17 U.S.C. 105. Recorded from the terms above, ' +
        'not from a signed agreement: the row stays unverified until a person confirms it.',
    },
  },
  {
    key: 'wikimedia-commons',
    name: 'Wikimedia Commons API',
    url: 'https://commons.wikimedia.org/w/api.php',
    license: 'Per file, read from the file itself: CC0, public domain or CC BY',
    terms:
      'MediaWiki action API. Attribution is required for CC BY, so the client returns the licence ' +
      'and the artist with every hit and refuses anything outside the allow-list. CC BY-SA is ' +
      'refused too (Order 018, 2026-12-14): a reused file is a derivative, and ShareAlike would ' +
      'spread to the platform.',
    notes:
      'Metadata only. This pipeline never copies an image into the database: an image needs an ' +
      'asset_licenses row that a person verified, and that is not ingestion work.',
    licence: {
      record: false,
      licenseType: 'per-file',
      commercialUseAllowed: true,
      modificationAllowed: null,
      attributionRequired: true,
      redistributionAllowed: null,
      recordNotes:
        'The licence is per file, so it is recorded on the file that is actually used, not on the ' +
        'API. Nothing from Commons is written to the database by this pipeline.',
    },
  },
];

/** The urls whose terms must be recorded before anything may point at them. */
export function sourcesRequiringLicenceRecord(): string[] {
  return SOURCES.filter((source) => source.licence.record).map((source) => source.url);
}

export function getSource(key: string): SourceDefinition {
  const found = SOURCES.find((s) => s.key === key);
  if (!found) {
    throw new Error(
      `unknown source "${key}": register it in source-registry.ts with its licence and terms first`,
    );
  }
  if (!found.url) {
    throw new Error(`source "${key}" has no url, and 0010 refuses a data_sources row without one`);
  }
  return found;
}

export interface DbRow {
  [column: string]: unknown;
}

export interface DbClient {
  connect(): Promise<void>;
  /* Typed per call, defaulting to the open row shape, the same way `scripts/parts/provenance.ts`
     types its client: a query that selects one column says which column it selected. */
  query<T = DbRow>(text: string, values?: unknown[]): Promise<{ rows: T[] }>;
  end(): Promise<void>;
}

/**
 * The scripts here sit outside the pnpm workspace, so they load the driver through @gap/db's own
 * resolution instead of adding a second copy of `pg` to the root package.
 */
export async function openDb(connectionString: string = databaseUrl): Promise<DbClient> {
  const require = createRequire(new URL('../../packages/db/package.json', import.meta.url));
  const pg = require('pg') as {
    Client: new (options: { connectionString: string }) => DbClient;
  };
  const client = new pg.Client({ connectionString });
  await client.connect();
  return client;
}

/**
 * Returns the data_sources id for a registered key, creating the row once if it is not there, and
 * linking its licence row when the source's terms require one.
 */
export async function ensureSourceRow(db: DbClient, key: string): Promise<string> {
  const source = getSource(key);
  const existing = await db.query('SELECT id, license_id FROM data_sources WHERE url = $1', [
    source.url,
  ]);
  let id = existing.rows[0]?.id as string | undefined;
  if (!id) {
    const inserted = await db.query(
      `INSERT INTO data_sources (name, url, retrieved_at, notes) VALUES ($1, $2, current_date, $3)
       RETURNING id`,
      [source.name, source.url, `${source.license}. ${source.notes}`],
    );
    id = inserted.rows[0].id as string;
  }
  if (source.licence.record && !existing.rows[0]?.license_id) {
    await linkLicenceRow(db, id, source);
  }
  return id;
}

/** Records the source's terms as an asset_licenses row and points data_sources.license_id at it. */
async function linkLicenceRow(
  db: DbClient,
  sourceId: string,
  source: SourceDefinition,
): Promise<void> {
  const found = await db.query(
    'SELECT id FROM asset_licenses WHERE source_url = $1 AND license_type = $2',
    [source.url, source.licence.licenseType],
  );
  let licenceId = found.rows[0]?.id as string | undefined;
  if (!licenceId) {
    const created = await db.query(
      `INSERT INTO asset_licenses
         (license_type, source_url, source_name, commercial_use_allowed, modification_allowed,
          attribution_required, redistribution_allowed, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        source.licence.licenseType,
        source.url,
        source.name,
        source.licence.commercialUseAllowed,
        source.licence.modificationAllowed,
        source.licence.attributionRequired,
        source.licence.redistributionAllowed,
        `${source.licence.recordNotes} ${source.license}`,
      ],
    );
    licenceId = created.rows[0].id as string;
  }
  await db.query('UPDATE data_sources SET license_id = $1, updated_at = now() WHERE id = $2', [
    licenceId,
    sourceId,
  ]);
}
