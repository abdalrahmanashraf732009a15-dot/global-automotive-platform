/**
 * Runs the real seed entry point as a child process, so the guard is tested where it failed:
 * at invocation, not only as a pure function.
 *
 * The bug this covers: `seed.ts` decided "am I the entry?" by comparing `import.meta.url` to a
 * hand-built `file://${process.argv[1]}`. On Windows, and on any path a URL encodes (a space),
 * that comparison is false, so `pnpm seed` exited 0 having seeded nothing. A unit test of the
 * comparison alone would not have caught it; running the entry does.
 *
 * No database is needed: DATABASE_URL points at a closed port, so "the seeder ran" shows up as
 * a connection refusal, and "the guard skipped it" shows up as exit 0 with no output.
 *
 * Run: pnpm --filter @gap/db test:seed-entry
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dbDir = fileURLToPath(new URL('..', import.meta.url));
const srcDir = join(dbDir, 'src');
// A directory whose name has a space in it: the case the hand-built file:// URL mangled.
const spaced = join(dbDir, '.seed entry check');
const dead = 'postgresql://gap:localdev_throwaway_7b3e91@127.0.0.1:59999/gap_dev';

const run = (script: string) =>
  spawnSync(process.execPath, ['--import', 'tsx', script], {
    cwd: dbDir,
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: dead },
    timeout: 120_000,
  });

rmSync(spaced, { recursive: true, force: true });
mkdirSync(spaced, { recursive: true });
try {
  for (const file of ['env.ts', 'is-main.ts', 'seed.ts']) {
    copyFileSync(join(srcDir, file), join(spaced, file));
  }

  // 1. Invoked directly from a path with a space: the guard must let the seeder run, so the
  //    process reaches the database and fails on the closed port instead of exiting 0.
  const direct = run(join(spaced, 'seed.ts'));
  assert.notEqual(direct.status, 0, 'a direct invocation must run the seeder, not exit 0');
  assert.match(
    `${direct.stderr}${direct.stdout}`,
    /ECONNREFUSED|connect|EHOSTUNREACH|timeout/i,
    `expected the seeder to reach the database, got: ${direct.stdout}${direct.stderr}`,
  );

  // 2. The same file imported by something else must not seed anything.
  writeFileSync(
    join(spaced, 'imports-the-seed.ts'),
    "import './seed.js';\nconsole.log('IMPORTED');\n",
  );
  const imported = run(join(spaced, 'imports-the-seed.ts'));
  assert.equal(imported.status, 0, `the import form must not run the seeder: ${imported.stderr}`);
  assert.match(imported.stdout, /IMPORTED/);
  assert.doesNotMatch(
    `${imported.stderr}${imported.stdout}`,
    /ECONNREFUSED/,
    'an import must not open a connection',
  );

  // 3. The same invocation under the old guard, to prove the test would have caught the bug:
  //    `file://${argv[1]}` never equals import.meta.url for a path with a space.
  const oldGuard = readFileSync(join(srcDir, 'seed.ts'), 'utf8').replace(
    'if (isDirectInvocation(import.meta.url, process.argv[1])) {',
    'if (`file://${process.argv[1]}` === import.meta.url) {',
  );
  assert.match(oldGuard, /file:\/\/\$\{process\.argv\[1\]\}/, 'the old guard must be reproduced');
  writeFileSync(join(spaced, 'seed-old-guard.ts'), oldGuard);
  const old = run(join(spaced, 'seed-old-guard.ts'));
  assert.equal(old.status, 0, 'the old guard exits 0: this is the bug the fix removes');
  assert.equal(
    old.stdout.trim(),
    '',
    'the old guard seeds nothing and says nothing, which is why it went unnoticed',
  );

  console.log(
    'seed entry: direct invocation runs the seeder, an import does not, and the old guard silently did nothing',
  );
} finally {
  rmSync(spaced, { recursive: true, force: true });
}
