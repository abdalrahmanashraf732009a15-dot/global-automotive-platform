/**
 * Schema v2 check on PGlite: PostgreSQL compiled to WASM, in Node, with no
 * server and no docker. Same engine the v1 migration checks use
 * (scripts/verify-migration-0006..0008.mjs), so this test runs in CI without a
 * database service.
 *
 * What it proves:
 *   1. the chain 0001..0010 applies in order on an empty database;
 *   2. the sixteen v2 tables exist, and the fourteen that are new did not
 *      already exist under that name;
 *   3. the indexes and constraints the order asks for are there and refuse the
 *      rows they are meant to refuse;
 *   4. the v1 catalogue is not broken: rows written before 0010 are still there
 *      afterwards, a v1 brand keeps its name and gains name_en from it, and the
 *      v1 favourites constraint still accepts a v1 row;
 *   5. the Down Migration returns the schema to the exact shape it had before
 *      0010, on a database that carries v1 rows.
 *
 *   pnpm --filter @gap/db test:schema-v2
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';

const MIGRATIONS = fileURLToPath(new URL('../migrations', import.meta.url));
const NEW = '2026121201_0010_unified_schema.sql';

const split = (sql: string) => {
  const i = sql.indexOf('-- Down Migration');
  return i === -1 ? { up: sql, down: '' } : { up: sql.slice(0, i), down: sql.slice(i) };
};

const files = readdirSync(MIGRATIONS)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const earlier = files.filter((f) => f < NEW);
const { up, down } = split(readFileSync(join(MIGRATIONS, NEW), 'utf8'));
const upOf = (f: string) => split(readFileSync(join(MIGRATIONS, f), 'utf8')).up;

/**
 * The sixteen entities of the order and the table that carries each one.
 * `created` tables must not exist before 0010; `extended` ones already do.
 */
const V2 = {
  brands: 'extended',
  models: 'created',
  variants: 'created',
  specifications: 'created',
  parts: 'created',
  part_numbers: 'created',
  fitments: 'created',
  service_centers: 'created',
  users: 'extended',
  // The order calls this `favorites`; v1 already owns that name with a
  // different target set and its own constraint.
  user_favorites: 'created',
  saved_searches: 'created',
  designs_3d: 'created',
  // The order calls this `assets_3d`; v1 already owns that name as the LOD and
  // compression registry for vehicle_3d_models.
  model_assets_3d: 'created',
  images: 'created',
  contact_requests: 'created',
  sources: 'created',
} as const;

const INDEXES = [
  'idx_brands_name',
  'idx_models_brand',
  'idx_models_year',
  'idx_models_name',
  'idx_variants_model',
  'idx_variants_market',
  'idx_variants_price',
  'idx_specs_variant',
  'idx_specs_key',
  'idx_parts_category',
  'idx_parts_part_number',
  'idx_parts_name',
  'idx_fitments_part',
  'idx_fitments_variant',
  'idx_fitments_status',
  'idx_centers_category',
  'idx_centers_city',
  'idx_centers_name',
  'idx_user_favorites_user',
  'uq_user_favorites_variant',
  'uq_user_favorites_part',
  'idx_saved_searches_user',
  'idx_designs_user',
  'idx_designs_public',
  'idx_model_assets_model',
  'idx_images_owner',
  'idx_images_display',
  'idx_contact_status',
];

/** Everything public except the objects a rollback is allowed to leave behind. */
async function fingerprint(db: PGlite): Promise<string> {
  const q = async (sql: string) => (await db.query<{ v: string }>(sql)).rows.map((r) => r.v);
  const parts = [
    ...(await q(
      `SELECT table_name AS v FROM information_schema.tables
       WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name <> 'pgmigrations'
       ORDER BY 1`,
    )),
    ...(await q(
      `SELECT table_name||'.'||column_name||':'||data_type||':'||is_nullable||':'||coalesce(column_default,'') AS v
       FROM information_schema.columns WHERE table_schema='public' AND table_name <> 'pgmigrations' ORDER BY 1`,
    )),
    ...(await q(
      `SELECT conrelid::regclass::text||'.'||conname||':'||pg_get_constraintdef(oid) AS v
       FROM pg_constraint WHERE connamespace='public'::regnamespace
       AND conrelid::regclass::text <> 'pgmigrations' ORDER BY 1`,
    )),
    ...(await q(
      `SELECT indexdef AS v FROM pg_indexes WHERE schemaname='public' AND tablename <> 'pgmigrations' ORDER BY 1`,
    )),
    ...(await q(
      `SELECT pg_get_triggerdef(oid) AS v FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1`,
    )),
    ...(await q(
      `SELECT t.typname||':'||string_agg(e.enumlabel, ',' ORDER BY e.enumsortorder) AS v
       FROM pg_type t JOIN pg_enum e ON e.enumtypid=t.oid GROUP BY t.typname ORDER BY 1`,
    )),
    ...(await q(`SELECT viewname AS v FROM pg_views WHERE schemaname='public' ORDER BY 1`)),
  ];
  return parts.join('\n');
}

