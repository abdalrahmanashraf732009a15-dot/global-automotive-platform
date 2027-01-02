/* Imports the frozen catalogue snapshot into a database.
 *
 * The data file is the importer's input. This script is the only thing that
 * writes it into PostgreSQL; the site never reads the file at runtime.
 *
 *   DATABASE_URL=postgresql://... node --import tsx packages/db/scripts/import-cars-pass.mjs [file]
 *
 * Two rules it follows and reports on:
 *   - only rows the file marks `catalogue_eligible` are imported; drafts are not
 *     catalogue cars;
 *   - a row without a model year is imported with NULL, never a guessed year.
 *
 * Nothing is deleted, nothing is overwritten: an existing brand, model, market or
 * engine is reused, and a configuration that already exists is left alone.
 */
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { upsertTrim } from './lib/import-identity.mjs';
import {
  slug,
  shortCode,
  engineImportKey,
  legacyEngineImportKey,
  legacyEngineCodes,
  statedEngineCode,
} from './lib/engine-identity.mjs';
import { readGeneration } from './lib/generation.mjs';
import { evidenceText, isServableImageKind, licenceTypeFor } from './lib/image-kind.mjs';
import { describeLookupRefusal, lookupModel } from './lib/model-resolve.mjs';
import { mapDrivetrainCode, mapFuelType, mapSegment } from './lib/car-spec-schema.mjs';
import { evidenceUrlsArePublic, isPublicHttpsSourceUrl } from './lib/source-url.mjs';
import { foldBrandAlias, isPendingModel, knownBrandKey } from './lib/pending-models.mjs';
/* The eight governed transmission types. The normaliser is TypeScript and this file is
   not, so the importer runs through tsx (`node --import tsx`, the header's documented
   command), the same runner the ingestion tests use: tsx resolves the `.ts` import, so
   the function the tests cover is the one the import runs. No second copy of the mapping
   lives here. `--experimental-strip-types` would do the same job only from Node 22.6
   onward, and `engines` promises 22.0, so the flag is not used. */
import { normalizeTransmission } from '../../../scripts/ingestion/normalize-transmission.ts';
import { normalizeModelIdentity } from '../../../scripts/ingestion/model-lookup.js';

const args = process.argv.slice(2);
const unknownFlags = args.filter(
  (arg) => arg.startsWith('--') && arg !== '--require-source-generation',
);
const positional = args.filter((arg) => !arg.startsWith('--'));
if (unknownFlags.length || positional.length > 1 || new Set(args).size !== args.length) {
  console.error(
    'usage: import-cars-pass.mjs [--require-source-generation] [file.json] ' +
      '(unknown, duplicate or extra arguments are refused, never ignored)',
  );
  process.exit(2);
}
const FILE = positional[0] ?? 'apps/web/src/data/cars-pass.json';
/* The strict path: a row with no source generation refuses the import instead of being
   marked incomplete. Off by default (META-008 BR03), because the catalogue's rows are
   sourced for everything except their generation today, and a run that refuses every row
   imports nothing at all. */
