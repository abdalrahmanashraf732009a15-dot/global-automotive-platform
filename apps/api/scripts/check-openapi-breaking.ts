/**
 * Refuses a breaking contract change that ships without a version bump (README, "The API
 * contract"). Compares the working-tree `apps/api/openapi.json` with the same file at a base
 * ref, so the run happens after regenerating and before committing.
 *
 *   pnpm --filter @gap/api openapi
 *   pnpm --filter @gap/api openapi:breaking --base origin/feat/vision-phase-a
 *
 * pnpm forwards a bare `--` separator literally instead of stripping it, so
 * the `-- --base <ref>` form is accepted too (see src/openapi/breaking-cli-args.ts).
 *
 * Exit 0: nothing breaking, breaking with `info.version` bumped, or only the
 * exact one-time baseline entries in `src/openapi/breaking.ts` for this base.
 * Exit 1: a client-visible break with the version unchanged.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { OpenAPIObject } from '@nestjs/swagger';
import { applyAcceptedBreakingBaseline, diffContracts } from '../src/openapi/breaking';
import { parseBaseArgument } from '../src/openapi/breaking-cli-args';

const FILE = 'apps/api/openapi.json';

/**
 * Where the contract lived before this work package moved it. Trying the old path too means the
 * 3.0 to 3.1 move can be checked against the file it replaced instead of being waved through.
 */
const EARLIER_PATHS = ['docs/api/openapi.json'];

function argument(): string {
  const base = parseBaseArgument(process.argv.slice(2));
  if (base === null) {
    console.error(`usage: openapi:breaking --base <git-ref>`);
    process.exit(2);
  }
  return base;
}

function atRef(ref: string): { document: OpenAPIObject; from: string; commit: string } | null {
  let commit: string;
  try {
    commit = execFileSync('git', ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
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
      return { document: JSON.parse(raw) as OpenAPIObject, from: path, commit };
    } catch {
      console.error(`openapi breaking check: ${path} at ${ref} is not valid JSON`);
      process.exit(2);
    }
  }
  return null;
}

function main(): void {
  const base = argument();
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
  /* The one-time baseline accepts only its exact lines against its exact
     base commits; everything else still needs a major version bump. */
  const { breaking, accepted } = applyAcceptedBreakingBaseline(diff.breaking, previous.commit);
  for (const line of accepted) console.log(`accepted (one-time baseline): ${line}`);
  for (const line of breaking) console.log(`breaking: ${line}`);
  if (breaking.length > 0 && !diff.versionMajorBumped) {
    console.error(
      `${breaking.length} breaking change(s) without a major info.version bump. ` +
        'Bump API_VERSION in apps/api/src/openapi/spec.ts and the version in apps/api/package.json.',
    );
    process.exit(1);
  }
  if (breaking.length > 0) {
    console.log(`breaking, and the major version moved: allowed`);
    return;
  }
  console.log(
    accepted.length > 0 ? 'no breaking change beyond the one-time baseline' : 'no breaking change',
  );
}

main();
