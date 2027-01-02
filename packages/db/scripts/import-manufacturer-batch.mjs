/* Import a documented manufacturer batch into a local database.
 *
 *   DATABASE_URL=postgresql://... node packages/db/scripts/import-manufacturer-batch.mjs [batch.json]
 *   node packages/db/scripts/import-manufacturer-batch.mjs --convert-only [batch.json]
 *
 * Three steps, each the smallest documented path that already exists:
 *
 *   1. Convert. lib/manufacturer-batch.mjs turns the batch's `ready` records
 *      into catalogue rows carrying only what the manufacturer document
 *      states (source, model year, power, engine identity); everything else
 *      is null and named in `missing`. The converted file is written next to
 *      the batch (<batch>.cars-pass.json) so what will be imported can be
 *      read before it is.
 *   2. Seed the model keys. The catalogue importer answers or refuses a model
 *      lookup and never creates a model (#288), so the manufacturers, brands
 *      and vehicle_models the batch names are created explicitly here, keys
 *      only — the same act tools/ci/seed-catalogue-models.mjs performs for
 *      the committed snapshot, with the same slug rule the lookup expects.
 *      No specification, image, generation or verification state is seeded.
 *   3. Import. import-cars-pass.mjs runs over the converted file unchanged,
 *      in its own transaction, with its own report. A row with no generation
 *      is imported marked generation_status 'missing'; a row with no picture
 *      is reported as an image placeholder. Nothing is published: models,
 *      trims and configurations keep their draft/unverified defaults, and no
 *      image record is created, because vehicle_images.media_asset_id is NOT
 *      NULL and there is no real file or licence to point it at.
 *
 * Where it may write: a loopback database only. This batch has no assigned
 * market and no pictures yet, so putting it in a shared or production
 * database is a reviewer decision, not a side effect of running a script.
 * The check runs before any write and refuses anything else. --convert-only
 * writes no database at all.
 */
import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { slug } from './lib/engine-identity.mjs';
import { convertManufacturerBatch } from './lib/manufacturer-batch.mjs';
import { foldBrandAlias, isPendingModel, knownBrandKey } from './lib/pending-models.mjs';
import {
  normalizeModelIdentity,
  resolveModelLookup,
} from '../../../scripts/ingestion/model-lookup.js';

const args = process.argv.slice(2);
const unknownFlags = args.filter((arg) => arg.startsWith('--') && arg !== '--convert-only');
if (unknownFlags.length) {
  console.error(`unknown flag(s): ${unknownFlags.join(', ')} (only --convert-only is supported)`);
  process.exit(2);
}
const positional = args.filter((arg) => !arg.startsWith('--'));
if (positional.length > 1 || new Set(args).size !== args.length) {
  console.error('usage: import-manufacturer-batch.mjs [--convert-only] [batch.json]');
  process.exit(2);
}
const CONVERT_ONLY = args.includes('--convert-only');
/* Absolute, so the importer child (cwd=repo root) reads the file this run
   converted, not a same-named relative path under the root. */
const BATCH_FILE = resolve(positional[0] ?? 'data/models/manufacturer-batch-2026-12-31.json');
const CONVERTED_FILE = BATCH_FILE.replace(/\.json$/, '.cars-pass.json');
if (CONVERTED_FILE === BATCH_FILE) {
  console.error('batch file must end in .json so the converted file cannot overwrite it');
  process.exit(2);
}
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

let url = null;
if (!CONVERT_ONLY) {
  url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is required (or pass --convert-only)');
    process.exit(1);
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    console.error('REFUSED: DATABASE_URL is not a valid URL');
    process.exit(2);
  }
  const overrideParams = [
    'host',
    'hostaddr',
    'port',
    'user',
    'password',
    'dbname',
    'options',
    'service',
    'servicefile',
  ].filter((name) => parsedUrl.searchParams.has(name));
  if (overrideParams.length) {
    console.error(
      `REFUSED: DATABASE_URL carries connection override parameter(s) ${overrideParams.join(', ')}; ` +
        'this batch import writes only to the loopback database named in the URL authority.',
    );
    process.exit(2);
  }
  if (!['postgres:', 'postgresql:'].includes(parsedUrl.protocol)) {
    console.error(
      `REFUSED: DATABASE_URL protocol "${parsedUrl.protocol}" is not postgres; ` +
        'a socket: URL would write through a Unix socket, not the loopback authority checked here.',
    );
    process.exit(2);
  }
  const envOverrides = [
    'PGHOST',
    'PGHOSTADDR',
    'PGPORT',
    'PGDATABASE',
    'PGUSER',
    'PGPASSWORD',
    'PGOPTIONS',
    'PGSERVICE',
    'PGSERVICEFILE',
  ].filter((name) => process.env[name]);
  if (envOverrides.length) {
    console.error(
      `REFUSED: ${envOverrides.join(', ')} in the environment can redirect the connection ` +
        '(search_path, role, service definition) past the loopback check; unset it and retry.',
    );
    process.exit(2);
  }
  const host = parsedUrl.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    console.error(
      `REFUSED: this batch import writes only to a loopback database; got host "${host}". ` +
        'Importing it into a shared or production database is a reviewer decision.',
    );
    process.exit(2);
  }
}

