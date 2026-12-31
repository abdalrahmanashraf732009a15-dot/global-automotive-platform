import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';

/**
 * A throwaway PostgreSQL that the real migration files run against, so a
 * migration test asserts what the migration does to a database rather than what
 * its text looks like. Nothing here touches a shared or production database.
 */
const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

export function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((file) => file.endsWith('.sql'))
    .sort();
}

function read(file: string): string {
  return readFileSync(join(MIGRATIONS, file), 'utf8');
}

/** The statement between `-- Up Migration` and the down marker. */
export function upSql(file: string): string {
  return read(file)
    .split('-- Down Migration')[0]
    .replace(/^-- Up Migration\s*/, '');
}

/** The statement after `-- Down Migration`. */
export function downSql(file: string): string {
  const parts = read(file).split('-- Down Migration');
  if (parts.length < 2) throw new Error(`${file} carries no Down Migration section`);
  return parts[1];
}

/** A fresh in-memory database with the chain applied, up to and including `through`. */
export async function migratedDb(through = '9999'): Promise<PGlite> {
  /* Migration 0011 creates the pg_trgm and unaccent extensions. A real
     PostgreSQL server ships them; PGlite only loads a contrib extension
     when it is named here, so without this the chain stops at 0011 with
     `extension "pg_trgm" is not available` and every test using this
     helper fails before its first assertion. */
  const db = new PGlite({ extensions: { pg_trgm, unaccent } });
  for (const file of migrationFiles()) {
    await db.exec(upSql(file));
    if (file.startsWith(through)) break;
  }
  return db;
}

/**
 * One car row with one picture: the smallest set of parents vehicle_images needs
 * (manufacturer, brand, model, generation, market, production year, media file).
 * The picture stays on its default publish status, so no licence guard applies.
 */
export const CAR_FIXTURE = `
INSERT INTO manufacturers (name, slug) VALUES ('Fixture Motors', 'fixture-motors');
INSERT INTO brands (manufacturer_id, name, slug)
  SELECT id, 'Fixture', 'fixture' FROM manufacturers WHERE slug = 'fixture-motors';
INSERT INTO vehicle_models (brand_id, name, slug)
  SELECT id, 'Fixture One', 'fixture-one' FROM brands WHERE slug = 'fixture';
INSERT INTO generations (model_id, code, start_year)
  SELECT id, 'GEN1', 2020 FROM vehicle_models WHERE slug = 'fixture-one';
INSERT INTO markets (code, name) VALUES ('EG', 'Egypt');
INSERT INTO production_years (generation_id, market_id, model_year, model_id)
  SELECT g.id, m.id, 2024, g.model_id FROM generations g, markets m
  WHERE g.code = 'GEN1' AND m.code = 'EG';
INSERT INTO media_assets (storage_key, mime_type, byte_size, checksum_sha256)
  VALUES ('images/vehicles/fixture.jpg', 'image/jpeg', 1234, repeat('a', 64));
INSERT INTO vehicle_images (production_year_id, media_asset_id, view_type)
  SELECT py.id, ma.id, 'exterior'
  FROM production_years py, media_assets ma
  WHERE ma.storage_key = 'images/vehicles/fixture.jpg';
`;