const STRICT_GENERATION = args.includes('--require-source-generation');
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const data = JSON.parse(readFileSync(FILE, 'utf8'));
if (!Array.isArray(data.cars)) {
  console.error('IMPORT FAILED input file has no cars array');
  process.exit(1);
}
/* The frozen counters are part of the file's claim about itself: a truncated
   file announcing 3063 while carrying one eligible record must refuse
   before connecting, not import successfully under a false count. The
   counters are required, not optional: a file whose counters were cut off
   has not made the claim at all and imports nothing. */
{
  const eligible = data.cars.filter((c) => c.catalogue_eligible === true).length;
  const expected = {
    count: data.cars.length,
    catalogue_count: eligible,
    draft_count: data.cars.length - eligible,
    /* Complete = eligible with nothing declared missing; a file claiming
       999 complete over one eligible record refuses like any other
       frozen counter. */
    complete_count: data.cars.filter(
      (c) => c.catalogue_eligible === true && !(Array.isArray(c.missing) && c.missing.length),
    ).length,
  };
  for (const [field, value] of Object.entries(expected)) {
    if (data[field] !== value) {
      console.error(
        `IMPORT FAILED frozen counter ${field} is ${data[field]} but the file carries ${value}`,
      );
      process.exit(1);
    }
  }
  /* Every cited source is stored in data_sources/asset_licenses: a signed
     or private URL must never reach the database through this path either. */
  for (const car of data.cars) {
    for (const field of ['sources', 'evidence']) {
      const value = car[field];
      if (value != null && (typeof value !== 'object' || Array.isArray(value))) {
        console.error(`IMPORT FAILED record ${car.id} ${field} is not an object`);
        process.exit(1);
      }
    }
    /* Every stored text field is scanned, not only sources/evidence: a
       signed URL inside engine.name or trim would be stored verbatim. */
    if (!evidenceUrlsArePublic(JSON.stringify(car))) {
      console.error(`IMPORT FAILED record ${car.id} carries a non-public URL in a stored field`);
      process.exit(1);
    }
    for (const [field, value] of Object.entries(car.sources ?? {})) {
      if (value != null && !isPublicHttpsSourceUrl(value)) {
        console.error(
          `IMPORT FAILED record ${car.id} source ${field} is not a public https document`,
        );
        process.exit(1);
      }
    }
    for (const value of Object.values(car.evidence ?? {})) {
      /* An evidence value is either a quote string or a {quote, source, url}
         object — both shapes are in the snapshot. The gate scans text, so an
         object is scanned as its JSON, the same scan the whole record gets
         above; passing the object itself made the gate refuse every such
         record whatever URL it carried. Anything else is not an evidence
         shape this importer understands, so it refuses. */
      const text =
        typeof value === 'string'
          ? value
          : value !== null && typeof value === 'object' && !Array.isArray(value)
            ? JSON.stringify(value)
            : null;
      if (text === null || !evidenceUrlsArePublic(text)) {
        console.error(`IMPORT FAILED record ${car.id} evidence carries a non-public URL`);
        process.exit(1);
      }
    }
  }
}
const rows = data.cars.filter((c) => c.catalogue_eligible === true);
/* Manufacturer-batch records carry no assigned market (`market: 'missing'`
   is a declared absence, not a market) and their import is a loopback-only
   reviewer gate. That gate must live in this importer, not only in the
   batch wrapper: running the converted file directly against a shared or
   production database would import held records and seed a market named
   "missing". */
{
  /* The held ten never import, whichever file carries them. */
  const pending = rows.find((c) => {
    if (isPendingModel(c.make, c.model, c.trim)) return true;
    /* Identity fields beside make/model carry the held name too: a
       Chevrolet Lacetti aliasing «Optra» (or nameAr «أوبترا», slug
       «optra») is the held model arriving by its other name, exactly
       as the candidate pool already holds it. Alternate brand fields
       pair with the model the same way: {make:'Toyota',
       brandSlug:'chevrolet', model:'Optra'} must not shadow the held
       pairing behind the make the write path happens to use. */
    const altBrands = [
      c.brand,
      c.brandSlug,
      c.brand_slug,
      c.brandName,
      c.brand_name,
      c.brandAr,
      c.brand_ar,
      c.makeSlug,
      c.make_slug,
      c.manufacturer,
      c.manufacturerSlug,
      c.manufacturer_slug,
      c.marque,
    ].filter((value) => value != null && String(value).trim() !== '');
    const identityValues = [
      c.nameAr,
      c.name_ar,
      c.slug,
      c.modelSlug,
      c.model_slug,
      c.modelAr,
      c.model_ar,
      c.alias,
      c.alsoKnownAs,
      c.also_known_as,
      c.formerName,
      c.former_name,
      c.marketName,
      c.market_name,
      c.nameEn,
      c.name_en,
    ].filter((value) => value != null && String(value).trim() !== '');
    if (
      [c.model, ...identityValues].some((value) =>
        [c.make, ...altBrands].some((brand) => isPendingModel(brand, value, c.trim)),
      )
    )
      return true;
    if (c.aliases != null && !Array.isArray(c.aliases)) return true;
    for (const alias of Array.isArray(c.aliases) ? c.aliases : []) {
      if (
        typeof alias !== 'string' &&
        !(alias && typeof alias === 'object' && !Array.isArray(alias))
      )
        return true;
      if (typeof alias === 'string') {
        if (isPendingModel(c.make, alias, c.trim)) return true;
      } else if (alias && typeof alias === 'object' && !Array.isArray(alias)) {
        /* Every alias-brand spelling is checked: brand:'Toyota' must not
           shadow brandSlug:'chevrolet' carrying the held Optra. */
        const aliasBrands = [
          alias.brand,
          alias.brandSlug,
          alias.brand_slug,
          alias.brandName,
          alias.brand_name,
          alias.brandAr,
          alias.brand_ar,
          alias.make,
          alias.makeSlug,
          alias.make_slug,
          alias.manufacturer,
          alias.manufacturerSlug,
          alias.manufacturer_slug,
          alias.marque,
        ].filter((value) => value != null && String(value).trim() !== '');
        const values = [
          alias.name,
          alias.nameAr,
          alias.name_ar,
          alias.alias_name,
          alias.alias_name_ar,
          alias.slug,
          alias.alias_slug,
          alias.model,
          alias.modelName,
          alias.model_name,
          alias.modelAr,
          alias.model_ar,
          alias.alias,
          alias.alsoKnownAs,
          alias.also_known_as,
          alias.formerName,
          alias.former_name,
          alias.marketName,
          alias.market_name,
          alias.nameEn,
          alias.name_en,
        ].filter((value) => value != null && String(value).trim() !== '');
        if (
          values.some((value) =>
            (aliasBrands.length ? aliasBrands : [c.make]).some((aliasBrand) =>
              isPendingModel(aliasBrand, value, c.trim),
            ),
          )
        )
          return true;
      }
    }
    return false;
  });
  if (pending) {
    console.error(
      `IMPORT FAILED record ${pending.id} is ${pending.make} ${pending.model}, ` +
        'one of the ten pending identity resolution; held from import',
    );
    process.exit(2);
  }
  /* Batch likeness is not one literal prefix: a converted file that lost
     generated_from still declares itself in its notes and its missing
     list, and a record declaring market missing while naming a market is
     the same contradiction either way. */
  const manufacturerBatch =
    (typeof data.generated_from === 'string' && /manufacturer batch/i.test(data.generated_from)) ||
    rows.some(
      (c) =>
        (typeof c.notes === 'string' && /manufacturer batch/i.test(c.notes)) ||
        (Array.isArray(c.missing) && c.missing.includes('market')),
    );
  const placeholderMarkets = new Set([
    'missing',
    'unknown',
    'n/a',
    'na',
    'none',
    'tbd',
    'tba',
    'pending',
    'unassigned',
    'unspecified',
    'undetermined',
    'notstated',
    'notassigned',
  ]);
  const badMarket = rows.find((c) => typeof c.market !== 'string' || !c.market.trim());
  if (badMarket) {
    console.error(`IMPORT FAILED record ${badMarket.id} states no market`);
    process.exit(2);
  }
  const isPlaceholderMarket = (market) => {
    const tokens = market
      .trim()
      .toLowerCase()
      .replace(/[^a-z]+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);
    return (
      tokens.length === 0 ||
      placeholderMarkets.has(tokens.join('')) ||
      tokens.some((token) => placeholderMarkets.has(token)) ||
      placeholderMarkets.has(
        market
          .trim()
          .toLowerCase()
          .replace(/[.!]+$/, ''),
      )
    );
  };
  const missingMarket = rows.some((c) => isPlaceholderMarket(c.market));
  if (manufacturerBatch || missingMarket) {
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      console.error('IMPORT FAILED DATABASE_URL is not a parseable URL');
      process.exit(2);
    }
    const overrides = [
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
    if (
      !['postgres:', 'postgresql:'].includes(parsedUrl.protocol) ||
      overrides.length ||
      envOverrides.length ||
      !['127.0.0.1', 'localhost', '::1'].includes(
        parsedUrl.hostname.toLowerCase().replace(/^\[|\]$/g, ''),
      )
    ) {
      console.error(
        'IMPORT FAILED manufacturer-batch / market-missing records import only into a ' +
          'loopback database named in the URL authority, with no libpq override; ' +
          'importing them into a shared or production database is a reviewer decision',
      );
      process.exit(2);
    }
  }
}
{
  const seenIds = new Set();
  for (const row of rows) {
    if (typeof row.id !== 'string' || !row.id.trim()) {
      console.error('IMPORT FAILED eligible record has a blank or non-string id');
      process.exit(1);
    }
    if (seenIds.has(row.id)) {
      console.error(`IMPORT FAILED duplicate eligible record id: ${row.id}`);
      process.exit(1);
    }
    seenIds.add(row.id);
  }
}
/* The catalogue this importer writes. It is half the record identity (0045) and half the
   engine identity (0051), which is why it is declared before either is used. */
const SOURCE_SYSTEM = 'cars-pass';
/* Canonical-value gate (0064 decision 6): a source word outside the written
   map is not stored in a canonical column and not guessed; it is listed
   here with its raw text for a reviewer decision. */
const canonicalRefused = [];

/* 0007 made the model year nullable, so a record without one is imported with
   NULL instead of being dropped: an absent year is a lawful state. */
const withoutYear = rows.filter((c) => typeof c.year !== 'number');

const client = new pg.Client({ connectionString: url });
await client.connect();

/* Two runs at once would read each other's uncommitted work as absent and both try to
   write the same rows. The lock is taken on this connection and held for the whole run;
   `releaseImportLock` runs on every exit path, and the server drops it anyway if the
   process dies mid-run. */
const IMPORT_LOCK = 'cars-pass-import';
let lockHeld = false;
let connectionOpen = true;
const releaseImportLock = async () => {
  if (!lockHeld || !connectionOpen) return;
  lockHeld = false;
  await client.query('SELECT pg_advisory_unlock(hashtext($1))', [IMPORT_LOCK]);
};
/* Every exit path, including the ones that are not a clean COMMIT or ROLLBACK: a throw in
   BEGIN, in COMMIT, or anywhere in between reaches the process handlers below, which undo
   what they can, release the lock, close the connection and exit non-zero. Without them the
   only unlocked exits were the two ordinary ones. */
