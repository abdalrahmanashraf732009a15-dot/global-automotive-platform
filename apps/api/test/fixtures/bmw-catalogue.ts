import { Pool } from 'pg';

/**
 * The isolated run's own BMW.
 *
 * The repository's seed carries five cars and no BMW, and the exact-id tests need
 * a row the seed does not have. This fixture is applied to the throwaway test
 * database only, and it is undone when the suite finishes: one existing brand and
 * its models are renamed to BMW for the duration of the run, then put back.
 *
 * A rename is used rather than an insert because every column an importer fills
 * (a generation, a market, a production year, a trim, a configuration's nullable
 * references) is a contract this file would otherwise have to copy by hand, and a
 * second copy of that contract is a second thing to get wrong. The seed itself is
 * never touched, and nothing here runs against a database that is not the scratch
 * one the test setup created.
 */
export interface BmwFixture {
  brandId: string;
  original: { name: string; slug: string; modelName: string; modelSlug: string } | null;
  restore: () => Promise<void>;
}

export async function applyBmwFixture(db: Pool): Promise<BmwFixture> {
  const brand = await db.query<{ id: string; name: string; slug: string }>(
    'SELECT id, name, slug FROM brands ORDER BY slug LIMIT 1',
  );
  if (!brand.rows.length) throw new Error('the seeded catalogue has no brand to rename');
  const brandId = brand.rows[0].id;

  const model = await db.query<{ id: string; name: string; slug: string }>(
    'SELECT id, name, slug FROM vehicle_models WHERE brand_id = $1 ORDER BY slug LIMIT 1',
    [brandId],
  );
  if (!model.rows.length) throw new Error('the seeded brand has no model to rename');

  const original = {
    name: brand.rows[0].name,
    slug: brand.rows[0].slug,
    modelName: model.rows[0].name,
    modelSlug: model.rows[0].slug,
  };

  await db.query('UPDATE brands SET name = $2, slug = $3 WHERE id = $1', [
    brandId,
    'BMW',
    'bmw',
  ]);
  await db.query('UPDATE vehicle_models SET name = $2, slug = $3 WHERE brand_id = $1', [
    brandId,
    'BMW 3 Series',
    'bmw-3-series',
  ]);

  return {
    brandId,
    original,
    restore: async () => {
      await db.query('UPDATE brands SET name = $2, slug = $3 WHERE id = $1', [
        brandId,
        original.name,
        original.slug,
      ]);
      await db.query('UPDATE vehicle_models SET name = $2, slug = $3 WHERE brand_id = $1', [
        brandId,
        original.modelName,
        original.modelSlug,
      ]);
    },
  };
}
