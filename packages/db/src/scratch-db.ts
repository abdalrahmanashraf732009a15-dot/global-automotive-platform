import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { databaseUrl, urlForDatabase } from './env.js';

export interface ScratchDb {
  name: string;
  url: string;
  drop(): Promise<void>;
}

/** Creates an empty throwaway database on the server DATABASE_URL points to. */
export async function createScratchDb(prefix: string): Promise<ScratchDb> {
  const name = `${prefix}_${randomBytes(4).toString('hex')}`;
  const admin = new pg.Client({ connectionString: databaseUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  await admin.end();
  return {
    name,
    url: urlForDatabase(name),
    async drop() {
      const c = new pg.Client({ connectionString: databaseUrl });
      await c.connect();
      await c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await c.end();
    },
  };
}