const shutdown = async (error) => {
  if (error) console.error('IMPORT FAILED', error?.message ?? error);
  try {
    if (connectionOpen) await client.query('ROLLBACK');
  } catch {
    /* the transaction is already gone; the lock is what matters */
  }
  try {
    await releaseImportLock();
  } catch {
    /* closing the connection releases it anyway */
  }
  try {
    if (connectionOpen) {
      connectionOpen = false;
      await client.end();
    }
  } catch {
    /* nothing left to close */
  }
};
process.on('uncaughtException', (error) => {
  shutdown(error).finally(() => process.exit(1));
});
process.on('unhandledRejection', (error) => {
  shutdown(error).finally(() => process.exit(1));
});
await client.query('SELECT pg_advisory_lock(hashtext($1))', [IMPORT_LOCK]);
lockHeld = true;

/* One transaction for the whole run (import fix §7): a record the database refuses
   rolls the run back instead of leaving half a catalogue behind. The image staging
   below uses a savepoint inside it, never its own BEGIN. */
await client.query('BEGIN');

const id = async (sql, params) => (await client.query(sql, params)).rows[0].id;

/* «Chevy»/«VW»/«Mercedes» (and a known Arabic spelling) are the brand
   already stored as Chevrolet/Volkswagen/Mercedes-Benz, the same fold
   every other gate applies; without it this importer created a second
   brand row and the model lookup under it failed the whole run. */
const brandIdentityKey = (value) =>
  knownBrandKey(value) || foldBrandAlias(normalizeModelIdentity(value));
async function foldedIdentityRow(table, name) {
  const wanted = brandIdentityKey(name);
  const rows = (await client.query(`SELECT id, name, slug FROM ${table}`)).rows.filter(
    (row) => brandIdentityKey(row.name) === wanted || brandIdentityKey(row.slug) === wanted,
  );
  if (rows.length > 1) {
    throw new Error(`${table}: "${name}" matches multiple folded identities; refusing to guess`);
  }
  return rows[0] ?? null;
}
/* A slug conflict is not identity: two Arabic names both slugify to ''
   and two long names can share the 60-char cut, so the row a conflict
   returns must fold to the name asked for or the run refuses. */
async function slugIdentityRow(table, name, insertSql, params) {
  const s = slug(name);
  if (!s) {
    throw new Error(`${table}: "${name}" has no slug identity; refusing to merge it by empty slug`);
  }
  const { rows } = await client.query(insertSql, params);
  const row = rows[0];
  if (!row) throw new Error(`${table}: insert for "${name}" returned no row`);
  if (
    brandIdentityKey(row.name) !== brandIdentityKey(name) &&
    brandIdentityKey(row.slug) !== brandIdentityKey(name)
  ) {
    throw new Error(
      `${table}: slug ${s} already belongs to "${row.name}", not "${name}"; refusing to merge identities`,
    );
  }
  return row.id;
}
async function manufacturer(name) {
  const existing = await foldedIdentityRow('manufacturers', name);
  if (existing) return existing.id;
  return slugIdentityRow(
    'manufacturers',
    name,
    `WITH ins AS (
       INSERT INTO manufacturers (name, slug) VALUES ($1, $2)
       ON CONFLICT (slug) DO NOTHING RETURNING id, name, slug)
     SELECT id, name, slug FROM ins
     UNION ALL SELECT id, name, slug FROM manufacturers WHERE slug = $2 LIMIT 1`,
    [name, slug(name)],
  );
}
async function brand(name, manufacturerId) {
  const existing = await foldedIdentityRow('brands', name);
  if (existing) return existing.id;
  return slugIdentityRow(
    'brands',
    name,
    `WITH ins AS (
       INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1, $2, $3)
       ON CONFLICT (slug) DO NOTHING RETURNING id, name, slug)
     SELECT id, name, slug FROM ins
     UNION ALL SELECT id, name, slug FROM brands WHERE slug = $3 LIMIT 1`,
    [manufacturerId, name, slug(name)],
  );
}
async function model(brandId, name, segment, brandName) {
  /* A model slug is unique inside its brand, not across the catalogue (0046): Renault
     and Dacia both sell a Duster, Seat and Cupra both a Leon. The decision comes from the
     same module the NHTSA ingestion path uses, so the two cannot drift: found only inside
     this brand, and a miss or an ambiguity is a refusal. The lookup writes nothing; this
     importer creates no model on the way to finding out that it does not hold one. */
  const lookup = await lookupModel(client, brandId, name, [], brandName);
  if (lookup.kind !== 'found') {
    throw new Error(describeLookupRefusal(lookup));
  }
  /* A model that was already there keeps the segment it has; one that never had
     one takes the record's own classification, which is the only place the
     catalogue ever carried it (0041). */
  if (segment) {
    const canonicalSegment = mapSegment(segment);
    if (canonicalSegment) {
      await client.query(
        'UPDATE vehicle_models SET segment = $2 WHERE id = $1 AND segment IS NULL',
        [lookup.modelId, canonicalSegment],
      );
    } else {
      canonicalRefused.push({ record: name, field: 'segment', raw: segment });
    }
  }
  return lookup.modelId;
} /* `written` comes from lib/generation.mjs and only from there: the code, the years and
   the page they were read from are the source's, and this importer builds no code of its
   own. An existing row is left as it is — nothing here overwrites a generation that is
   already recorded. */
async function generation(modelId, written) {
  /* start_year is nullable since 0007: a record without a year passes null. */
  /* Generation code case is spelling: «Gen1» and «gen1» are one generation;
     two folded rows refuse rather than guess. */
  const existing = await client.query(
    'SELECT id FROM generations WHERE model_id = $1 AND lower(code) = lower($2)',
    [modelId, written.code],
  );
  if (existing.rows.length > 1) {
    throw new Error(
      `generations: code "${written.code}" matches multiple folded rows; refusing to guess`,
    );
  }
  if (existing.rows[0]) return existing.rows[0].id;
  return id(
    `INSERT INTO generations (model_id, code, name, start_year, end_year, source_url, retrieved_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [
      modelId,
      written.code,
      trunc(written.name, 120),
      written.startYear,
      written.endYear,
      written.sourceUrl,
      written.retrievedAt,
    ],
  );
}
async function market(rawCode, name) {
  /* Market code case is spelling: «EG» and «eg» are one market, stored in
     the canonical upper form; two folded rows refuse rather than guess. */
  const code = String(rawCode ?? '')
    .trim()
    .toUpperCase();
  const existing = await client.query('SELECT id FROM markets WHERE upper(code) = $1', [code]);
  if (existing.rows.length > 1) {
    throw new Error(`markets: code "${code}" matches multiple folded rows; refusing to guess`);
  }
  if (existing.rows[0]) return existing.rows[0].id;
  return id('INSERT INTO markets (code, name) VALUES ($1, $2) RETURNING id', [code, name]);
}
/* `is_facelift` is a column of production_years (0001 baseline), so the source's facelift
   flag is written where the schema already expects it. A row that brought no generation
   of its own writes false, which is the column's own default and the only thing this
   importer can honestly say about it.

   The row carries its own `model_id` and its `generation_status` (0053): a row whose
   source states no generation is imported with `generation_id` NULL and the status
   `missing`, so it stays in the catalogue and says what it lacks. */
async function productionYear(generationId, modelId, marketId, year, facelift, generationStatus) {
  const existing = await client.query(
    'SELECT id FROM production_years WHERE generation_id IS NOT DISTINCT FROM $1 AND model_id = $2 AND market_id = $3 AND model_year IS NOT DISTINCT FROM $4 LIMIT 1',
    [generationId, modelId, marketId, year],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  return id(
    `INSERT INTO production_years
       (generation_id, model_id, market_id, model_year, is_facelift, generation_status)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [generationId, modelId, marketId, year, facelift === true, generationStatus],
  );
}
/* shortCode and slug live in ./lib/engine-identity.mjs: the pre-0051 engine code this
   importer has to recognise is built out of them, and one definition is what keeps the two
   from drifting apart. */

