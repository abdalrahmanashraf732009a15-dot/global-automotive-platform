import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, createUser, pool } from './helpers';

/**
 * The read-only parts catalogue, and the publication gate it stands on.
 *
 * Fixtures are created by this file, in the test database only, and removed in
 * afterAll. They are chosen to make the three rules visible rather than to look
 * like a catalogue: one published and unverified part, one verified but draft
 * part, one published and verified part, and a brand whose only part is a draft.
 */
describe('parts', () => {
  let app: INestApplication;
  let db: Pool;
  const ids = {
    brand: '9a000000-0000-4000-8000-000000000001',
    draftBrand: '9a000000-0000-4000-8000-000000000002',
    category: '9a000000-0000-4000-8000-000000000003',
    source: '9a000000-0000-4000-8000-000000000004',
    fixtureSource: '9a000000-0000-4000-8000-000000000005',
  };
  /* The registered source this file cites, and a source row that names itself as a
     fixture. `data_sources.url` is NOT NULL and UNIQUE (0010), so both rows carry a
     real URL rather than the constraint being relaxed for a test. */
  const ATE_SOURCE_NAME = 'NGK Spark Plug & Glow Plug Catalogue 2026-2027 (Niterra)';
  const ATE_SOURCE_URL =
    'https://www.ngkntk.com/fileadmin/general_content_all_countries/catalogues/2026/ngk_catalogue_sparkplugglowplug_2026-2027_en.pdf';
  const FIXTURE_SOURCE_NAME = 'Fixture preview catalogue';
  const FIXTURE_SOURCE_URL = 'https://fixture.test/preview-catalogue';
  const publishedUnverified = 'parts-fixture-published-unverified';
  const verifiedDraft = 'parts-fixture-verified-draft';
  const publishedVerified = 'parts-fixture-published-verified';
  const draftOnlyBrandPart = 'parts-fixture-draft-only-brand';

  /* fn_approve_verified records who approved, so it needs a real user: the foreign
     key on products.verified_by is not satisfied by a made-up id. */
  const REVIEWER_EMAIL = 'parts-spec-reviewer@j7.test';
  let reviewerId = '';

  beforeAll(async () => {
    app = await createApp();
    db = pool();
    await db.query(`DELETE FROM users WHERE email = $1`, [REVIEWER_EMAIL]);
    reviewerId = await createUser(db, REVIEWER_EMAIL, 'parts-spec-Reviewer-1');
    await db.query(
      `INSERT INTO product_brands (id, name, slug) VALUES ($1,'Fixture Brand','fixture-brand'),
              ($2,'Fixture Draft Brand','fixture-draft-brand')`,
      [ids.brand, ids.draftBrand],
    );
    // The sources come first: `product_categories.source_id` is NOT NULL (0023).
    await db.query(`INSERT INTO data_sources (id, name, url) VALUES ($1,$2,$3), ($4,$5,$6)`, [
      ids.source,
      ATE_SOURCE_NAME,
      ATE_SOURCE_URL,
      ids.fixtureSource,
      FIXTURE_SOURCE_NAME,
      FIXTURE_SOURCE_URL,
    ]);
    await db.query(
      `INSERT INTO product_categories (id, code, name, source_id, source_url, source_fetched_at)
       VALUES ($1,'fixture-brake-shoe','Fixture brake shoes',$2,$3,'2026-12-16')`,
      [ids.category, ids.source, ATE_SOURCE_URL],
    );
    await db.query(
      `INSERT INTO products (product_brand_id, category_id, sku, name, slug, description, status,
                             source_id, source_url, source_fetched_at, verification_status)
       VALUES
        ($1,$3,'FIX-1','Fixture published unverified','${publishedUnverified}','A shoe set.','published',$4,'https://example.test/parts-fixture#page=1','2026-12-16','unverified'),
        ($1,$3,'FIX-2','Fixture verified draft','${verifiedDraft}','A shoe set.','draft',$4,'https://example.test/parts-fixture#page=2','2026-12-16','unverified'),
        ($1,$3,'FIX-3','Fixture published verified','${publishedVerified}','A shoe set.','published',$4,'https://example.test/parts-fixture#page=3','2026-12-16','unverified'),
        ($2,$3,'FIX-4','Fixture draft only brand','${draftOnlyBrandPart}','A shoe set.','draft',$4,'https://example.test/parts-fixture#page=4','2026-12-16','unverified'),
        ($1,$3,'FIX-5','Fixture shoe set with a fixture source','parts-fixture-fixture-source','A shoe set.','published',$5,'https://fixture.test/preview-catalogue#page=5','2026-12-16','unverified')`,
      [ids.brand, ids.draftBrand, ids.category, ids.source, ids.fixtureSource],
    );
    /* A plain insert cannot write `verified`: vdv_require_approval refuses it and says
       "Use fn_approve_verified". So the two rows this file wants verified are approved
       the way the rest of the suite approves them, with a reviewer, a reason and a
       confidence. FIX-2 stays a draft; FIX-3 is published. */
    for (const sku of ['FIX-2', 'FIX-3']) {
      await db.query(
        `SELECT fn_approve_verified('products', id, 90, $2, 'parts.spec fixture')
           FROM products WHERE sku = $1`,
        [sku, reviewerId],
      );
    }
  });

  afterAll(async () => {
    // Order matters: products point at the category and the sources, so they go first.
    await db.query(`DELETE FROM products WHERE sku LIKE 'FIX-%'`);
    await db.query(`DELETE FROM product_categories WHERE id = $1`, [ids.category]);
    await db.query(`DELETE FROM data_sources WHERE id = ANY($1::uuid[])`, [
      [ids.source, ids.fixtureSource],
    ]);
    await db.query(`DELETE FROM users WHERE email = $1`, [REVIEWER_EMAIL]);
    await db.query(`DELETE FROM product_brands WHERE id = ANY($1::uuid[])`, [
      [ids.brand, ids.draftBrand],
    ]);
    await db.end();
    await app.close();
  });

  const get = (path: string) => request(app.getHttpServer()).get(path);

  it('shows a published part that has not been verified, and says which it is', async () => {
    const list = await get('/parts?brand=fixture-brand').expect(200);
    const skus = list.body.items.map((item: { sku: string }) => item.sku);
    expect(skus).toContain('FIX-1');
    const row = list.body.items.find((item: { sku: string }) => item.sku === 'FIX-1');
    expect(row.verificationStatus).toBe('unverified');
    expect(row.sourceName).toBe(ATE_SOURCE_NAME);
    expect(row.sourceUrl).toBeUndefined();
    expect(row.sourceFetchedAt).toBeUndefined();

    const detail = await get(`/parts/${publishedUnverified}`).expect(200);
    expect(detail.body.sku).toBe('FIX-1');
    expect(detail.body.verificationStatus).toBe('unverified');
  });

  it('does not show a verified part that is still a draft, in the list or by direct request', async () => {
    const list = await get('/parts?brand=fixture-brand').expect(200);
    expect(list.body.items.map((item: { sku: string }) => item.sku)).not.toContain('FIX-2');

    const draft = await get(`/parts/${verifiedDraft}`).expect(404);
    const missing = await get('/parts/parts-fixture-no-such-part').expect(404);
    // The same answer for both: a draft leaves no trace that it exists.
    expect(draft.body).toEqual(missing.body);
  });

  it('shows no source name for a row that names itself as a fixture', async () => {
    const list = await get('/parts?brand=fixture-brand').expect(200);
    const row = list.body.items.find((item: { sku: string }) => item.sku === 'FIX-5');
    // The part is published and listed; its source is not on the allowlist, so the
    // name is left out rather than passed through.
    expect(row.sourceName).toBeNull();
    expect(JSON.stringify(list.body)).not.toContain(FIXTURE_SOURCE_NAME);
    expect(JSON.stringify(list.body)).not.toContain('fixture.test');

    const detail = await get('/parts/parts-fixture-fixture-source').expect(200);
    expect(detail.body.sourceName).toBeNull();
    expect(JSON.stringify(detail.body)).not.toContain(FIXTURE_SOURCE_NAME);
  });

  it('does not let a filter or a count reveal a draft', async () => {
    const brands = await get('/part-brands').expect(200);
    const slugs = brands.body.map((brand: { slug: string }) => brand.slug);
    expect(slugs).toContain('fixture-brand');
    // This brand has exactly one part and it is a draft: it must not appear at all.
    expect(slugs).not.toContain('fixture-draft-brand');

    const categories = await get('/part-categories').expect(200);
    const category = categories.body.find(
      (item: { code: string }) => item.code === 'fixture-brake-drum',
    );
    // Three published parts in the category (FIX-1, FIX-3, FIX-5); the drafts are not counted.
    expect(category.parts).toBe(3);
  });

  it('answers an empty result as an empty result, not as an error', async () => {
    const empty = await get('/parts?category=no-such-category').expect(200);
    expect(empty.body.items).toEqual([]);
    expect(empty.body.total).toBe(0);
  });
});
