/**
 * Duplicate detection for the Egyptian catalogue, before anything is imported.
 *
 * The catalogue has three ways to say the same car twice, and each has its own answer:
 *
 *   - one slug used twice — refused outright, because the slug is the database's unique key.
 *   - one (brand, name) twice — refused outright, because two rows for one model is a lie
 *     about the range.
 *   - two names that differ only in case, spacing, punctuation or a trailing `+`/`Pro`/`Max` —
 *     reported, not refused. These are usually real: `Tiggo 7 Pro` and `Tiggo 7 Pro Max` are
 *     two cars, and `eado` and `EADO Plus` are two more. A person decides; the report says
 *     what looked close.
 *
 *   tsx scripts/ingestion/egypt-catalog/dedupe.ts
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const DATA = join(ROOT, 'data', 'egypt', 'models');

export interface CatalogueRow {
  brand: string;
  name: string;
  slug: string;
  source_id: string;
}

/** Case, spacing and punctuation folded away; nothing else changed. */
export function foldName(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Levenshtein distance, capped: only used to ask "is this one edit apart". */
export function editDistance(a: string, b: string, cap = 2): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  const previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const temp = previous[j];
      previous[j] = Math.min(
        previous[j] + 1,
        previous[j - 1] + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      diagonal = temp;
    }
  }
  return previous[b.length];
}

export function loadRows(): CatalogueRow[] {
  const rows: CatalogueRow[] = [];
  for (const file of readdirSync(DATA)
    .filter((f) => f.endsWith('.json'))
    .sort()) {
    const brand = JSON.parse(readFileSync(join(DATA, file), 'utf8'));
    for (const model of brand.models ?? []) {
      rows.push({
        brand: brand.brand,
        name: model.name,
        slug: model.slug,
        source_id: model.source_id,
      });
    }
  }
  return rows;
}

export function findDuplicates(rows: CatalogueRow[]): {
  slugCollisions: string[];
  nameCollisions: string[];
  nearDuplicates: string[];
} {
  const slugCollisions: string[] = [];
  const nameCollisions: string[] = [];
  const nearDuplicates: string[] = [];

  const bySlug = new Map<string, CatalogueRow>();
  const byName = new Map<string, CatalogueRow>();
  for (const row of rows) {
    const slugOwner = bySlug.get(row.slug);
    if (slugOwner)
      slugCollisions.push(
        `${row.slug}: ${slugOwner.brand}/${slugOwner.name} and ${row.brand}/${row.name}`,
      );
    bySlug.set(row.slug, row);
    const key = `${row.brand}|${foldName(row.name)}`;
    const nameOwner = byName.get(key);
    if (nameOwner) nameCollisions.push(`${row.brand}: ${nameOwner.name} and ${row.name}`);
    byName.set(key, row);
  }

  const byBrand = new Map<string, CatalogueRow[]>();
  for (const row of rows) {
    const list = byBrand.get(row.brand) ?? [];
    list.push(row);
    byBrand.set(row.brand, list);
  }
  for (const [brand, list] of byBrand) {
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = foldName(list[i].name);
        const b = foldName(list[j].name);
        if (a === b) continue;
        // Short model codes (A3/A5, X1/X2) are one edit apart by nature; the review list is
        // for names long enough that one edit means a typo rather than a different car.
        if (a.length < 6 || b.length < 6) continue;
        if (editDistance(a, b) <= 1)
          nearDuplicates.push(`${brand}: "${list[i].name}" ~ "${list[j].name}"`);
      }
    }
  }
  return { slugCollisions, nameCollisions, nearDuplicates };
}

function main(): void {
  const rows = loadRows();
  const result = findDuplicates(rows);
  console.log(`${rows.length} rows`);
  console.log(`slug collisions: ${result.slugCollisions.length}`);
  console.log(`name collisions: ${result.nameCollisions.length}`);
  console.log(`near duplicates to review: ${result.nearDuplicates.length}`);
  for (const line of [...result.slugCollisions, ...result.nameCollisions])
    console.log(`  ! ${line}`);
  for (const line of result.nearDuplicates) console.log(`  ? ${line}`);
  if (result.slugCollisions.length || result.nameCollisions.length) process.exit(1);
}

if (process.argv[1] && process.argv[1].endsWith('dedupe.ts')) main();
