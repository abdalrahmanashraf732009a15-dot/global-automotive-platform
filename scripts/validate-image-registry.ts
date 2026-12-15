/**
 * The image display registry, checked against the database (order 027, 2026-12-15).
 *
 * The architecture this checks: the database is the source of truth for the
 * *state* of a picture, and `apps/web/src/data/image-display.json` is the static
 * configuration. They are allowed to differ only if a check says so, and this is
 * that check. It fails (exit 1) when:
 *
 *   - `SELECT count(*) FROM media_assets` is not the number of asset records in
 *     the registry;
 *   - an asset record has no row, or its row says a different display_status;
 *   - the row's licence family is not the registry's;
 *   - a row marked `displayed` has no approved licence, no verifier, no date, or
 *     a reason that does not name its licence;
 *   - the table holds a row the registry does not record.
 *
 * The last rule is deliberate and it is the order's: the count must be exact. A
 * catalogue import that writes one row per picture file adds rows nobody decided
 * about, and this command names them instead of rounding them away.
 *
 *   pnpm validate:image-registry
 *   pnpm validate:image-registry --json
 */
import { databaseUrl } from '../packages/db/src/env';
import { compareImageRegistry } from '../packages/db/src/image-registry-db';

async function main(): Promise<number> {
  const comparison = await compareImageRegistry(databaseUrl);

  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(comparison, null, 2));
  } else {
    console.log(
      `image display registry: ${comparison.counts.registry} asset record(s) in the registry, ` +
        `${comparison.counts.database} row(s) in media_assets, ` +
        `${comparison.counts.displayed_registry} displayed in the registry, ` +
        `${comparison.counts.displayed_database} displayed in the database`,
    );
    for (const asset of comparison.assets)
      console.log(`  ${String(asset.database ?? 'MISSING').padEnd(14)} ${asset.id}`);
    for (const problem of comparison.problems) console.log(`MISMATCH: ${problem}`);
  }

  if (!comparison.ok) {
    console.log(`IMAGE REGISTRY VALIDATION: FAIL — ${comparison.problems.length} mismatch(es)`);
    return 1;
  }
  console.log('IMAGE REGISTRY VALIDATION: PASS — the database and the registry agree');
  return 0;
}

/* tsx runs this file as CommonJS (the repository has no "type": "module"), which
   has no top-level await: the work goes in a function and the exit code comes
   back from it. */
main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
