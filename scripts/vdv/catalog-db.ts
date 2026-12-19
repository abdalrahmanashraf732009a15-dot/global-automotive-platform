import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
export type ReadQuery = <Row>(text: string, values?: unknown[]) => Promise<Row[]>;
interface DbClient {
  connect(): Promise<void>;
  end(): Promise<void>;
  query<Row>(text: string, values?: unknown[]): Promise<{ rows: Row[] }>;
}

export function isEntrypoint(url: string): boolean {
  return !!process.argv[1] && url === pathToFileURL(process.argv[1]).href;
}

export async function withCatalogSnapshot<Result>(run: (query: ReadQuery) => Promise<Result>) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('Set DATABASE_URL to the catalogue database to inspect');
  // Resolve pg from its existing workspace dependency, not an accidental root hoist.
  const requireDb = createRequire(new URL('../../packages/db/package.json', import.meta.url));
  const { Client } = requireDb('pg') as {
    Client: new (cfg: { connectionString: string }) => DbClient;
  };
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const query: ReadQuery = async <Row>(sql: string, params?: unknown[]) =>
      (await client.query<Row>(sql, params)).rows;
    const value = await run(query);
    await client.query('COMMIT');
    return value;
  } finally {
    // Disconnect also rolls back an unfinished transaction on any failure.
    await client.end();
  }
}
