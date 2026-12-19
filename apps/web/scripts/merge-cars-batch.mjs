/* Merges a batch file into the frozen catalogue snapshot.
 *
 *   node apps/web/scripts/merge-cars-batch.mjs apps/web/src/data/cars-batch-13.json
 *   node apps/web/scripts/merge-cars-batch.mjs apps/web/src/data/cars-batch-13.json --write
 *
 * Without --write it reports what would change and touches nothing. With --write it
 * appends the rows whose id is not already in the snapshot, then recomputes the counts.
 *
 * Rules it follows:
 *   - an existing row is never overwritten or deleted; a batch row with a known id is
 *     skipped and listed as such, so a re-run changes nothing;
 *   - a row keeps its own `sources` and `missing`; nothing is filled from a neighbouring
 *     year or variant, and no field is given a placeholder string;
 *   - `photo_state` is carried through untouched: this script registers no picture.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const batchPath = process.argv[2];
const write = process.argv.includes('--write');
if (!batchPath) {
  console.error('usage: merge-cars-batch.mjs <batch.json> [--write]');
  process.exit(1);
}

const SNAPSHOT = 'apps/web/src/data/cars-pass.json';
const batch = JSON.parse(readFileSync(batchPath, 'utf8'));
const snap = JSON.parse(readFileSync(SNAPSHOT, 'utf8'));

const known = new Set(snap.cars.map((c) => c.id));
const added = [];
const skipped = [];
for (const row of batch.cars ?? []) {
  if (known.has(row.id)) {
    skipped.push(row.id);
    continue;
  }
  known.add(row.id);
  added.push(row);
}

const cars = [...snap.cars, ...added];
const next = {
  ...snap,
  count: cars.length,
  complete_count: cars.filter((c) => c.data_status === 'pass').length,
  catalogue_count: cars.filter((c) => c.catalogue_eligible !== false).length,
  draft_count: cars.filter((c) => c.catalogue_eligible === false).length,
  priced_count: cars.filter((c) => typeof c.price === 'number').length,
  cars,
};

console.log(
  JSON.stringify(
    {
      batch: batchPath,
      batch_rows: batch.cars?.length ?? 0,
      added: added.length,
      skipped_existing: skipped.length,
      count_before: snap.cars.length,
      count_after: cars.length,
      write,
    },
    null,
    2,
  ),
);

if (write) {
  writeFileSync(SNAPSHOT, JSON.stringify(next, null, 1) + '\n');
  console.log(`wrote ${SNAPSHOT}`);
} else {
  console.log('dry run: nothing written (pass --write to apply)');
}
