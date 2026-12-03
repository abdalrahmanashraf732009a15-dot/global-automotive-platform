import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

/** Builds one throwaway PostgreSQL database (migrated and seeded) for the whole test run. */
export default async function globalSetup(): Promise<void> {
  const dbDir = resolve(__dirname, '../../../packages/db');
  const out = execFileSync(
    'pnpm',
    ['exec', 'tsx', 'src/cli-scratch.ts', 'create', 'gap_api_test'],
    { cwd: dbDir, encoding: 'utf8' },
  );
  const line = out
    .trim()
    .split('\n')
    .filter((l) => l.startsWith('{'))
    .pop();
  if (!line) throw new Error(`could not create the test database. Output was:\n${out}`);
  const { name, url } = JSON.parse(line) as { name: string; url: string };
  process.env.TEST_DATABASE_URL = url;
  process.env.TEST_DATABASE_NAME = name;
}
