import { slug } from '../scripts/lib/engine-identity.mjs';

/**
 * The frozen counters import-cars-pass.mjs requires of its input file,
 * computed from the fixture rows the same way the importer recomputes
 * them: a fixture without them is refused before connecting, so every
 * synthetic import file must carry counters that match its own rows.
 */
export function frozenCounters(cars) {
  const eligible = cars.filter((car) => car.catalogue_eligible === true);
  return {
    count: cars.length,
    catalogue_count: eligible.length,
    draft_count: cars.length - eligible.length,
    complete_count: eligible.filter((car) => !(Array.isArray(car.missing) && car.missing.length))
      .length,
  };
}

/**
 * Seed the manufacturer/brand/model rows an import fixture's records name.
 *
 * The importer creates manufacturers and brands on the way in, but a model is
 * lookup-only: a record whose model has no row under its brand is refused
 * (model-resolve.mjs), never created. A synthetic import therefore has to
 * plant its brands and models first, exactly as the real catalogue seed does
 * for the snapshot. Slugs come from the importer's own slug(), so the seeded
 * brand is the row its folded-identity lookup finds.
 *
 * Idempotent: every insert is ON CONFLICT DO NOTHING, so seeding the same
 * records twice, or seeding over rows an earlier import already used, adds
 * nothing. Records without a make or a model are skipped — the importer
 * refuses those itself, and this helper must not invent a row for them.
 *
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> }} client
 * @param {readonly { make?: unknown, model?: unknown }[]} records
 */
export async function seedBrandsModels(client, records) {
  const pairs = [
    ...new Map(
      records
        .filter((record) => typeof record?.make === 'string' && typeof record?.model === 'string')
        .map((record) => [`${record.make}\0${record.model}`, record]),
    ).values(),
  ];
  if (!pairs.length) return;
  for (const { make, model } of pairs) {
    if (!slug(make) || !slug(model)) {
      throw new Error(
        `seedBrandsModels: "${make}" / "${model}" has no slug identity; refusing to seed it`,
      );
    }
  }

  const makes = [...new Set(pairs.map((record) => record.make))];
  const makeSlugs = makes.map((make) => slug(make));

  await client.query(
    `INSERT INTO manufacturers (name, slug)
     SELECT * FROM unnest($1::text[], $2::text[])
     ON CONFLICT (slug) DO NOTHING`,
    [makes, makeSlugs],
  );
  const manufacturers = await client.query(
    'SELECT id, slug FROM manufacturers WHERE slug = ANY($1::text[])',
    [makeSlugs],
  );
  const manufacturerBySlug = new Map(manufacturers.rows.map((row) => [row.slug, row.id]));

  await client.query(
    `INSERT INTO brands (manufacturer_id, name, slug)
     SELECT * FROM unnest($1::uuid[], $2::text[], $3::text[])
     ON CONFLICT (slug) DO NOTHING`,
    [makeSlugs.map((makeSlug) => manufacturerBySlug.get(makeSlug)), makes, makeSlugs],
  );
  const brands = await client.query('SELECT id, slug FROM brands WHERE slug = ANY($1::text[])', [
    makeSlugs,
  ]);
  const brandBySlug = new Map(brands.rows.map((row) => [row.slug, row.id]));

  await client.query(
    `INSERT INTO vehicle_models (brand_id, name, slug)
     SELECT * FROM unnest($1::uuid[], $2::text[], $3::text[])
     ON CONFLICT (brand_id, slug) DO NOTHING`,
    [
      pairs.map((record) => brandBySlug.get(slug(record.make))),
      pairs.map((record) => record.model),
      pairs.map((record) => slug(record.model)),
    ],
  );
}