/* engine_configurations.power_hp is numeric(6,1) and several text columns are
   narrower than the source strings, so values are cut to the column width. */
const trunc = (v, max) => {
  if (v == null) return null;
  const text = String(v);
  if (text.length <= max) return text;
  /* Cut at a word boundary: a column width is a storage limit, not permission to
     print half a word ("automatic transmissio"). Nothing is added, only cut. */
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return (space > 10 ? cut.slice(0, space) : cut).replace(/[\s,;-]+$/, '');
};

/* The engine row, or null when the record states nothing about one. A row is
   written only when the record carries at least one engine field; power and torque
   live on the configuration below and are real figures, so a record with power but
   no engine identity still gets a row to hold them, with a NULL name. What it never
   gets is a name or a code this file made up (0047, 0051). */
function statesEngine(r) {
  const e = r.engine ?? {};
  return Boolean(
    e.name ||
    e.code ||
    e.layout ||
    e.cylinders ||
    e.displacement_cc ||
    r.fuel_type_canonical ||
    r.fuel_type ||
    e.fuel_type ||
    r.power_hp != null ||
    r.power_kw != null ||
    r.torque_nm != null,
  );
}
/* The engine row for a record, found by the catalogue's own identity (0051) and never by
   the engine's shape.

   Three paths, in order, and each one is the whole of what it claims:

   1. a row an earlier import wrote — it carries no import key, because the column arrived
      with 0051, and its `engine_code` is the code this file fabricated then. It is adopted
      only when the stored code is exactly the string this record's identity produced
      before 0051; that match is proof the row is this record's own. Two keyless rows
      carrying it are refused rather than merged: which of them is this record's is a data
      decision;
   2. a row this catalogue already wrote — one statement, so two writers cannot both find
      nothing and both insert. The second waits on the unique index and updates the row the
      first wrote, which is the no-op that makes RETURNING hand back the existing id;
   3. no row — insert one. `engine_code` is whatever the record states, and NULL when it
      states nothing: this snapshot states no factory code on any of its records. */
async function engine(r) {
  if (!statesEngine(r)) return null;
  const key = engineImportKey(r, SOURCE_SYSTEM);
  const stated = {
    engine_code: statedEngineCode(r),
    name: r.engine?.name?.trim() ? r.engine.name : null,
    layout: trunc(r.engine?.layout ?? null, 30),
    cylinders: r.engine?.cylinders ?? null,
    displacement_cc: r.engine?.displacement_cc ?? null,
    fuel_type: (() => {
      const rawFuel = r.fuel_type_canonical ?? r.fuel_type ?? r.engine?.fuel_type ?? null;
      const canonicalFuel = rawFuel == null ? null : mapFuelType(rawFuel);
      if (rawFuel != null && canonicalFuel == null) {
        canonicalRefused.push({ record: r.id, field: 'fuel_type', raw: rawFuel });
      }
      return canonicalFuel;
    })(),
  };
  /* Legacy keyless rows and keyed rows are one identity pool: adopting the
     legacy row first used to leave a second keyed row for the same engine
     and skip the stated-facts check entirely. */
  const legacyCodes = legacyEngineCodes(r);
  const legacyKey = legacyEngineImportKey(r, SOURCE_SYSTEM);
  const existing = await client.query(
    `SELECT id, import_key, engine_code, name, layout, cylinders, displacement_cc, fuel_type
       FROM engines
      WHERE import_key = ANY($1::text[])
         OR (import_key IS NULL AND engine_code = ANY($2::text[]))
      ORDER BY import_key = $3 DESC`,
    [[key, legacyKey], legacyCodes, key],
  );
  if (existing.rows.length > 1) {
    throw new Error(
      `engines: ${existing.rows.length} rows carry the folded/legacy identity for record ${r.id}; ` +
        "choosing one is not the importer's decision",
    );
  }
  if (existing.rows[0]) {
    const row = existing.rows[0];
    const fabricated = row.import_key == null && legacyCodes.includes(row.engine_code);
    for (const [field, value] of Object.entries(stated)) {
      if (field === 'engine_code' && fabricated) continue;
      const foldFact = (v) => String(v).trim().toLowerCase().replace(/\s+/g, ' ');
      const differs =
        field === 'name' || field === 'layout'
          ? foldFact(row[field]) !== foldFact(value)
          : String(row[field]) !== String(value);
      if (value != null && row[field] != null && differs) {
        throw new Error(
          `engine identity conflict for record ${r.id}: ${field} states ${value} ` +
            `but the engine row for this import key holds ${row[field]}`,
        );
      }
    }
    await client.query(
      `UPDATE engines SET
         import_key = $8,
         engine_code = $2, name = COALESCE(name, $3),
         layout = COALESCE(layout, $4), cylinders = COALESCE(cylinders, $5),
         displacement_cc = COALESCE(displacement_cc, $6),
         fuel_type = COALESCE(fuel_type, $7)
       WHERE id = $1`,
      [
        row.id,
        stated.engine_code ?? (fabricated ? null : row.engine_code),
        stated.name,
        stated.layout,
        stated.cylinders,
        stated.displacement_cc,
        stated.fuel_type,
        key,
      ],
    );
    if (fabricated) {
      enginesAdopted.push({ record: r.id, engine: row.id, cleared_code: row.engine_code });
    }
    return row.id;
  }
  const row = await client.query(
    `INSERT INTO engines (import_key, engine_code, name, layout, cylinders, displacement_cc, fuel_type)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (import_key) DO UPDATE SET import_key = EXCLUDED.import_key
     RETURNING id`,
    [
      key,
      stated.engine_code,
      stated.name,
      stated.layout,
      stated.cylinders,
      stated.displacement_cc,
      stated.fuel_type,
    ],
  );
  return row.rows[0].id;
}
/* Power in the unit the maker printed. A kW-only record carries power_kw and a
   NULL power_hp (the gate stores kW as power_kw/power_unit and mirrors hp for
   display only). Configuration identity is exact on hp/kW/torque, stated or
   unstated: a different or unstated figure is a different configuration. */
