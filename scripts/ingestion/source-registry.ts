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

export interface SourceDefinition {
  key: string;
  name: string;
  /** Never null: 0010 refuses a data_sources row without a url. */
  url: string;
  license: string;
  terms: string;
  notes: string;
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
  },
  {
    key: 'wikimedia-commons',
    name: 'Wikimedia Commons API',
    url: 'https://commons.wikimedia.org/w/api.php',
    license: 'Per file, read from the file itself: CC0, public domain, CC BY or CC BY-SA',
    terms:
      'MediaWiki action API. Attribution is required for CC BY and CC BY-SA, so the client returns ' +
      'the licence and the artist with every hit and refuses anything outside the allow-list.',
    notes:
      'Metadata only. This pipeline never copies an image into the database: an image needs an ' +
      'asset_licenses row that a person verified, and that is not ingestion work.',
  },
];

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
  query(text: string, values?: unknown[]): Promise<{ rows: DbRow[] }>;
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

/** Returns the data_sources id for a registered key, creating the row once if it is not there. */
export async function ensureSourceRow(db: DbClient, key: string): Promise<string> {
  const source = getSource(key);
  const existing = await db.query('SELECT id FROM data_sources WHERE url = $1', [source.url]);
  const found = existing.rows[0];
  if (found) {
    return found.id as string;
  }
  const inserted = await db.query(
    `INSERT INTO data_sources (name, url, retrieved_at, notes) VALUES ($1, $2, current_date, $3)
     RETURNING id`,
    [source.name, source.url, `${source.license}. ${source.notes}`],
  );
  return inserted.rows[0].id as string;
}
