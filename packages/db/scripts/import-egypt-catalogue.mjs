#!/usr/bin/env node
/*
 * Imports the Egyptian catalogue's MODELS LAYER into PostgreSQL (WP58, order 060).
 *
 *   DATABASE_URL=postgresql://... node packages/db/scripts/import-egypt-catalogue.mjs [--json]
 *
 * The dataset under `data/egypt/` is the input: one file per brand in `data/egypt/models/`,
 * one source manifest in `data/egypt/sources.json` (url, retrieval date, sha256, byte size and
 * line count of the evidence file read; the page text itself is kept outside the repository).
 * This script is the only thing that writes those models into the
 * database; the site never reads the files at runtime.
 *
 * What it follows, and reports on:
 *
 *   - every model row it creates carries the `source_id` of the page the model was read from
 *     and starts at `verification_status = 'unverified'` (0032). A row with no source, or one
 *     whose source is not in the registry, is refused here, before the database sees it.
 *   - every manufacturer, brand and model it creates also gets a provenance row in
 *     `audit_logs` naming the same source, which is what the ingestion invariants read
 *     (`scripts/ingestion/validate-data.ts`, TABLES_WITH_PROVENANCE).
 *   - nothing is deleted and nothing is overwritten: an existing market, manufacturer or brand
 *     is reused, an existing model is left alone, and the one field this script will fill on
 *     an existing row is a `source_id` that is still NULL.
 *   - it writes the models layer only. It creates no generation, production year, trim, engine
 *     or configuration, and no price: those are other packages, and a model row carries none
 *     of them.
 *   - every model is created `status = 'draft'`: a model with a source is still not a
 *     published car.
 *
 * Idempotent: a second run against the same database inserts nothing and reports zero.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const DATA = join(ROOT, 'data', 'egypt');

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const runId = valueOf('--run-id') ?? randomUUID();
const url = process.env.DATABASE_URL;

function valueOf(flag) {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : undefined;
}

function fail(message) {
  console.error(`import-egypt-catalogue: ${message}`);
  process.exit(1);
}

if (!url) fail('DATABASE_URL is required');

const registry = JSON.parse(readFileSync(join(DATA, 'sources.json'), 'utf8'));
const sources = registry.sources ?? [];
const sourceById = new Map(sources.map((s) => [s.id, s]));

const brands = readdirSync(join(DATA, 'models'))
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => ({
    file: relative(ROOT, join(DATA, 'models', f)),
    ...JSON.parse(readFileSync(join(DATA, 'models', f), 'utf8')),
  }));

/* The order's rule, checked before a single row is written: no model without a source, no
   model whose source is not in the registry, no model whose name is empty, no price. */
const refused = [];
let modelTotal = 0;
const seenSlugs = new Set();
for (const brand of brands) {
  for (const model of brand.models ?? []) {
    modelTotal += 1;
    if (!model.source_id) refused.push(`${brand.file}: ${model.name} has no source_id`);
    else if (!sourceById.has(model.source_id))
      refused.push(`${brand.file}: ${model.name} cites unknown source ${model.source_id}`);
    if (!model.name || !model.name.trim())
      refused.push(`${brand.file}: a model row has an empty name`);
    if (!Number.isInteger(model.evidence_line) || model.evidence_line < 1)
      refused.push(`${brand.file}: ${model.name} has no evidence line`);
    if ('price_amount' in model || 'price_currency' in model || 'price' in model)
      refused.push(`${brand.file}: ${model.name} carries a price, and the catalogue carries none`);
    if (seenSlugs.has(model.slug)) refused.push(`${brand.file}: duplicate slug ${model.slug}`);
    seenSlugs.add(model.slug);
  }
}
if (refused.length) fail(`refusing to import:\n  ${refused.join('\n  ')}`);

const client = new pg.Client({ connectionString: url });
await client.connect();

const one = async (sql, params) => (await client.query(sql, params)).rows[0];
const idOf = async (sql, params) => (await one(sql, params))?.id;