async function engineConfig(engineId, r) {
  if (engineId == null) return null;
  /* Strict identity: an unstated torque/kW is not a wildcard. A record
     stating no torque must not inherit a configuration whose torque is 200,
     and a record stating one must not fill it into another record's row. */
  const existing = await client.query(
    `SELECT id FROM engine_configurations
      WHERE engine_id = $1
        AND power_hp IS NOT DISTINCT FROM $2
        AND power_kw IS NOT DISTINCT FROM $3
        AND torque_nm IS NOT DISTINCT FROM $4
      LIMIT 1`,
    [engineId, r.power_hp ?? null, r.power_kw ?? null, r.torque_nm ?? null],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  return id(
    `INSERT INTO engine_configurations (engine_id, power_hp, power_kw, torque_nm)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [engineId, r.power_hp ?? null, r.power_kw ?? null, r.torque_nm ?? null],
  );
}
/* No row when the record states none (0047). The old version wrote a transmission
   with code `unknown-50d8b4` and type `unknown`, and a drivetrain with code
   `unk-50d8b4` and name `Unknown`, which then appeared in the filter as if they
   were kinds of gearbox. NULL says the same thing without pretending.

   `type` is the governed value `normalizeTransmission` reads out of the stated text,
   never the text itself: the column is NOT NULL, so a value the normaliser cannot
   recognise writes its documented `unknown`, and the raw text stays in `name` exactly
   as the record states it. Truncating free text into `type` is what put 147 spellings
   of eight gearboxes into a column a filter reads. */
async function transmission(r) {
  const stated = typeof r.transmission === 'string' ? r.transmission.trim() : '';
  /* A declared absence is NULL, never a row named «missing». */
  if (!stated || /^(missing|unknown|n\/?a|none|tbd|tba|pending|unassigned)$/i.test(stated))
    return null;
  /* Case/whitespace are spelling, not identity: «Automatic» and
     «automatic» are one gearbox. Lookup also accepts the literal-spelling
     code an earlier import wrote, and refuses if both exist. */
  const folded = stated.toLowerCase().replace(/\s+/g, ' ');
  const code = shortCode(folded, 30);
  const existing = await client.query(
    'SELECT id FROM transmissions WHERE code = ANY($1::text[]) ORDER BY code = $2 DESC',
    [[...new Set([code, shortCode(stated, 30)])], code],
  );
  if (existing.rows.length > 1) {
    throw new Error(
      'transmissions: folded and legacy codes for "' + stated + '" are two rows; refusing to guess',
    );
  }
  const type = normalizeTransmission(stated).type;
  const transmissionCode = ['manual', 'automatic', 'cvt', 'dct', 'amt', 'single_speed'].includes(
    type,
  )
    ? type
    : null;
  if (existing.rows[0]) {
    if (transmissionCode) {
      await client.query(
        'UPDATE transmissions SET transmission_code = COALESCE(transmission_code, $2) WHERE id = $1',
        [existing.rows[0].id, transmissionCode],
      );
    }
    return existing.rows[0].id;
  }
  return id(
    'INSERT INTO transmissions (code, type, name, transmission_code) VALUES ($1, $2, $3, $4) RETURNING id',
    [code, type, stated, transmissionCode],
  );
}
async function drivetrain(r) {
  const stated = typeof r.drivetrain === 'string' ? r.drivetrain.trim() : '';
  /* A declared absence is NULL, never a row named «missing». */
  if (!stated || /^(missing|unknown|n\/?a|none|tbd|tba|pending|unassigned)$/i.test(stated))
    return null;
  /* Same folding as transmission: «FWD» and «fwd» are one drivetrain, the
     legacy literal-spelling code is adopted, both rows together refuse. */
  const folded = stated.toLowerCase().replace(/\s+/g, ' ');
  const code = shortCode(folded, 10);
  const existing = await client.query(
    'SELECT id FROM drivetrains WHERE code = ANY($1::text[]) ORDER BY code = $2 DESC',
    [[...new Set([code, shortCode(stated, 10)])], code],
  );
  if (existing.rows.length > 1) {
    throw new Error(
      'drivetrains: folded and legacy codes for "' + stated + '" are two rows; refusing to guess',
    );
  }
  const drivetrainCode = mapDrivetrainCode(stated);
  if (existing.rows[0]) {
    if (drivetrainCode) {
      await client.query(
        'UPDATE drivetrains SET drivetrain_code = COALESCE(drivetrain_code, $2) WHERE id = $1',
        [existing.rows[0].id, drivetrainCode],
      );
    }
    return existing.rows[0].id;
  }
  return id(
    'INSERT INTO drivetrains (code, name, drivetrain_code) VALUES ($1, $2, $3) RETURNING id',
    [code, stated, drivetrainCode],
  );
}

/* The figures 0041 restores: the three the snapshot printed and the import used
   to drop. The row that holds them names the document they came from, and the
   document's own line about each figure goes in the source's notes, so a number
   can be checked without opening the file. */
const FIGURE_FIELDS = ['top_speed_kmh', 'seats', 'doors'];

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url.slice(0, 200);
  }
}

/* One data source per cited document, with the licence reading the project
   requires of every source (order 010 §0.6: a source names a licence or a
   recorded proprietary source). Nothing here grants reuse: the row records that
   only the printed number is stored. */
async function figureSource(r) {
  const field = FIGURE_FIELDS.find((f) => r[f] != null && r.sources?.[f]);
  if (!field) return null;
  const url = String(r.sources[field]);
  /* Half a provenance URL stored as the cited document is worse than a
     refusal: the column holds 500 chars, so a longer source refuses. */
  if (url.length > 500)
    throw new Error(`import: source URL for ${field} exceeds 500 chars and would be truncated`);
  const existing = await client.query('SELECT id FROM data_sources WHERE url = $1 LIMIT 1', [url]);
  if (existing.rows[0]) return existing.rows[0].id;
  const quotes = FIGURE_FIELDS.filter((f) => r[f] != null && r.sources?.[f] === r.sources[field])
    .map((f) => `${f}: ${r.evidence?.[f] ?? r[f]}`)
    .join('; ');
  const licence = await id(
    `INSERT INTO asset_licenses
       (license_type, source_url, source_name, commercial_use_allowed, modification_allowed,
        attribution_required, redistribution_allowed, verification_status, notes)
     VALUES ('proprietary-source', $1, $2, false, false, false, false, 'unverified', $3) RETURNING id`,
    [
      url,
      hostOf(url),
      'Manufacturer document cited for a catalogue figure. Only the printed number is stored; no text, image or logo is reused.',
    ],
  );
  return id(
    `INSERT INTO data_sources (name, url, retrieved_at, notes, license_id)
     VALUES ($1, $2, NULL, $3, $4) RETURNING id`,
    [
      hostOf(url),
      url,
      `proprietary-source. The snapshot records the page and its line, not a fetch date. Evidence: ${quotes}`,
      licence,
    ],
  );
}

/* A configuration that is already there is reused, so a second run over the same
   database changes nothing instead of failing on uq_vehicle_config.

   Identity first (import fix §7): the source record id says whether this exact record
   already landed, and it is the only answer that does not depend on re-deriving the
   whole structure. The structural lookup stays as the second step, for rows imported
   before 0045 (they carry no record id) — such a row is adopted by the record that
   matches it, once. A record that matches a row another record already owns is
   reported as duplicate_structure and not inserted. */
async function configuration(tr, ec, tx, dt, r) {
  const byRecord = await client.query(
    `SELECT id, trim_id, engine_configuration_id, transmission_id, drivetrain_id, body_style
       FROM vehicle_configurations
      WHERE source_system = $1 AND source_record_id = $2 AND lifecycle = 'active' LIMIT 1`,
    [SOURCE_SYSTEM, r.id],
  );
  if (byRecord.rows[0]) {
    /* Identity is not a blank cheque: the same source record arriving with a
       changed structure is a different configuration (0045 policy), not a
       silent recognition. Refuse the whole run (rollback) until a reviewer
       decides supersede-and-insert; never report it imported as-is. */
    const row = byRecord.rows[0];
    const same = (a, b) => (a ?? null) === (b ?? null);
    if (
      !same(row.trim_id, tr) ||
      !same(row.engine_configuration_id, ec) ||
      !same(row.transmission_id, tx) ||
      !same(row.drivetrain_id, dt) ||
      row.body_style !== null
    ) {
      throw new Error(
        `identity_structure_mismatch: record ${r.id} already owns configuration ${row.id} with a different structure`,
      );
    }
    return { id: row.id, created: false, matched: 'source_record' };
  }
  /* Active rows only (0057): a retired configuration frees its source record
     and structural key for the replacement. This importer states no
     configuration body_style, so the structural match is the body-less row;
     a stated-body configuration is a different configuration (0057).
     IS NOT DISTINCT FROM, not =: since 0047 any of the three may be NULL, and
     `transmission_id = NULL` is never true, so a plain comparison would miss the row
     this run wrote and insert the same configuration again. */
  const existing = await client.query(
    `SELECT id, source_system, source_record_id FROM vehicle_configurations
     WHERE trim_id = $1
       AND engine_configuration_id IS NOT DISTINCT FROM $2
       AND transmission_id IS NOT DISTINCT FROM $3
       AND drivetrain_id IS NOT DISTINCT FROM $4
       AND body_style IS NULL
       AND lifecycle = 'active'
     LIMIT 1`,
    [tr, ec, tx, dt],
  );
  const { price, cur, type } = priceOf(r);
  const seats = r.seats ?? null;
  const doors = r.doors ?? null;
  const topSpeed = r.top_speed_kmh ?? null;
  if (existing.rows[0]) {
    const owner = existing.rows[0].source_record_id;
    const ownerSystem = existing.rows[0].source_system;
    if (
      (owner && !(ownerSystem === SOURCE_SYSTEM && owner === r.id)) ||
      (!owner && ownerSystem && ownerSystem !== SOURCE_SYSTEM)
    ) {
      /* Two records, one structural row: the first record keeps it. */
      duplicateStructure.push({
        record: r.id,
        row: existing.rows[0].id,
        owned_by: `${existing.rows[0].source_system}:${owner}`,
      });
      return { id: existing.rows[0].id, created: false, matched: 'duplicate_structure' };
    }
    /* A row imported before 0045 has no record id: this record adopts it. A row that
       already carries this record's own id is a plain structural match, not an adoption. */
    const adopting = !owner;
    await client.query(
      `UPDATE vehicle_configurations
          SET source_system = $2, source_record_id = $3
        WHERE id = $1 AND source_record_id IS NULL
          AND (source_system IS NULL OR source_system = $2)`,
      [existing.rows[0].id, SOURCE_SYSTEM, r.id],
    );
    /* A re-run fills a figure the row is missing and never overwrites one it has,
       so importing twice cannot change a value someone has since checked. */
    if (seats != null || doors != null || topSpeed != null) {
      await client.query(
        `UPDATE vehicle_configurations
            SET seats = COALESCE(seats, $2),
                doors = COALESCE(doors, $3),
                top_speed_kmh = COALESCE(top_speed_kmh, $4)
          WHERE id = $1`,
        [existing.rows[0].id, seats, doors, topSpeed],
      );
    }
    return { id: existing.rows[0].id, created: false, matched: adopting ? 'adopted' : 'structure' };
  }
  const sourceId = await figureSource(r);
  const row = await client.query(
    `INSERT INTO vehicle_configurations
       (trim_id, engine_configuration_id, transmission_id, drivetrain_id,
        price_amount, price_currency, price_type, acceleration_0_100_s,
        seats, doors, top_speed_kmh, source_id, source_system, source_record_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
    [
      tr,
      ec,
      tx,
      dt,
      price,
      cur,
      type,
      r.acceleration_0_100_s ?? null,
      seats,
      doors,
      topSpeed,
      sourceId,
      SOURCE_SYSTEM,
      r.id,
    ],
  );
  return { id: row.rows[0].id, created: true, matched: 'inserted' };
}

/* The model insert and its refusal moved to lib/model-resolve.mjs when the lookup became
   shared with the ingestion path: one decision, in scripts/ingestion/model-lookup.js, and
   one refusal sentence, so a miss or an ambiguity reads the same whichever importer hit
   it. */

/* ------------------------------------------------------------------------- */
/* Pictures and their licences                                                */
/*                                                                           */
/* A picture is served only when the database can point at a licence that     */
/* `license_is_approved()` accepts. Two kinds may be staged, both recorded in */
/* `docs/licenses/images.json`: `generated-image`, the 54 illustrations the     */
/* catalogue pass shipped (`cars-pass-images`), and `owner-image`, the 199      */
/* files the owner delivered on 2026-12-22 (`owner-images-2026-12-22`); both    */
/* say it is not a photograph of the car and the page must not claim it is.     */
/*                                                                           */
/* Imports can stage draft evidence, but they cannot assign a review score.  */
/* A matching file and a citation do not establish confidence. Images staged */
/* here are not linked to vehicles or published. Any later decision needs a  */
/* separate, authorized review through fn_approve_verified.                  */
/* ------------------------------------------------------------------------- */
const WEB_PUBLIC = join(process.cwd(), 'apps/web/public');
const CAR_DIR = join(WEB_PUBLIC, 'cars');

function licenceIndex() {
  const map = new Map();
  const dir = join(process.cwd(), 'docs/licenses');
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    let table;
    try {
      table = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    } catch {
      continue;
    }
    for (const a of table.assets ?? []) {
      for (const p of a.files ?? []) {
        map.set(p, { id: a.id, kind: a.kind ?? null, note: a.note ?? null, table: f });
      }
    }
  }
  return map;
}

function carFileIndex() {
  const map = new Map();
  let files = [];
  try {
    files = readdirSync(CAR_DIR);
  } catch {
    return map;
  }
  for (const f of files) {
    const stem = f.replace(/-[0-9a-f]{8}(\.[a-z0-9]+)$/i, '$1').replace(/\.[a-z0-9]+$/i, '');
    map.set(stem, f);
  }
  return map;
}

const LICENCES = licenceIndex();
const CAR_FILES = carFileIndex();
const imageStaged = [];
const imagePlaceholder = [];
const imageUnclear = [];
const generationRows = [];
/* Rows the source gives no generation for. They are not imported: a generation is not
   something this importer may invent, and a car cannot enter the catalogue without one. */
const generationIncomplete = [];
/* Rows whose picture names a file the importer may stage, whether or not the
   database write succeeded: this is the count of pictures that could be attached
   to a model and a version, and it is what the linkability report quotes. */
const imageLinkableRows = [];
const imageLinkableOwnerRows = [];

function resolveCarFile(image) {
  if (typeof image !== 'string' || !image) return null;
  const base = image.split('/').pop() ?? '';
  const stem = base.replace(/\.[a-z0-9]+$/i, '');
  const file = CAR_FILES.get(stem) ?? null;
  return file ? { file, rel: `apps/web/public/cars/${file}` } : null;
}

/* The catalogue pictures are staged, never shown (order 018): every row is a
   draft with display_status 'not_displayed', because nothing records where the
   files came from. The display columns arrive in migration 0019; on an older
   schema the import still stages the file and says so. */
const HAS_DISPLAY =
  (
    await client.query(
      `SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'media_assets' AND column_name = 'display_status'`,
    )
  ).rowCount > 0;

async function mediaAsset(rel) {
  const key = rel.replace('apps/web/public', '');
  const existing = await client.query(
    'SELECT id FROM media_assets WHERE storage_key = $1 LIMIT 1',
    [key],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  const abs = join(process.cwd(), rel);
  const bytes = readFileSync(abs);
  const sha = createHash('sha256').update(bytes).digest('hex');
  const mime = rel.endsWith('.png')
    ? 'image/png'
    : rel.endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';
  return id(
    HAS_DISPLAY
      ? `INSERT INTO media_assets (storage_key, mime_type, byte_size, checksum_sha256, status, display_status, display_note, display_reason)
         VALUES ($1, $2, $3, $4, 'draft', 'not_displayed', 'source unknown, pending owner confirmation', 'source unknown, pending owner confirmation') RETURNING id`
      : `INSERT INTO media_assets (storage_key, mime_type, byte_size, checksum_sha256, status)
         VALUES ($1, $2, $3, $4, 'draft') RETURNING id`,
    [key, mime, statSync(abs).size, sha],
  );
}

/* The staged licence row: its family follows the kind (an owner picture is
   OWNER-GENERATED, an illustration is PROJECT-GENERATED), and its note names the
   source of the licence — for an owner picture, the owner's authorisation of
   2026-12-22, with no permission from any vehicle maker claimed. The row is
   written `unverified`, so license_is_approved() still refuses it and nothing
   here can publish or display a picture. */
async function stageLicence(mediaId, record) {
  const sourceName = `catalogue:${record.id}`;
  const licenseType = licenceTypeFor(record.kind);
  const existing = await client.query(
    `SELECT id FROM asset_licenses WHERE source_name = $1 AND license_type = $3
       AND evidence_media_asset_id = $2 LIMIT 1`,
    [sourceName, mediaId, licenseType],
  );
  if (existing.rows[0]) return existing.rows[0].id;
  return id(
    `INSERT INTO asset_licenses
       (license_type, source_url, source_name, commercial_use_allowed, modification_allowed,
        attribution_required, verification_status, evidence_media_asset_id, notes)
     VALUES ($4, 'repo:docs/licenses/images.json', $1, true, true, false,
             'unverified', $2, $3) RETURNING id`,
    [sourceName, mediaId, evidenceText(record), licenseType],
  );
}

const imported = [];
const priceDropped = [];
let created = 0;

/* A price is an amount, a currency and a meaning, or it is nothing (0006). A
   record stating half of one is imported without a price and listed, instead of
   failing the whole car or storing a number with no currency beside it. */
function priceOf(r) {
  const { price, price_currency: cur, price_type: type } = r;
  if (price == null && cur == null && type == null) return { price: null, cur: null, type: null };
  if (type === 'price_on_request' && price == null) return { price: null, cur: null, type };
  if ((type === 'starting_price' || type === 'list_price') && price != null && cur != null) {
    return { price, cur, type };
  }
  priceDropped.push({ id: r.id, price, price_currency: cur ?? null, price_type: type ?? null });
  return { price: null, cur: null, type: null };
}
/* A record the database refuses is listed with the database's own words, never
   dropped quietly: the review report shows what did not land and why. */
const refused = [];
const duplicateStructure = [];
/* Records whose row this run ended up owning, counted as they happen rather than derived
   afterwards: a record is in this set when its configuration resolved to a row carrying its
   own id, whether the row was inserted, matched by identity, or adopted from before 0045. */
const identityOwned = new Set();
/* What this run itself did, counted as it walks. Separate from any database count, because
   the two answer different questions. */
const did = { inserted: 0, matchedByIdentity: 0, adopted: 0 };
/* Engines found by the pre-0051 code and adopted, with the code that was cleared. */
const enginesAdopted = [];
let aborted = null;
for (const r of rows) {
  try {
    const mf = await manufacturer(r.make);
    const br = await brand(r.make, mf);
    const md = await model(br, r.model, r.segment ?? null, r.make);
    /* The generation comes from the row's source. There is no code to build here:
       `gen-<model>-<year>` was a generation nobody documented, and a fabricated
       generation reads downstream exactly like a real one. A row whose source generation
       does not hold up — a year outside the range it claims, a missing source page, a
       date that is not a date — is a data defect and refuses the import. A row that
       states none is imported and marked `missing`, which is a gap the catalogue can
       show honestly and a debt somebody can close. */
    const read = readGeneration(r, { currentYear: new Date().getFullYear() });
    let written = null;
    if (!read.ok) {
      /* No generation in the source. The row is still imported — its model, market and
         year are sourced facts — but it carries no generation and says so:
         `generation_status = 'missing'`. Nothing here builds a code to fill the gap.
         `--require-source-generation` turns this into a refusal, for the day the
         generations are documented and a gap must fail the run instead. */
      if (STRICT_GENERATION) throw new Error(`generation: ${read.problems.join('; ')}`);
      generationIncomplete.push({ id: r.id, problems: read.problems });
    } else {
      written = read.generation;
      generationRows.push({
        id: r.id,
        code: written.code,
        year: typeof r.year === 'number' ? r.year : null,
        inProduction: written.inProduction,
        facelift: written.facelift,
        notes: read.notes,
      });
    }
    const gen = written ? await generation(md, written) : null;
    const mk = await market(r.market, r.market);
    const py = await productionYear(
      gen,
      md,
      mk,
      r.year ?? null,
      written ? written.facelift : false,
      written ? 'sourced' : 'missing',
    );
    /* name may be NULL: the lookup matches NULL and a lost race is retried (import fix §5). */
    const tr = await upsertTrim(client, py, r.trim ?? null);
    const en = await engine(r);
    const ec = await engineConfig(en, r);
    const tx = await transmission(r);
    const dt = await drivetrain(r);
    const cfg = await configuration(tr, ec, tx, dt, r);
    if (cfg.created) created += 1;
    if (cfg.matched === 'inserted') did.inserted += 1;
    else if (cfg.matched === 'source_record') did.matchedByIdentity += 1;
    else if (cfg.matched === 'adopted') did.adopted += 1;
    if (cfg.matched !== 'duplicate_structure') identityOwned.add(r.id);
    /* The picture, if there is one and its licence record is clear. */
    const file = resolveCarFile(r.image);
    if (!file) {
      imagePlaceholder.push({
        id: r.id,
        image: r.image ?? null,
        reason: 'no file under apps/web/public/cars',
      });
    } else {
      const record = LICENCES.get(file.rel);
      if (!record) {
        imagePlaceholder.push({ id: r.id, file: file.rel, reason: 'no licence record' });
      } else if (!isServableImageKind(record.kind)) {
        imageUnclear.push({
          id: r.id,
          file: file.rel,
          reason: `licence record kind ${record.kind}`,
        });
      } else {
        imageLinkableRows.push({ id: r.id, file: file.rel, kind: record.kind });
        if (record.kind === 'owner-image') {
          imageLinkableOwnerRows.push({ id: r.id, file: file.rel });
        }
        await client.query('SAVEPOINT image_stage');
        try {
          const mediaId = await mediaAsset(file.rel);
          await stageLicence(mediaId, record);
          await client.query('RELEASE SAVEPOINT image_stage');
          imageStaged.push({ id: r.id, file: file.rel });
        } catch (e) {
          await client.query('ROLLBACK TO SAVEPOINT image_stage');
          const reason = e.message.split('\n')[0];
          imageUnclear.push({ id: r.id, file: file.rel, reason });
          console.warn('IMAGE NOT STAGED', r.id, reason);
        }
      }
    }
    /* A duplicate-structure match owns no row; counting it imported would
       inflate the report over rows this run does not hold. */
    if (cfg.matched !== 'duplicate_structure') imported.push(r.id);
  } catch (e) {
    const reason = e.message.split('\n')[0];
    refused.push({ id: r.id, reason });
    console.error('FAILED', r.id, reason);
    /* One refused record rolls the whole import back (import fix §7): a half-written
       catalogue is worse than no import, because nothing says which half. */
    aborted = { id: r.id, reason };
    break;
  }
}

/* The database count for this run's record ids, taken while the import lock is still held,
   so it describes the state this run left and nobody else is mid-write beside it. */
let identityRows = null;
if (aborted) {
  await client.query('ROLLBACK');
  /* Nothing this run wrote survives, so there is nothing to measure. */
  identityRows = null;
  await releaseImportLock();
  console.error(`import rolled back at record ${aborted.id}: ${aborted.reason}`);
  /* A rolled-back import is a failed import: the exit code says so. */
  process.exitCode = 1;
} else {
  await client.query('COMMIT');
  identityRows = (
    await client.query(
      `SELECT count(*)::int AS n FROM vehicle_configurations
        WHERE source_system = $1 AND source_record_id = ANY($2::text[])`,
      [SOURCE_SYSTEM, imported],
    )
  ).rows[0].n;
  await releaseImportLock();
}

/* Read after the commit or the rollback, so the numbers describe the database the run
   left behind: zero when it rolled back. */
const totals = await client.query(
  `SELECT (SELECT count(*) FROM vehicle_configurations)::int AS configs,
          (SELECT count(*) FROM vehicle_configurations WHERE price_amount IS NOT NULL)::int AS priced,
          (SELECT count(*) FROM vehicle_configurations WHERE acceleration_0_100_s IS NOT NULL)::int AS sprint`,
);
/* What the engine table holds after this run, read the same way and for the same reason:
   the counts describe the database the run left behind, not what the run believed it did.
   A duplicate import key here would mean the unique index is not in place; a blank code
   would mean the blank-code rule is not. Both are asked as questions rather than assumed. */
const engineTotals = await client.query(
  `SELECT count(*)::int AS engines,
          count(*) FILTER (WHERE engine_code IS NULL)::int AS without_factory_code,
          count(*) FILTER (WHERE import_key IS NOT NULL)::int AS with_import_key,
          count(*) FILTER (WHERE engine_code = '')::int AS blank_code,
          (SELECT count(*)::int FROM (
             SELECT import_key FROM engines WHERE import_key IS NOT NULL
              GROUP BY 1 HAVING count(*) > 1) d) AS duplicate_import_keys
     FROM engines`,
);

const report = {
  file: FILE,
  frozen_counts: {
    count: data.count,
    complete: data.complete_count,
    catalogue: data.catalogue_count,
    draft: data.draft_count,
  },
  eligible: rows.length,
  imported: imported.length,
  configurations_created: created,
  /* Kept as information, not as a filter: these rows are imported with a NULL
     model year. */
  imported_without_model_year: withoutYear.length,
  price_not_stored: priceDropped,
  canonical_values_refused: canonicalRefused,
  /* Nothing in this importer links a picture to a model and a version: it stages
     a draft file and a draft licence, and the link is a separate, authorised step.
     So the number of pictures this run attached to a vehicle is 0 by design, and
     the count beside it says how many it could attach once that step exists. */
  images_linked: 0,
  images_linkable: imageLinkableRows.length,
  images_linkable_owner: imageLinkableOwnerRows.length,
  images_linkable_detail: imageLinkableRows,
  images_display_status: HAS_DISPLAY
    ? 'not_displayed'
    : 'no display_status column (schema before 0019)',
  images_staged_for_review: imageStaged,
  image_approval: 'Not attempted: the import has no reviewed confidence score.',
  images_placeholder: imagePlaceholder.length,
  images_unclear: imageUnclear,
  refused,
  generations: {
    /* Rows that named their generation, and what they said about it. `fabricated` is a
       constant zero on purpose: there is no code path here that builds one, and the
       number is printed so a reader can see that the count is a fact rather than a hope. */
    from_source: generationRows.length,
    incomplete_no_source: generationIncomplete.length,
    fabricated: 0,
    still_in_production: generationRows.filter((g) => g.inProduction).length,
    facelift: generationRows.filter((g) => g.facelift).length,
    no_year_in_source_generation: generationRows.filter((g) => g.year === null).length,
    rows: generationRows,
    incomplete_rows: generationIncomplete,
  },
  rolled_back: aborted !== null,
  rolled_back_at: aborted,
  duplicate_structure: duplicateStructure,
  source_identity: {
    source_system: SOURCE_SYSTEM,
    /* What this run actually wrote, counted while it walked. A record matched by identity was
       not written: the row was already there, so a re-run that changes nothing reports 0 here
       however many records it recognised. A rolled-back run committed nothing either, so all
       three are 0. */
    identity_writes: {
      inserted: aborted ? 0 : did.inserted,
      adopted: aborted ? 0 : did.adopted,
      total: aborted ? 0 : did.inserted + did.adopted,
    },
    /* Recognised, not written: rows that already carried this catalogue's identity. */
    records_recognized_without_writing: aborted ? 0 : did.matchedByIdentity,
    /* Every match the run walked, before the rollback is taken into account. */
    did_while_walking: did,
    /* What the database holds for this run's record ids. This is NOT a measure of what the
       run did: on a second run, or after a rollback while an earlier run's rows are still
       there, the same record ids match rows this run never wrote. Measured while the import
       lock was still held, and null when the run rolled back, where it would mean nothing. */
    rows_matching_run_record_ids: identityRows,
    rows_matching_run_record_ids_note: aborted
      ? 'not measured: the run rolled back'
      : 'measured under the import lock, after COMMIT; includes rows an earlier run wrote for the same record ids',
  },
  database: totals.rows[0],
  engines: engineTotals.rows[0],
  engine_identity: {
    import_key_format: `${SOURCE_SYSTEM}:<slug>-<16 hex>`,
    /* Rows an earlier import wrote, found by the code it fabricated then and adopted: the
       code is cleared because it was never a factory code (0051). Empty after a rollback,
       which wrote nothing. */
    adopted_from_before_0051: aborted ? [] : enginesAdopted,
    engine_code_policy:
      'A factory code is stored only when the record states one, exactly as stated; NULL when it states none. Nothing is generated, and an empty or whitespace-only code is refused by the database (0051).',
  },
};
{
  /* /tmp is shared: a planted symlink at the predictable report path would
     redirect this write over any file the operator owns. */
  const reportPath = '/tmp/import-report.json';
  try {
    if (lstatSync(reportPath).isSymbolicLink())
      throw new Error(`${reportPath} is a symbolic link; refusing to write through it`);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const reportTmp = `/tmp/import-report.json.tmp-${process.pid}`;
  writeFileSync(reportTmp, JSON.stringify(report, null, 1), { flag: 'wx' });
  renameSync(reportTmp, reportPath);
}
console.warn(
  `No reviewed licence confidence supplied by the catalogue: no approvals or image publications attempted; ${imageStaged.length} image(s) staged or already recorded.`,
);
console.log(JSON.stringify(report.database));
console.log(
  `imported ${report.imported} of ${report.eligible} eligible; ${withoutYear.length} of them state no model year (NULL)`,
);
await client.end();
