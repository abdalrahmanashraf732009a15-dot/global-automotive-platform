import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });

export const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://gap:localdev_throwaway_7b3e91@localhost:5432/gap_dev';

/** Same server and credentials as DATABASE_URL, different database name. */
export function urlForDatabase(name: string): string {
  const u = new URL(databaseUrl);
  u.pathname = `/${name}`;
  return u.toString();
}