const batch = JSON.parse(readFileSync(BATCH_FILE, 'utf8'));
const { file, summary } = convertManufacturerBatch(batch);
/* Never write through a planted symlink: the converted path is predictable,
   so a link there would redirect the write over any file the operator owns. */
try {
  if (lstatSync(CONVERTED_FILE).isSymbolicLink()) {
    console.error(`REFUSED: ${CONVERTED_FILE} is a symbolic link; refusing to write through it`);
    process.exit(2);
  }
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const convertedTmp = `${CONVERTED_FILE}.tmp-${process.pid}`;
writeFileSync(convertedTmp, `${JSON.stringify(file, null, 2)}\n`, { flag: 'wx' });
renameSync(convertedTmp, CONVERTED_FILE);
console.log(
  `converted ${summary.ready} ready record(s) from ${BATCH_FILE} to ${CONVERTED_FILE}; ` +
    `left unconverted: ${JSON.stringify(summary.not_converted)}`,
);
for (const car of file.cars) {
  console.log(
    `  ${car.id}: ${car.make} ${car.model}${car.trim ? ` ${car.trim}` : ''} ${car.year}, ` +
      `power ${car.power_note}, market missing, image missing, ${car.missing.length} field(s) missing`,
  );
}
if (CONVERT_ONLY) {
  console.log('convert-only: no database written');
  process.exit(0);
}

/* The held ten never seed: identity resolution against the live 595 comes
   first, even when a batch file lists one as ready. */
{
  const pending = file.cars.find((car) => isPendingModel(car.make, car.model, car.trim));
  if (pending) {
    console.error(
      `IMPORT FAILED ${pending.make} ${pending.model} is one of the ten pending ` +
        'identity resolution; held from import',
    );
    process.exit(2);
  }
}

/* Step 2: the model keys, and nothing else. One transaction; an existing
   manufacturer, brand or model is reused, never overwritten. */
const client = new pg.Client({ connectionString: url });
await client.connect();
const seeded = { manufacturers: [], brands: [], models: [] };
try {
  await client.query('BEGIN');
  const aliasesPresent = (
    await client.query("SELECT to_regclass('public.model_aliases') IS NOT NULL AS present")
  ).rows[0]?.present;
  for (const car of file.cars) {
    let brandSlug = slug(car.make);
    /* «Chevy» seeds onto the existing Chevrolet brand, never a second one;
       parent-company spellings («Chevrolet GM», «Dodge Ram») fold the same
       way the cars-pass importer folds them, or seeding creates the second
       brand the importer then refuses as a twin. */
    const brandKey = (value) =>
      knownBrandKey(value) || foldBrandAlias(normalizeModelIdentity(value));
    const wantedBrand = brandKey(car.make);
    const existingBrands = (await client.query('SELECT id, name, slug FROM brands')).rows.filter(
      (row) => brandKey(row.name) === wantedBrand || brandKey(row.slug) === wantedBrand,
    );
    if (existingBrands.length > 1) {
      throw new Error(
        `brands: "${car.make}" matches multiple folded identities; refusing to guess`,
      );
    }
    if (existingBrands[0]) {
      brandSlug = existingBrands[0].slug;
    } else {
      const existingManufacturers = (
        await client.query('SELECT id, name, slug FROM manufacturers')
      ).rows.filter(
        (row) => brandKey(row.name) === wantedBrand || brandKey(row.slug) === wantedBrand,
      );
      if (existingManufacturers.length > 1) {
        throw new Error(
          `manufacturers: "${car.make}" matches multiple folded identities; refusing to guess`,
        );
      }
      const manufacturerSlug = existingManufacturers[0]?.slug ?? brandSlug;
      if (!existingManufacturers[0]) {
        const manufacturer = await client.query(
          `INSERT INTO manufacturers (name, slug) VALUES ($1::text, $2::text)
           ON CONFLICT (slug) DO NOTHING RETURNING id`,
          [car.make, manufacturerSlug],
        );
        if (manufacturer.rows[0]) seeded.manufacturers.push(manufacturer.rows[0].id);
      }
      const brand = await client.query(
        `INSERT INTO brands (manufacturer_id, name, slug)
         SELECT id, $1::text, $2::text FROM manufacturers WHERE slug = $3::text
         ON CONFLICT (slug) DO NOTHING RETURNING id`,
        [car.make, brandSlug, manufacturerSlug],
      );
      if (brand.rows[0]) seeded.brands.push(brand.rows[0].id);
    }
    /* A name that is an active alias of a model this brand already holds is
       that model, not a new distinct one: seeding it would duplicate the
       identity the alias exists to prevent. The importer resolves the alias. */
    const aliasHit = aliasesPresent
      ? await client.query(
          `SELECT EXISTS (
         SELECT 1 FROM model_aliases a
           JOIN brands b ON b.id = a.brand_id
          WHERE b.slug = $1 AND a.status = 'active'
            AND (a.normalized_alias = normalize_model_alias($2)
                 OR normalize_model_alias(coalesce(a.alias_name_ar, ''))
                    = normalize_model_alias($2))
       ) AS present`,
          [brandSlug, car.model],
        )
      : { rows: [{ present: false }] };
    if (aliasHit.rows[0]?.present) continue;
    const brandRow = (await client.query('SELECT id FROM brands WHERE slug = $1', [brandSlug]))
      .rows[0];
    const modelRows = aliasesPresent
      ? (
          await client.query(
            `SELECT m.id, m.name,
                    COALESCE(array_agg(a.alias_name) FILTER (WHERE a.alias_name IS NOT NULL), ARRAY[]::text[])
                      || COALESCE(array_agg(a.alias_name_ar) FILTER (WHERE a.alias_name_ar IS NOT NULL), ARRAY[]::text[])
                      AS aliases
               FROM vehicle_models m
               LEFT JOIN model_aliases a
                 ON a.model_id = m.id AND a.brand_id = $1 AND a.status = 'active'
              WHERE m.brand_id = $1
              GROUP BY m.id, m.name`,
            [brandRow.id],
          )
        ).rows
      : (
          await client.query('SELECT id, name FROM vehicle_models WHERE brand_id = $1', [
            brandRow.id,
          ])
        ).rows;
    const lookup = resolveModelLookup(brandRow.id, car.model, [], modelRows, car.make);
    if (lookup.kind === 'ambiguous') {
      throw new Error(
        `vehicle_models: "${car.model}" matches multiple folded identities under ${car.make}; refusing to seed another`,
      );
    }
    if (lookup.kind === 'pending') {
      throw new Error(
        `vehicle_models: "${car.model}" resolves to a model held pending live-595 identity resolution; refusing to seed or import around the hold`,
      );
    }
    if (lookup.kind === 'found') continue;
    const inserted = await client.query(
      `INSERT INTO vehicle_models (brand_id, name, slug)
       SELECT id, $1::text, $2::text FROM brands WHERE slug = $3::text
       ON CONFLICT DO NOTHING RETURNING id`,
      [car.model, slug(car.model), brandSlug],
    );
    if (inserted.rows[0]) seeded.models.push(inserted.rows[0].id);
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
console.log(
  `seeded model keys: ${seeded.models.length} model(s) created, the rest already present`,
);

/* Step 3: the catalogue importer, unchanged, over the converted file. It
   runs from the repo root because it resolves licence records and car files
   relative to the working directory. DATABASE_URL passes through the
   environment; it is never printed here. */
const importer = spawnSync(
  process.execPath,
  ['--import', 'tsx', 'packages/db/scripts/import-cars-pass.mjs', CONVERTED_FILE],
  { cwd: REPO_ROOT, env: process.env, stdio: 'inherit' },
);
if (importer.status !== 0) {
  /* The seeding above committed in its own transaction; a refused import
     must not leave the new model keys behind to inflate the distinct-model
     count. Remove exactly the rows this run created, and only while nothing
     references them (the importer's own transaction already rolled back). */
  const cleanup = new pg.Client({ connectionString: url });
  try {
    await cleanup.connect();
    await cleanup.query('BEGIN');
    if (seeded.models.length)
      await cleanup.query(
        `DELETE FROM vehicle_models vm WHERE vm.id = ANY($1::uuid[])
           AND NOT EXISTS (SELECT 1 FROM generations g WHERE g.model_id = vm.id)`,
        [seeded.models],
      );
    if (seeded.brands.length)
      await cleanup.query(
        `DELETE FROM brands b WHERE b.id = ANY($1::uuid[])
           AND NOT EXISTS (SELECT 1 FROM vehicle_models vm WHERE vm.brand_id = b.id)`,
        [seeded.brands],
      );
    if (seeded.manufacturers.length)
      await cleanup.query(
        `DELETE FROM manufacturers m WHERE m.id = ANY($1::uuid[])
           AND NOT EXISTS (SELECT 1 FROM brands b WHERE b.manufacturer_id = m.id)`,
        [seeded.manufacturers],
      );
    await cleanup.query('COMMIT');
    console.error('removed the model keys seeded by this run; the database is as it was');
  } catch (error) {
    await cleanup.query('ROLLBACK').catch(() => {});
    console.error(`could not remove seeded model keys: ${error.message}`);
  } finally {
    await cleanup.end().catch(() => {});
  }
  console.error(`catalogue importer failed with exit code ${importer.status ?? 'unknown'}`);
  process.exit(importer.status ?? 1);
}
console.log(
  'batch import complete: rows are draft/unverified, generation and market and image ' +
    'are declared missing; nothing was published',
);