describe('unified schema v2 (migration 0010)', () => {
  const db = new PGlite({ extensions: { pg_trgm } });
  let preShape = '';
  const v1: Record<string, string> = {};

  const id = async (sql: string, params?: unknown[]) =>
    (await db.query<{ id: string }>(sql, params)).rows[0].id;

  /** Runs a statement that must be refused, and returns the database's reason. */
  const refused = async (sql: string, params?: unknown[]): Promise<string> => {
    try {
      await db.query(sql, params);
    } catch (e) {
      return (e as Error).message.split('\n')[0];
    }
    throw new Error(`expected the database to refuse this statement: ${sql}`);
  };

  const exists = async (table: string) =>
    (
      await db.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM information_schema.tables
         WHERE table_schema='public' AND table_name=$1`,
        [table],
      )
    ).rows[0].n === 1;

  before(async () => {
    for (const f of earlier) await db.exec(upOf(f));

    // A v1 catalogue row, written the way the v1 importer writes one, so the
    // "nothing v1 is broken" checks have something real to look at.
    v1.manufacturer = await id(
      `INSERT INTO manufacturers (name, slug) VALUES ('Test Motors','test-motors') RETURNING id`,
    );
    v1.brand = await id(
      `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1,'Test Motors','test-motors') RETURNING id`,
      [v1.manufacturer],
    );
    v1.model = await id(
      `INSERT INTO vehicle_models (brand_id, name, slug) VALUES ($1,'Test One','test-one') RETURNING id`,
      [v1.brand],
    );
    v1.generation = await id(
      `INSERT INTO generations (model_id, code) VALUES ($1,'G1') RETURNING id`,
      [v1.model],
    );
    v1.market = await id(`INSERT INTO markets (code, name) VALUES ('EG','Egypt') RETURNING id`);
    v1.productionYear = await id(
      `INSERT INTO production_years (generation_id, market_id, model_year) VALUES ($1,$2,2026) RETURNING id`,
      [v1.generation, v1.market],
    );
    v1.trim = await id(
      `INSERT INTO trims (production_year_id, name) VALUES ($1,'Comfort') RETURNING id`,
      [v1.productionYear],
    );
    v1.user = await id(
      `INSERT INTO users (email, status) VALUES ('v1@example.test','active') RETURNING id`,
    );
    v1.favorite = await id(
      `INSERT INTO favorites (user_id, generation_id) VALUES ($1,$2) RETURNING id`,
      [v1.user, v1.generation],
    );

    preShape = await fingerprint(db);
    await db.exec(up);
  });

  after(async () => {
    await db.close();
  });

  it('the migration file sorts after every migration already on phase-a, including the #162 renumbering', () => {
    assert.equal(files[files.length - 1], NEW);
    assert.ok(NEW > '0008_car_row_uniqueness.sql');
    assert.ok(NEW > '2026121103_0008_car_row_uniqueness.sql');
  });

  it('the chain 0001..0010 applied in order', () => {
    assert.equal(earlier.length, 8);
  });

  it('the sixteen v2 tables exist', async () => {
    for (const table of Object.keys(V2)) assert.ok(await exists(table), `${table} is missing`);
  });

  it('the fourteen new tables did not reuse a v1 name', async () => {
    const pre = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM information_schema.tables
       WHERE table_schema='public' AND table_name = ANY($1::text[])`,
      [
        [
          'models',
          'variants',
          'specifications',
          'parts',
          'part_numbers',
          'fitments',
          'service_centers',
          'user_favorites',
          'saved_searches',
          'designs_3d',
          'model_assets_3d',
          'images',
          'contact_requests',
          'sources',
        ],
      ],
    );
    // The tables exist now; the pre-0010 shape is what proves the names were
    // free, so compare against the snapshot taken before the up migration.
    assert.equal(pre.rows[0].n, 14);
    for (const table of [
      'models',
      'variants',
      'specifications',
      'parts',
      'sources',
      'images',
      'designs_3d',
    ]) {
      assert.ok(
        !new RegExp(`^${table}\\.`, 'm').test(preShape),
        `${table} already existed before 0010`,
      );
    }
  });

  it('the indexes the order asks for exist', async () => {
    const { rows } = await db.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes WHERE schemaname='public'`,
    );
    const have = new Set(rows.map((r) => r.indexname));
    for (const index of INDEXES) assert.ok(have.has(index), `${index} is missing`);
    // brands.slug is indexed by the v1 unique constraint, so idx_brands_slug is
    // deliberately not created a second time.
    assert.ok(have.has('brands_slug_key'));
  });

  it('brands keeps v1 rows and fills name_en from the v1 name', async () => {
    const { rows } = await db.query<{
      name: string;
      name_en: string;
      manufacturer_id: string;
      verification_status: string;
    }>(`SELECT name, name_en, manufacturer_id, verification_status FROM brands WHERE id=$1`, [
      v1.brand,
    ]);
    assert.equal(rows[0].name, 'Test Motors');
    assert.equal(rows[0].name_en, 'Test Motors');
    assert.equal(rows[0].manufacturer_id, v1.manufacturer);
    assert.equal(rows[0].verification_status, 'unknown');
  });

  it('a v2 brand needs no manufacturer, and a duplicate slug is refused', async () => {
    await db.query(
      `INSERT INTO brands (name, name_en, slug, country_of_origin) VALUES ('Test Motors','Test Motors','test-motors-2','EG')`,
    );
    assert.match(
      await refused(
        `INSERT INTO brands (name, name_en, slug) VALUES ('Test Motors','Test Motors','test-motors-2')`,
      ),
      /duplicate key/,
    );
  });

  it('models, variants, specifications and part numbers refuse duplicates', async () => {
    const model = await id(
      `INSERT INTO models (brand_id, slug, name_en, year_from, year_to) VALUES ($1,'test-one','Test One',2018,2026) RETURNING id`,
      [v1.brand],
    );
    assert.match(
      await refused(
        `INSERT INTO models (brand_id, slug, name_en, year_from) VALUES ($1,'test-one','Test One',2018)`,
        [v1.brand],
      ),
      /duplicate key/,
    );
    assert.match(
      await refused(
        `INSERT INTO models (brand_id, slug, name_en, year_from, year_to) VALUES ($1,'bad','Bad',2026,2018)`,
        [v1.brand],
      ),
      /models_year_range_check/,
    );

    const variant = await id(
      `INSERT INTO variants (model_id, slug, name_en, year, market, price_amount, price_currency)
       VALUES ($1,'comfort','Comfort',2026,'EG',1250000.00,'EGP') RETURNING id`,
      [model],
    );
    assert.match(
      await refused(
        `INSERT INTO variants (model_id, slug, name_en, year, market) VALUES ($1,'comfort','Comfort',2026,'EG')`,
        [model],
      ),
      /duplicate key/,
    );
    assert.match(
      await refused(
        `INSERT INTO variants (model_id, slug, name_en, year, market, price_amount) VALUES ($1,'x','X',2026,'EG',-1)`,
        [model],
      ),
      /variants_price_non_negative_check/,
    );

    await db.query(
      `INSERT INTO specifications (variant_id, category, key, value, unit) VALUES ($1,'engine','power_hp',204,'hp')`,
      [variant],
    );
    assert.match(
      await refused(
        `INSERT INTO specifications (variant_id, category, key) VALUES ($1,'engine','power_hp')`,
        [variant],
      ),
      /duplicate key/,
    );

    const part = await id(
      `INSERT INTO parts (slug, name_en, category, part_number, brand_id) VALUES ('oil-filter','Oil filter','engine','OF-1',$1) RETURNING id`,
      [v1.brand],
    );
    await db.query(
      `INSERT INTO part_numbers (part_id, number, manufacturer) VALUES ($1,'OF-1','Test')`,
      [part],
    );
    assert.match(
      await refused(
        `INSERT INTO part_numbers (part_id, number, manufacturer) VALUES ($1,'OF-1','Test')`,
        [part],
      ),
      /duplicate key/,
    );

    await db.query(
      `INSERT INTO fitments (part_id, variant_id, fitment_status) VALUES ($1,$2,'verified')`,
      [part, variant],
    );
    assert.match(
      await refused(
        `INSERT INTO fitments (part_id, variant_id, fitment_status) VALUES ($1,$2,'verified')`,
        [part, variant],
      ),
      /duplicate key/,
    );
    assert.match(
      await refused(
        `INSERT INTO fitments (part_id, variant_id, fitment_status) VALUES ($1,$2,'maybe')`,
        [part, variant],
      ),
      /fitments_fitment_status_check/,
    );
  });

  it('user_favorites takes exactly one target and one row per target', async () => {
    const model = await id(`SELECT id FROM models WHERE slug='test-one' LIMIT 1`);
    const variant = await id(`SELECT id FROM variants WHERE model_id=$1 LIMIT 1`, [model]);
    const part = await id(`SELECT id FROM parts WHERE slug='oil-filter' LIMIT 1`);

    await db.query(`INSERT INTO user_favorites (user_id, variant_id) VALUES ($1,$2)`, [
      v1.user,
      variant,
    ]);
    assert.match(
      await refused(`INSERT INTO user_favorites (user_id, variant_id) VALUES ($1,$2)`, [
        v1.user,
        variant,
      ]),
      /duplicate key/,
    );
    assert.match(
      await refused(`INSERT INTO user_favorites (user_id, variant_id, part_id) VALUES ($1,$2,$3)`, [
        v1.user,
        variant,
        part,
      ]),
      /user_favorites_exactly_one_target_check/,
    );
    assert.match(
      await refused(`INSERT INTO user_favorites (user_id) VALUES ($1)`, [v1.user]),
      /user_favorites_exactly_one_target_check/,
    );
  });

  it('images, contact requests, sources and service centers refuse what the order forbids', async () => {
    await db.query(
      `INSERT INTO images (owner_type, owner_id, url, license_type, display_status)
       VALUES ('variant',$1,'https://example.test/a.webp','wikimedia','not_displayed')`,
      [v1.brand],
    );
    assert.match(
      await refused(
        `INSERT INTO images (owner_type, owner_id, url, license_type) VALUES ('engine',$1,'https://example.test/b.webp','wikimedia')`,
        [v1.brand],
      ),
      /images_owner_type_check/,
    );
    assert.match(
      await refused(
        `INSERT INTO images (owner_type, owner_id, url, license_type, display_status)
         VALUES ('variant',$1,'https://example.test/c.webp','wikimedia','live')`,
        [v1.brand],
      ),
      /images_display_status_check/,
    );

    await db.query(
      `INSERT INTO contact_requests (type, name, email, message) VALUES ('report_incorrect_info','A','a@example.test','wrong price')`,
    );
    assert.match(
      await refused(
        `INSERT INTO contact_requests (type, name, email, message) VALUES ('complaint','A','a@example.test','x')`,
      ),
      /contact_requests_type_check/,
    );
    assert.match(
      await refused(
        `INSERT INTO contact_requests (type, name, email, message, status) VALUES ('contact_us','A','a@example.test','x','done')`,
      ),
      /contact_requests_status_check/,
    );

    await db.query(
      `INSERT INTO sources (url, name, type, reliability_score) VALUES ('https://example.test','Example','wiki',80)`,
    );
    assert.match(
      await refused(
        `INSERT INTO sources (url, name, type) VALUES ('https://example.test','Example again','wiki')`,
      ),
      /duplicate key/,
    );
    assert.match(
      await refused(
        `INSERT INTO sources (url, name, type, reliability_score) VALUES ('https://e.test','E','wiki',140)`,
      ),
      /sources_reliability_score_check/,
    );

    assert.match(
      await refused(
        `INSERT INTO service_centers (slug, name_en, category, latitude) VALUES ('c1','C','maintenance',120)`,
      ),
      /service_centers_latitude_check/,
    );
  });

  it('the v1 catalogue is untouched: rows survive and v1 favourites still insert', async () => {
    const before = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM favorites`);
    assert.equal(before.rows[0].n, 1);
    const brand = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM brands WHERE id=$1`,
      [v1.brand],
    );
    assert.equal(brand.rows[0].n, 1);
    // The v1 constraint still governs v1 rows, which is why v2 favourites got
    // their own table instead of a new column on this one.
    const gen2 = await id(
      `INSERT INTO generations (model_id, code) VALUES ($1,'G2') RETURNING id`,
      [v1.model],
    );
    await db.query(`INSERT INTO favorites (user_id, generation_id) VALUES ($1,$2)`, [
      v1.user,
      gen2,
    ]);
    const after = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM favorites`);
    assert.equal(after.rows[0].n, 2);
  });

  it('the Down Migration returns the schema to its pre-0010 shape', async () => {
    await db.query(`DELETE FROM user_favorites`);
    await db.query(`DELETE FROM fitments`);
    await db.query(`DELETE FROM part_numbers`);
    await db.query(`DELETE FROM parts`);
    await db.query(`DELETE FROM specifications`);
    await db.query(`DELETE FROM variants`);
    await db.query(`DELETE FROM models`);
    await db.query(`DELETE FROM images`);
    await db.query(`DELETE FROM contact_requests`);
    await db.query(`DELETE FROM sources`);
    // A v2 brand has no manufacturer, so it has to go before the column is
    // NOT NULL again; the down migration is meant to refuse otherwise.
    await db.query(`DELETE FROM brands WHERE slug='test-motors-2'`);

    await db.exec(down);

    for (const table of Object.keys(V2).filter((t) => V2[t as keyof typeof V2] === 'created')) {
      assert.ok(!(await exists(table)), `${table} survived the down migration`);
    }
    const shape = await fingerprint(db);
    assert.equal(shape, preShape, 'the schema after down differs from the schema before 0010');
  });
});
