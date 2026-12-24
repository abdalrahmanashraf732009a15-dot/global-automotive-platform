import { expect, test } from '@playwright/test';
import { Client } from 'pg';

/**
 * The parts pages against the real API, on a fixture this file writes itself.
 *
 * The seed carries no `products` row at all, so the pages are proved against
 * rows created here and removed afterwards. The rows are synthetic in the sense
 * that matters — this test made them up, no source publishes them — and they are
 * written only into the isolated database the CI job starts.
 *
 * Two rows, deliberately: one `published` that the list and the detail page must
 * show, and one `draft` that neither may show. The draft is the point: the
 * publication gate is the only thing that keeps it out, so a page that shows it
 * is a page whose gate is gone.
 *
 * Nothing is written anywhere else: no shared seed, no migration, no application
 * code. The fixture is created before the pages are opened and deleted after.
 */

const PUBLISHED_SKU = 'E2E-PART-PUBLISHED';
const PUBLISHED_SLUG = 'e2e-synthetic-published-part';
const PUBLISHED_NAME = 'E2E Synthetic Published Part';

const DRAFT_SKU = 'E2E-PART-DRAFT';
const DRAFT_SLUG = 'e2e-synthetic-draft-part';
const DRAFT_NAME = 'E2E Synthetic Draft Part';

const BRAND_SLUG = 'e2e-synthetic-brand';
const BRAND_NAME = 'E2E Synthetic Brand';
const CATEGORY_CODE = 'e2e-synthetic-category';
const CATEGORY_NAME = 'E2E Synthetic Category';
/* 0023 makes source_id NOT NULL on both products and product_categories. The
   fixture writes one source of its own rather than borrowing a real one: its own
   name and its own notes say it is test-only, only these two rows point at it,
   and it is deleted with them. */
const SOURCE_NAME = 'test-only-parts-fixture (written by e2e/parts.spec.ts)';
const SOURCE_NOTES =
  'Test-only row. It is not a real source, no data comes from it, and it is deleted by the test that writes it.';
/* 0010 makes `data_sources.url` NOT NULL and unique. `.invalid` is reserved by
   RFC 2606, so this URL can never name a real source. */
const SOURCE_URL = 'https://test-only.invalid/parts-fixture';

/** The connection, and a refusal to touch anything that is not a local database. */
function connectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not set: the parts fixture needs the isolated CI database');
  }
  const host = new URL(url).hostname;
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== 'postgres') {
    throw new Error(
      'refusing to write the parts fixture: DATABASE_URL does not name a local isolated database',
    );
  }
  return url;
}

async function withClient<T>(run: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: connectionString() });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

test.describe('parts: the pages read the catalogue, and only its published rows', () => {
  test.beforeAll(async () => {
    await withClient(async (client) => {
      await client.query('BEGIN');
      try {
        /* The upsert keeps the fixture idempotent: a row left behind by a run
           that died before its cleanup is repaired instead of colliding on the
           unique URL, and the name still deletes it in afterAll. */
        const source = await client.query<{ id: string }>(
          `INSERT INTO data_sources (name, url, notes) VALUES ($1, $2, $3)
           ON CONFLICT (url) DO UPDATE SET notes = EXCLUDED.notes
           RETURNING id`,
          [SOURCE_NAME, SOURCE_URL, SOURCE_NOTES],
        );
        const sourceId = source.rows[0]?.id;
        if (!sourceId) throw new Error('the parts fixture could not write its test-only source');
        await client.query(
          `INSERT INTO product_categories (code, name, source_id)
           VALUES ($1, $2, $3)
           ON CONFLICT (code) DO NOTHING`,
          [CATEGORY_CODE, CATEGORY_NAME, sourceId],
        );
        await client.query(
          `INSERT INTO product_brands (name, slug)
           VALUES ($1, $2)
           ON CONFLICT (slug) DO NOTHING`,
          [BRAND_NAME, BRAND_SLUG],
        );
        for (const row of [
          { sku: PUBLISHED_SKU, slug: PUBLISHED_SLUG, name: PUBLISHED_NAME, status: 'published' },
          { sku: DRAFT_SKU, slug: DRAFT_SLUG, name: DRAFT_NAME, status: 'draft' },
        ]) {
          await client.query(
            `INSERT INTO products (product_brand_id, category_id, source_id, sku, name, slug, status)
             SELECT b.id, c.id, $7, $1, $2, $3, $4
               FROM product_brands b, product_categories c
              WHERE b.slug = $5 AND c.code = $6
             ON CONFLICT (sku) DO UPDATE
                SET name = EXCLUDED.name, slug = EXCLUDED.slug, status = EXCLUDED.status`,
            [row.sku, row.name, row.slug, row.status, BRAND_SLUG, CATEGORY_CODE, sourceId],
          );
        }
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    });
  });

  test.afterAll(async () => {
    await withClient(async (client) => {
      /* Products first: they hold the foreign keys into the category and into the
         source. The source goes last and by name, so a row left behind by a run
         that died before its cleanup is removed by the next one. */
      await client.query('DELETE FROM products WHERE sku = ANY($1)', [[PUBLISHED_SKU, DRAFT_SKU]]);
      await client.query('DELETE FROM product_categories WHERE code = $1', [CATEGORY_CODE]);
      await client.query('DELETE FROM product_brands WHERE slug = $1', [BRAND_SLUG]);
      await client.query('DELETE FROM data_sources WHERE name = $1', [SOURCE_NAME]);
    });
  });

  test('the list shows the published row', async ({ page }) => {
    const response = await page.goto('/en/parts');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('link', { name: PUBLISHED_NAME })).toBeVisible();
  });

  test('the list never shows a draft row', async ({ page }) => {
    const response = await page.goto('/en/parts');
    expect(response?.status()).toBe(200);
    await expect(page.getByText(DRAFT_NAME)).toHaveCount(0);
    await expect(page.getByRole('link', { name: DRAFT_NAME })).toHaveCount(0);
  });

  test('the detail page answers with the published row, its sku, brand and category', async ({
    page,
  }) => {
    const response = await page.goto(`/en/parts/${PUBLISHED_SLUG}`);
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveText(PUBLISHED_NAME);
    await expect(page.getByText(PUBLISHED_SKU)).toBeVisible();
    await expect(page.getByText(BRAND_NAME)).toBeVisible();
    await expect(page.getByText(CATEGORY_NAME)).toBeVisible();
  });

  test('a draft row is not a page: the detail route answers 404', async ({ page }) => {
    const response = await page.goto(`/en/parts/${DRAFT_SLUG}`);
    expect(response?.status()).toBe(404);
  });

  test('a slug nobody published is a 404, not an error page', async ({ page }) => {
    const response = await page.goto('/en/parts/e2e-no-such-part');
    expect(response?.status()).toBe(404);
  });
});
