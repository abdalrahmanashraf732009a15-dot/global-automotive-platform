import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

export default async function globalTeardown(): Promise<void> {
  const name = process.env.TEST_DATABASE_NAME;
  if (!name) return;
  execFileSync('pnpm', ['exec', 'tsx', 'src/cli-scratch.ts', 'drop', name], {
    cwd: resolve(__dirname, '../../../packages/db'),
    stdio: 'inherit',
  });
}
