import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';

const dir = fileURLToPath(new URL('../migrations', import.meta.url));

export async function migrate(databaseUrl: string, direction: 'up' | 'down', count = Infinity) {
  return runner({
    databaseUrl,
    dir,
    direction,
    count,
    migrationsTable: 'pgmigrations',
    checkOrder: true,
    log: () => undefined,
  });
}
