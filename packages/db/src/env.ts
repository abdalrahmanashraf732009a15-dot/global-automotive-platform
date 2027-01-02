import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });

export const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://gap:localdev_throwaway_7b3e91@localhost:5432/gap_dev';

/** Same server and credentials as DATABASE_URL, different database name.
 * libpq override parameters are stripped: pg reads host/port/user/password/
 * dbname from the query string over the URL authority, so a DATABASE_URL
 * carrying ?host=prod would redirect a scratch/test database (which runs
 * full up/down migrations) at a real server. Same policy as backup pg.ts. */
export function urlForDatabase(name: string): string {
  const u = new URL(databaseUrl);
  u.pathname = `/${name}`;
  for (const param of [
    'host',
    'hostaddr',
    'port',
    'user',
    'password',
    'dbname',
    'options',
    'service',
    'servicefile',
  ]) {
    u.searchParams.delete(param);
  }
  return u.toString();
}
