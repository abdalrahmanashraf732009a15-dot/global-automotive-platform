/**
 * Refuses a breaking contract change that ships without a version bump (README, "The API
 * contract"). Compares the working-tree `apps/api/openapi.json` with the same file at a base
 * ref, so the run happens after regenerating and before committing.
 *
 *   pnpm --filter @gap/api openapi
 *   pnpm --filter @gap/api openapi:breaking -- --base origin/feat/vision-phase-a
 *
 * Exit 0: nothing breaking, or breaking with `info.version` bumped.
 * Exit 1: a client-visible break with the version unchanged.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { OpenAPIObject } from '@nestjs/swagger';
import { diffContracts } from '../src/openapi/breaking';

const FILE = 'apps/api/openapi.json';

/**
 * Where the contract lived before this work package moved it. Trying the old path too means the
 * 3.0 to 3.1 move can be checked against the file it replaced instead of being waved through.
 */
const EARLIER_PATHS = ['docs/api/openapi.json'];

function argument(name: string): string {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== name || !args[1] || args[1].startsWith('--')) {
    console.error(`usage: openapi:breaking -- --base <git-ref>`);
    process.exit(2);
  }
  return args[1];
}

function atRef(ref: string): { document: OpenAPIObject; from: string } | null {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], {
      stdio: 'ignore',
    });
  } catch {
    console.error(`openapi breaking check: base ref ${ref} does not resolve to a commit`);
    process.exit(2);
  }
  for (const path of [FILE, ...EARLIER_PATHS]) {
    let raw: string;
    try {
      raw = execFileSync('git', ['show', `${ref}:${path}`], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch {
      continue;
    }
    try {
      return { document: JSON.parse(raw) as OpenAPIObject, from: path };
    } catch {
      console.error(`openapi breaking check: ${path} at ${ref} is not valid JSON`);
      process.exit(2);
    }
  }
  return null;
}

function main(): void {
  const base = argument('--base');
  const previous = atRef(base);
  if (!previous) {
    console.log(`no ${FILE} at ${base}: nothing to compare, this is the first publication`);
    return;
  }
  console.log(`comparing with ${previous.from} at ${base}`);
  const next = JSON.parse(
    readFileSync(resolve(__dirname, '../openapi.json'), 'utf8'),
  ) as OpenAPIObject;
  const diff = diffContracts(previous.document, next);
  for (const line of diff.additive) console.log(`additive: ${line}`);
  for (const line of diff.breaking) console.log(`breaking: ${line}`);
  if (diff.breaking.length > 0 && !diff.versionMajorBumped) {
    console.error(
      `${diff.breaking.length} breaking change(s) without a major info.version bump. ` +
        'Bump API_VERSION in apps/api/src/openapi/spec.ts and the version in apps/api/package.json.',
    );
    process.exit(1);
  }
  if (diff.breaking.length > 0) {
    console.log(`breaking, and the major version moved: allowed`);
    return;
  }
  console.log('no breaking change');
}

main();
