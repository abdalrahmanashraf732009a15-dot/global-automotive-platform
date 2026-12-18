/**
 * The 100 part types, written to `product_categories` with the article each one
 * was read from.
 *
 * What this script refuses, before it writes anything:
 *   - a row with no source, no Arabic name, no note, or a source key that is not
 *     registered in `provenance.ts`;
 *   - a duplicate code or a duplicate English name;
 *   - a parent that is not one of the 22 groups;
 *   - a list that is not exactly 100 rows.
 *
 * A refusal is the point. `pnpm --filter @gap/db exec tsx ../../scripts/parts/category-seeder.ts --dry-run`
 * validates the list with no database at all, and CI runs it as a test.
 */
import { CATEGORIES, PARENTS, SOURCE_FETCHED_AT, type CategorySeed } from './categories.js';
import { SOURCE_KEYS, connect, ensureSource, type DbClient } from './provenance.js';

export const EXPECTED_CATEGORIES = 104;
export const EXPECTED_PARENTS = 22;

export interface CategoryRow {
  code: string;
  name: string;
  nameAr: string;
  parent: string;
  sourceKey: string;
  sourceUrl: string;
  sourceUrlAr: string | null;
  nameSource: 'wikipedia' | 'translated';
  note: string;
}

/** Every rule the list has to satisfy. Pure: no database, no clock, no file. */
export function validateCategories(
  rows: readonly CategorySeed[],
  parents: readonly { code: string }[] = PARENTS,
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (rows.length !== EXPECTED_CATEGORIES) {
    errors.push(`expected ${EXPECTED_CATEGORIES} categories, got ${rows.length}`);
  }
  if (parents.length !== EXPECTED_PARENTS) {
    errors.push(`expected ${EXPECTED_PARENTS} parent groups, got ${parents.length}`);
  }
  const parentCodes = new Set(parents.map((parent) => parent.code));
  const seenCode = new Set<string>();
  const seenName = new Set<string>();
  for (const row of rows) {
    if (seenCode.has(row.code)) errors.push(`duplicate code ${row.code}`);
    if (seenName.has(row.name.toLowerCase())) errors.push(`duplicate name ${row.name}`);
    seenCode.add(row.code);
    seenName.add(row.name.toLowerCase());
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(row.code)) {
      errors.push(`${row.code}: code must be lowercase and hyphenated`);
    }
    if (!row.name.trim()) errors.push(`${row.code}: no English name`);
    if (!row.nameAr.trim()) errors.push(`${row.code}: no Arabic name`);
    if (!parentCodes.has(row.parent)) errors.push(`${row.code}: unknown parent ${row.parent}`);
    if (!SOURCE_KEYS.includes(row.sourceKey)) {
      errors.push(`${row.code}: unregistered source ${row.sourceKey}`);
    }
    if (!/^https:\/\/en\.wikipedia\.org\/wiki\/[^ ]+$/.test(row.sourceUrl)) {
      errors.push(`${row.code}: source must be an English Wikipedia article, got ${row.sourceUrl}`);
    }
    // An Arabic article is optional: what is required is one real English article, a display
    // name in both languages, and an honest label on where the Arabic name came from. A row may
    // not claim an Arabic article that does not exist, and may not call a written name an article.
    if (row.sourceUrlAr === null) {
      if (row.nameSource !== 'translated') {
        errors.push(`${row.code}: no Arabic article, so the Arabic name must be marked translated`);
      }
    } else {
      if (!/^https:\/\/ar\.wikipedia\.org\/wiki\/[^ ]+$/.test(row.sourceUrlAr)) {
        errors.push(`${row.code}: Arabic source must be an Arabic Wikipedia article`);
      }
      if (row.nameSource !== 'wikipedia') {
        errors.push(`${row.code}: names an Arabic article, so its name must be marked wikipedia`);
      }
    }
    if (row.note.trim().length < 20) errors.push(`${row.code}: note is too short to be evidence`);
  }
  const parentCodesAgain = new Set(PARENTS.map((parent) => parent.code));
  for (const row of rows) {
    if (parentCodesAgain.has(row.code))
      errors.push(`${row.code}: a category code collides with a group code`);
  }
  for (const parent of PARENTS) {
    if (!rows.some((row) => row.parent === parent.code)) {
      errors.push(`parent ${parent.code} has no categories`);
    }
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Writes the groups first, then the categories, upserting by `code` so a rerun
 * corrects a row instead of duplicating it. Every row carries its source id and
 * the page it was read from; `verification_status` is `unverified`, because a
 * page being read is not a reviewer signing off.
 */
export async function seedCategories(
  client: DbClient,
  rows: readonly CategorySeed[] = CATEGORIES,
): Promise<{ parents: number; categories: number }> {
  const check = validateCategories(rows);
  if (!check.ok) throw new Error(`the category list is refused:\n  ${check.errors.join('\n  ')}`);

  const taxonomy = await ensureSource(client, 'vision-taxonomy');
  const wikipedia = await ensureSource(client, 'wikipedia-en');

  await client.query('BEGIN');
  try {
    for (const parent of PARENTS) {
      await client.query(
        `INSERT INTO product_categories
           (code, name, name_ar, source_id, source_url, source_note, source_fetched_at, verification_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'unverified')
         ON CONFLICT (code) DO UPDATE SET
           name = EXCLUDED.name, name_ar = EXCLUDED.name_ar, source_id = EXCLUDED.source_id,
           source_url = EXCLUDED.source_url, source_note = EXCLUDED.source_note,
           source_fetched_at = EXCLUDED.source_fetched_at,
           verification_status = EXCLUDED.verification_status, updated_at = now()`,
        [
          parent.code,
          parent.name,
          parent.nameAr,
          taxonomy,
          'https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/blob/feat/vision-phase-a/scripts/parts/categories.ts',
          `A grouping decision of this repository, not a fact read from an outside page: ${parent.description}.`,
          SOURCE_FETCHED_AT,
        ],
      );
    }
    for (const row of rows) {
      await client.query(
        `INSERT INTO product_categories
           (code, name, name_ar, parent_id, source_id, source_url, source_url_ar, source_note,
            source_fetched_at, verification_status)
         VALUES ($1, $2, $3, (SELECT id FROM product_categories WHERE code = $4), $5, $6, $7, $8, $9, 'unverified')
         ON CONFLICT (code) DO UPDATE SET
           name = EXCLUDED.name, name_ar = EXCLUDED.name_ar, parent_id = EXCLUDED.parent_id,
           source_id = EXCLUDED.source_id, source_url = EXCLUDED.source_url,
           source_url_ar = EXCLUDED.source_url_ar, source_note = EXCLUDED.source_note,
           source_fetched_at = EXCLUDED.source_fetched_at,
           verification_status = EXCLUDED.verification_status, updated_at = now()`,
        [
          row.code,
          row.name,
          row.nameAr,
          row.parent,
          wikipedia,
          row.sourceUrl,
          row.sourceUrlAr,
          row.note,
          SOURCE_FETCHED_AT,
        ],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
  return { parents: PARENTS.length, categories: rows.length };
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const check = validateCategories(CATEGORIES);
  if (!check.ok) {
    console.error(`refused: ${check.errors.length} problem(s)`);
    for (const error of check.errors) console.error(`  - ${error}`);
    process.exitCode = 1;
    return;
  }
  console.log(`categories: ${CATEGORIES.length} valid, ${PARENTS.length} groups`);
  if (dryRun) {
    console.log('dry run: nothing written');
    return;
  }
  const client = await connect();
  try {
    const result = await seedCategories(client);
    console.log(`wrote ${result.categories} categories under ${result.parents} groups`);
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
