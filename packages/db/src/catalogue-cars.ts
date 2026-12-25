import pg from 'pg';

/**
 * The catalogue cars an image is sourced for (order 058, WP59).
 *
 * It lives beside the database package for the same reason `image-inventory.ts`
 * does: it needs the `pg` client, and a script under `scripts/` cannot resolve
 * that dependency from its own directory.
 *
 * One row per model year the catalogue holds: the make, the model, the model's
 * generation (code and production range, which is what an exact-match check needs
 * beyond the name) and the model year itself. A model with no generation row
 * still appears — the photograph then has to state the model year, because there
 * is no generation to fall back on.
 */

export type CatalogueCar = {
  make: string;
  model: string;
  slug: string;
  generationCode: string | null;
  startYear: number | null;
  endYear: number | null;
  modelYear: number | null;
  /** `vehicle_models.body_style`: what the catalogue says the car is. A
   *  photograph whose title names a different body style is refused. */
  bodyStyle: string | null;
};

const CATALOGUE_SQL = `
  SELECT DISTINCT b.name AS make, vm.name AS model, vm.slug AS slug,
         vm.body_style, g.code AS generation_code, g.start_year, g.end_year, py.model_year
    FROM brands b
    JOIN vehicle_models vm ON vm.brand_id = b.id
    LEFT JOIN generations g ON g.model_id = vm.id
    LEFT JOIN production_years py ON py.generation_id = g.id
   ORDER BY b.name, vm.name, py.model_year
`;

export async function readCatalogueCars(url: string): Promise<CatalogueCar[]> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const { rows } = await client.query<{
      make: string;
      model: string;
      slug: string;
      body_style: string | null;
      generation_code: string | null;
      start_year: number | string | null;
      end_year: number | string | null;
      model_year: number | string | null;
    }>(CATALOGUE_SQL);
    return rows.map((row) => ({
      make: row.make,
      model: row.model,
      slug: row.slug,
      bodyStyle: row.body_style,
      generationCode: row.generation_code,
      startYear: row.start_year === null ? null : Number(row.start_year),
      endYear: row.end_year === null ? null : Number(row.end_year),
      modelYear: row.model_year === null ? null : Number(row.model_year),
    }));
  } finally {
    await client.end();
  }
}
