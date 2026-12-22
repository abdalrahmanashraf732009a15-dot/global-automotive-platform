/**
 * The one part the accessibility audit needs, and the guard that keeps it here.
 *
 * `parts/[slug]` cannot be measured without a published part, and the seeded
 * catalogue publishes none. So the a11y job writes exactly one, from this file,
 * into the database that job created and deletes with itself. Nothing else calls
 * this, and nothing else may.
 *
 * The guard runs before the first statement and refuses everything it cannot
 * prove is a throwaway database:
 *   - the run must opt in with A11Y_PARTS_FIXTURE=1, which only the a11y workflow
 *     sets, so a stray import or a copied command does nothing;
 *   - the host must be loopback, because a throwaway database is one on this
 *     machine, and a project database never is;
 *   - the database name must start with `gap_`, the name every scratch database
 *     in this repository is created under.
 * A refusal throws before any write: seedA11yPart calls the guard first, and the
 * test in tests/parts-fixture.test.ts shows a refused run issuing no query at all.
 */
export interface Queryable {
  query(sql: string, params?: unknown[]): Promise<unknown>;
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Why this connection may not be written to, or null when it may. */
export function refusal(connectionString: string, env: NodeJS.ProcessEnv): string | null {
  if (env.A11Y_PARTS_FIXTURE !== '1') {
    return 'A11Y_PARTS_FIXTURE=1 is not set: this fixture runs only from the a11y workflow';
  }
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return 'DATABASE_URL is not a URL this fixture can read';
  }
  if (!LOOPBACK.has(url.hostname)) {
    return `DATABASE_URL points at ${url.hostname}, which is not a local scratch database`;
  }
  const name = url.pathname.replace(/^\//, '');
  if (!name.startsWith('gap_')) {
    return `database "${name}" is not a gap_ scratch database`;
  }
  return null;
}

/** The one row set the audit needs: a brand, a category, a source and a part. */
export const A11Y_PART = {
  brandId: 'a11a0000-0000-4000-8000-000000000001',
  categoryId: 'a11a0000-0000-4000-8000-000000000002',
  sourceId: 'a11a0000-0000-4000-8000-000000000003',
  slug: 'a11y-fixture-part-test',
  name: 'A11Y fixture part (test)',
} as const;

/**
 * Write the fixture, or throw before writing anything. The slug and the name both
 * say it is a fixture, so a page that shows it says so too.
 */
export async function seedA11yPart(
  db: Queryable,
  connectionString: string,
  env: NodeJS.ProcessEnv,
) {
  const reason = refusal(connectionString, env);
  if (reason) throw new Error(reason);

  await db.query(
    `INSERT INTO product_brands (id, name, slug) VALUES ($1,'A11Y fixture brand','a11y-fixture-brand')
     ON CONFLICT (id) DO NOTHING`,
    [A11Y_PART.brandId],
  );
  await db.query(
    `INSERT INTO data_sources (id, name, url) VALUES ($1,'A11Y fixture source','https://a11y.invalid/fixture')
     ON CONFLICT (id) DO NOTHING`,
    [A11Y_PART.sourceId],
  );
  await db.query(
    `INSERT INTO product_categories (id, code, name, source_id, source_url, source_fetched_at)
     VALUES ($1,'a11y-fixture-category','A11Y fixture category',$2,'https://a11y.invalid/fixture','2026-12-16')
     ON CONFLICT (id) DO NOTHING`,
    [A11Y_PART.categoryId, A11Y_PART.sourceId],
  );
  await db.query(
    `INSERT INTO products (product_brand_id, category_id, sku, name, slug, description, status,
                           source_id, source_url, source_fetched_at, verification_status)
     VALUES ($1,$2,'A11Y-1',$3,$4,'A fixture row so the audit has one part page to measure.',
             'published',$5,'https://a11y.invalid/fixture','2026-12-16','unverified')
     ON CONFLICT (slug) DO NOTHING`,
    [A11Y_PART.brandId, A11Y_PART.categoryId, A11Y_PART.name, A11Y_PART.slug, A11Y_PART.sourceId],
  );
  return A11Y_PART;
}
