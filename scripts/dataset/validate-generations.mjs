/* What the catalogue's rows say about their generation, and what they do not.
 *
 * This prints the state of the data file, not a wish: how many rows state a
 * generation with a source, how many state none, and — the point of the whole
 * exercise — that the pipeline builds no generation code of its own. A row that
 * states none is listed by id, because it is the row somebody has to source
 * before it can enter the catalogue.
 *
 * Exit code is 1 when a row states a generation that is not usable (the
 * import refuses it), so an invalid row can never pass this gate silently.
 * Rows stating no generation are reported, not failed: they are imported
 * and marked missing.
 *
 * Run: node scripts/dataset/validate-generations.mjs [path-to-cars-pass.json]
 */
import { readFileSync } from 'node:fs';
import { readGeneration } from '../../packages/db/scripts/lib/generation.mjs';

const file = process.argv[2] ?? 'apps/web/src/data/cars-pass.json';
const { cars } = JSON.parse(readFileSync(file, 'utf8'));
const currentYear = new Date().getFullYear();

const sourced = [];
const incomplete = [];
const invalid = [];

for (const car of cars) {
  const read = readGeneration(car, { currentYear });
  if (read.ok) sourced.push({ id: car.id, code: read.generation.code });
  else if (read.problems.length === 1 && read.problems[0] === 'the row states no generation') {
    incomplete.push({ id: car.id, reason: read.problems[0] });
  } else {
    invalid.push({ id: car.id, problems: read.problems });
  }
}

const lines = [
  `file: ${file}`,
  `rows: ${cars.length}`,
  `with a source generation: ${sourced.length}`,
  `no generation at all (imported and marked missing): ${incomplete.length}`,
  `generation stated but not usable (refuses the import): ${invalid.length}`,
  `generation codes built by the pipeline: 0 (constant: no code path builds one)`,
];

if (sourced.length) lines.push('', 'sourced:', ...sourced.map((r) => `  ${r.id} -> ${r.code}`));
if (invalid.length)
  lines.push('', 'unusable:', ...invalid.map((r) => `  ${r.id}: ${r.problems.join('; ')}`));
if (incomplete.length)
  lines.push(
    '',
    `first rows with no generation (of ${incomplete.length}):`,
    ...incomplete.slice(0, 10).map((r) => `  ${r.id}`),
  );

console.log(lines.join('\n'));

if (invalid.length > 0) {
  console.error(`${invalid.length} row(s) state a generation that is not usable`);
  process.exit(1);
}
