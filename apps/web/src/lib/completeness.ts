import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * How much of the dataset schema each model actually carries, read from the committed
 * dataset rather than guessed from the database.
 *
 * Every model file writes `unavailable` as exactly the schema fields it does not have
 * (tools/dataset/common.py), so filled + unavailable is the schema size for that file.
 * That keeps the number honest when the schema grows: nothing here hardcodes 34.
 */
export type Completeness = { filled: number; total: number };

const DATA_DIR = join(process.cwd(), '..', '..', 'data');
const DATASET_DIR = join(DATA_DIR, 'vehicles');

/** The schema size comes from data/schema/fields.json, written by tools/dataset/export.py.
 *  Deriving it per file (filled + unavailable) understates it: some files were written
 *  before a field existed, so they list 32 or 33 while the schema has 34. */
function schemaSize(): number {
  try {
    const schema = JSON.parse(readFileSync(join(DATA_DIR, 'schema', 'fields.json'), 'utf8')) as {
      fields?: string[];
    };
    return schema.fields?.length ?? 0;
  } catch {
    return 0;
  }
}

export function completenessByModel(): Record<string, Completeness> {
  const out: Record<string, Completeness> = {};
  const total = schemaSize();
  let makes: string[] = [];
  try {
    makes = readdirSync(DATASET_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch {
    return out; // the dataset is not shipped with this build; show nothing rather than a fake number
  }
  for (const make of makes) {
    let files: string[] = [];
    try {
      files = readdirSync(join(DATASET_DIR, make)).filter((f) => f.endsWith('.json'));
    } catch {
      continue;
    }
    for (const file of files) {
      try {
        const model = JSON.parse(readFileSync(join(DATASET_DIR, make, file), 'utf8')) as {
          make?: string;
          model?: string;
          variants?: { fields?: Record<string, unknown>; unavailable?: string[] }[];
        };
        const variant = model.variants?.[0];
        if (!variant) continue;
        const filled = Object.keys(variant.fields ?? {}).length;
        if (total > 0) {
          out[`${(model.make ?? make).toLowerCase()}|${(model.model ?? '').toLowerCase()}`] = {
            filled,
            total,
          };
        }
      } catch {
        continue;
      }
    }
  }
  return out;
}
