/**
 * The one part the accessibility audit needs, and the proof that it is written
 * into a database this job made.
 *
 * `parts/[slug]` cannot be measured without a published part, and the seeded
 * catalogue publishes none. The a11y job therefore creates a scratch database for
 * itself, marks it with a value only that job knows, and this file writes exactly
 * one part into it.
 *
 * The guard runs before the first statement, and it proves identity rather than
 * inferring it:
 *   - the run must opt in with A11Y_PARTS_FIXTURE=1, which only the a11y workflow
 *     sets, so a stray import or a copied command does nothing;
 *   - the run must carry A11Y_RUN_NONCE, a value the job generated for itself;
 *   - the database name must be exactly `gap_a11y_<that nonce>`;
 *   - the host must be loopback, because a database this job created is on this
 *     machine;
 *   - the database must carry the job's marker row (`a11y_job_marker`), holding
 *     that same nonce. A project database cannot carry it, and neither can a
 *     database left over from another run.
 * Anything else throws before a single row is written. There is no fallback to any
 * other database, and no credential but the one the job already has.
 */
export interface Queryable {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** Why this connection may not be written to, or null when it may. */
export function refusal(connectionString: string, env: NodeJS.ProcessEnv): string | null {
  if (env.A11Y_PARTS_FIXTURE !== '1') {
    return 'A11Y_PARTS_FIXTURE=1 is not set: this fixture runs only from the a11y workflow';
  }
  const nonce = env.A11Y_RUN_NONCE ?? '';
  if (!/^[0-9a-zA-Z]{6,40}$/.test(nonce)) {
    return 'A11Y_RUN_NONCE is missing: without it this run cannot prove the database is its own';
  }
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    return 'DATABASE_URL is not a URL this fixture can read';
  }
  if (!LOOPBACK.has(url.hostname)) {
    return `DATABASE_URL points at ${url.hostname}, which is not a database this run created`;
  }
  const name = url.pathname.replace(/^\//, '');
  if (name !== `gap_a11y_${nonce}`) {
    return `database "${name}" is not this run's database (gap_a11y_${nonce})`;
  }
  return null;
}

export const A11Y_PART = {
  brandId: 'a11a0000-0000-4000-8000-000000000001',
  categoryId: 'a11a0000-0000-4000-8000-000000000002',
  sourceId: 'a11a0000-0000-4000-8000-000000000003',
  slug: 'a11y-fixture-part-test',
  name: 'A11Y fixture part (test)',
} as const;

/**
 * Write the fixture, or throw before writing anything. The marker is read first:
 * a database without this run's nonce in it is not this run's database.
 */
export async function seedA11yPart(
  db: Queryable,
  connectionString: string,
  env: NodeJS.ProcessEnv,
) {
  const reason = refusal(connectionString, env);
  if (reason) throw new Error(reason);
  const nonce = env.A11Y_RUN_NONCE ?? '';

  const marker = await db.query('SELECT nonce FROM a11y_job_marker');
  const found = (marker.rows[0] as { nonce?: string } | undefined)?.nonce;
  if (found !== nonce) {
    throw new Error(
      `database marker is "${found ?? 'absent'}", not this run's nonce: refusing to write`,
    );
  }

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