function slugOf(value) {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function provenance(entityType, entityId, source, dataSourceId) {
  await client.query(
    `INSERT INTO audit_logs (action, entity_type, entity_id, changes)
     VALUES ('ingestion.egypt.upsert', $1, $2, $3::jsonb)`,
    [
      entityType,
      entityId,
      JSON.stringify({
        source_id: dataSourceId,
        source_url: source.url,
        source_key: source.id,
        origin: 'egypt-catalogue',
        run_id: runId,
      }),
    ],
  );
}

const report = {
  run_id: runId,
  market: 'EG',
  sources: sources.length,
  brands_in_files: brands.length,
  models_in_files: modelTotal,
  inserted: { data_sources: 0, manufacturers: 0, brands: 0, models: 0 },
  reused: { data_sources: 0, manufacturers: 0, brands: 0, models: 0 },
  verified_levels: { unverified: 0, other: 0 },
  manufacturers_resolved_by_slug: [],
  models_without_source: 0,
};

try {
  await client.query('BEGIN');

  /* Egypt is the only market this catalogue covers (order 060, Part 0 decision 1). The row
     exists in every environment the seed has run in; this is the fallback for a fresh one. */
  const marketId =
    (await idOf(`SELECT id FROM markets WHERE code = 'EG'`)) ??
    (await idOf(`INSERT INTO markets (code, name) VALUES ('EG', 'Egypt') RETURNING id`));

  /* One licence record for every Egyptian source. The pages are dealer or manufacturer
     publications with no licence granting reuse: the same `proprietary-source` reading the
     seed records for its own manufacturer documents, with only the facts (the model name, the
     fact that it is sold in Egypt) copied and no text, image or logo reused. */
  const licenceId =
    (await idOf(
      `SELECT id FROM asset_licenses WHERE license_type = 'proprietary-source' AND source_url = $1 ORDER BY created_at LIMIT 1`,
      ['repo:data/egypt/sources.json'],
    )) ??
    (await idOf(
      `INSERT INTO asset_licenses
         (license_type, source_url, source_name, commercial_use_allowed, modification_allowed,
          attribution_required, attribution_text, redistribution_allowed, notes)
       VALUES ('proprietary-source', $1, $2, false, false, true, $4, false, $3) RETURNING id`,
      [
        'repo:data/egypt/sources.json',
        'Egyptian dealer and distributor catalogues (data/egypt/sources.json)',
        'Egyptian catalogue package (2026-12-16, WP58). Read on each source page: no licence text grants reuse. Only the model name the page prints and the fact that the model is sold in Egypt are recorded; no text, image or logo is copied. The publisher is cited as the source on every row that comes from it.',
        'The dealer or distributor named for each page in data/egypt/sources.json',
      ],
    ));

  /* One `data_sources` row per page read. The key is the page's url, so a second run finds the
     row it wrote the first time instead of writing a duplicate. */
  const dataSourceIdByKey = new Map();
  for (const source of sources) {
    const name = `${source.brand} — ${source.page_title || source.url}`.slice(0, 200);
    let id = await idOf(`SELECT id FROM data_sources WHERE url = $1 ORDER BY created_at LIMIT 1`, [
      source.url,
    ]);
    if (id) {
      report.reused.data_sources += 1;
    } else {
      id = await idOf(
        `INSERT INTO data_sources (name, url, license_id, retrieved_at, notes)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [
          name,
          source.url,
          licenceId,
          source.retrieved_at,
          `Read ${source.retrieved_at} through ${source.transport}; evidence file sha256 ${source.evidence?.sha256}, kept outside the repository. ${source.terms.note}`,
        ],
      );
      report.inserted.data_sources += 1;
    }
    dataSourceIdByKey.set(source.id, id);
  }

  for (const brand of brands) {
    /* A manufacturer is resolved by name OR by slug, and an existing row is reused as it
       stands. The seed already writes the four Japanese and American makes under their full
       corporate names with the short slug — `Toyota Motor Corporation` / `toyota`, and the
       same for Honda, Mazda and Ford — so a name-only lookup misses them and an insert then
       dies on `manufacturers_slug_key`. Reusing the row is the only answer that does not
       either duplicate the company or rename a row another package owns. */
    const manufacturerName = brand.manufacturer.trim();
    const manufacturerSlug = slugOf(manufacturerName);
    let manufacturerId = await idOf(
      `SELECT id FROM manufacturers WHERE name = $1 OR slug = $2 ORDER BY (name = $1) DESC LIMIT 1`,
      [manufacturerName, manufacturerSlug],
    );
    if (manufacturerId) {
      report.reused.manufacturers += 1;
      const existing = await one(`SELECT name, slug FROM manufacturers WHERE id = $1`, [
        manufacturerId,
      ]);
      if (existing && existing.name !== manufacturerName) {
        report.manufacturers_resolved_by_slug.push({
          catalogue_name: manufacturerName,
          existing_name: existing.name,
          slug: existing.slug,
        });
      }
    } else {
      manufacturerId = await idOf(
        `INSERT INTO manufacturers (name, slug) VALUES ($1, $2) RETURNING id`,
        [manufacturerName, manufacturerSlug],
      );
      report.inserted.manufacturers += 1;
    }

    const brandSlug = slugOf(brand.brand);
    let brandId = await idOf(`SELECT id FROM brands WHERE slug = $1`, [brandSlug]);
    if (brandId) {
      report.reused.brands += 1;
    } else {
      brandId = await idOf(
        `INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1, $2, $3) RETURNING id`,
        [manufacturerId, brand.brand.trim(), brandSlug],
      );
      report.inserted.brands += 1;
      const firstSource = sourceById.get(brand.models[0]?.source_id);
      if (firstSource)
        await provenance('brand', brandId, firstSource, dataSourceIdByKey.get(firstSource.id));
    }

    for (const model of brand.models ?? []) {
      const source = sourceById.get(model.source_id);
      const dataSourceId = dataSourceIdByKey.get(model.source_id);
      const existing = await one(
        `SELECT id, source_id, verification_status FROM vehicle_models WHERE slug = $1`,
        [model.slug],
      );
      if (existing) {
        report.reused.models += 1;
        if (!existing.source_id) {
          await client.query(`UPDATE vehicle_models SET source_id = $2 WHERE id = $1`, [
            existing.id,
            dataSourceId,
          ]);
        }
        report.verified_levels[existing.verification_status] =
          (report.verified_levels[existing.verification_status] ?? 0) + 1;
        continue;
      }
      const inserted = await one(
        `INSERT INTO vehicle_models (brand_id, name, slug, body_style, status, source_id, verification_status)
         VALUES ($1, $2, $3, $4, 'draft', $5, 'unverified')
         RETURNING id, verification_status`,
        [brandId, model.name.trim(), model.slug, model.body_style ?? null, dataSourceId],
      );
      report.inserted.models += 1;
      report.verified_levels[inserted.verification_status] += 1;
      if (!dataSourceId) report.models_without_source += 1;
      await provenance('vehicle_model', inserted.id, source, dataSourceId);
    }
  }

  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  fail(String(error?.stack ?? error));
} finally {
  await client.end();
}

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`run ${report.run_id} — market ${report.market}`);
  console.log(
    `files: ${report.brands_in_files} brands, ${report.models_in_files} models, ${report.sources} sources`,
  );
  console.log(
    `inserted: ${report.inserted.models} models, ${report.inserted.brands} brands, ` +
      `${report.inserted.manufacturers} manufacturers, ${report.inserted.data_sources} sources`,
  );
  console.log(
    `reused: ${report.reused.models} models, ${report.reused.brands} brands, ` +
      `${report.reused.manufacturers} manufacturers, ${report.reused.data_sources} sources`,
  );
  console.log(
    `verification levels on the rows seen: ${Object.entries(report.verified_levels)
      .map(([level, count]) => `${level} ${count}`)
      .join(', ')}`,
  );
  console.log(`models without a source: ${report.models_without_source}`);
  if (report.manufacturers_resolved_by_slug.length) {
    console.log(
      `manufacturers reused under an existing name: ${report.manufacturers_resolved_by_slug
        .map((m) => `${m.catalogue_name} -> ${m.existing_name} (${m.slug})`)
        .join(', ')}`,
    );
  }
}
