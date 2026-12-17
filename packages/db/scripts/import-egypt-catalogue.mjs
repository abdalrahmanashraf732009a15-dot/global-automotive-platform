#!/usr/bin/env node
/*
 * Imports the Egyptian catalogue's MODELS LAYER into a database.
 *
 *   DATABASE_URL=postgresql://... node packages/db/scripts/import-egypt-catalogue.mjs [--json]
 *
 * The dataset under `data/egypt/` is the importer's input: one file per brand in
 * `data/egypt/models/`, and one source manifest in `data/egypt/sources.json` (the page URL,
 * the date it was read, the terms reading, and a SHA-256 of the page-text snapshot, which is
 * held outside the repository). No page text and no price is in the tree. This script is the
 * only thing that writes those models into PostgreSQL; the site never reads the files at
 * runtime.
 *
 * What it follows, and reports on:
 *
 *   - every model row it creates carries the `source_id` of the dealer page the model
 *     was read from, and starts at `verification_status = 'unverified'` (0031). A row
 *     with no source is refused here, before the database sees it.
 *   - every manufacturer, brand and model row it creates also gets a provenance row in
 *     `audit_logs` naming the same source, which is what the ingestion invariants read
 *     (`scripts/ingestion/validate-data.ts`, TABLES_WITH_PROVENANCE).
 *   - nothing is deleted and nothing is overwritten: an existing brand or manufacturer
 *     is reused, an existing model is left alone, and the one field this script will
 *     fill on an existing row is a `source_id` that is still NULL.
 *   - it writes the models layer only. It creates no generation, production year, trim,
 *     engine or configuration: those are the next packages, and they attach to a model
 *     by `model_id` (generations.model_id), so nothing here has to change for them.
 *   - every model is created `status = 'draft'`, like the seed's cars: a model that has
 *     a source is still not a published car.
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

const modelFiles = readdirSync(join(DATA, 'models'))
  .filter((f) => f.endsWith('.json'))
  .sort();
const brands = modelFiles.map((f) => ({
  file: relative(ROOT, join(DATA, 'models', f)),
  ...JSON.parse(readFileSync(join(DATA, 'models', f), 'utf8')),
}));

/* The rule the order states, checked before a single row is written: no model without a
   source, no model whose source is not in the registry, no model whose name is empty. */
const refused = [];
let modelTotal = 0;
for (const brand of brands) {
  for (const model of brand.models ?? []) {
    modelTotal += 1;
    if (!model.source_id) refused.push(`${brand.file}: ${model.name} has no source_id`);
    else if (!sourceById.has(model.source_id))
      refused.push(`${brand.file}: ${model.name} cites unknown source ${model.source_id}`);
    if (!model.name || !model.name.trim())
      refused.push(`${brand.file}: a model row has an empty name`);
    /* The evidence is an anchor into the external snapshot, not a quoted line: a kind and,
       for a heading or a line, a line number the manifest's line count has to contain. */
    const evidence = model.evidence ?? {};
    if (!['heading', 'line', 'title'].includes(evidence.kind))
      refused.push(`${brand.file}: ${model.name} has no evidence kind`);
    else if (evidence.kind === 'title' ? evidence.line !== null : !Number.isInteger(evidence.line))
      refused.push(`${brand.file}: ${model.name} has no evidence line for a ${evidence.kind}`);
    const manifestLines = sourceById.get(model.source_id)?.snapshot?.lines ?? 0;
    if (Number.isInteger(evidence.line) && (evidence.line < 1 || evidence.line > manifestLines))
      refused.push(`${brand.file}: ${model.name} cites line ${evidence.line} of ${manifestLines}`);
  }
}
if (refused.length) fail(`refusing to import:\n  ${refused.join('\n  ')}`);

const client = new pg.Client({ connectionString: url });
await client.connect();

const one = async (sql, params) => (await client.query(sql, params)).rows[0];
const idOf = async (sql, params) => (await one(sql, params))?.id;

/* The provenance row names the same `data_sources` row the column does. That equality is
   what `scripts/ingestion/validate-all.ts` reads ("every manufacturer source_id is the
   source its newest provenance row names"), so the id is passed in resolved rather than
   looked up again here. */
async function provenance(entityType, entityId, source, dataSourceId) {
  await client.query(
    `INSERT INTO audit_logs (action, entity_type, entity_id, changes)
     VALUES ('ingestion.egypt.upsert', $1, $2, $3::jsonb)`,
    [
      entityType,
      entityId,
      JSON.stringify({
        source_id: dataSourceId,
        source_url: source.source_url,
        source_key: source.id,
        origin: 'egypt-catalogue',
        run_id: runId,
      }),
    ],
  );
}

try {
  await client.query('BEGIN');

  /* One licence record for every Egyptian source. The pages are dealer or manufacturer
     publications with no licence granting reuse: the same `proprietary-source` reading the
     seed records for its own manufacturer documents. The repository keeps no page text, no
     price and no HTML: each source is recorded by URL, retrieval date and the SHA-256 of a
     page-text snapshot held outside the repository. Only the facts (the model name, the fact
     that it is sold in Egypt) are used as data, and no image or logo is copied. */
  const licenceId =
    (await idOf(
      `SELECT id FROM asset_licenses WHERE license_type = 'proprietary-source'
         AND source_url = $1 ORDER BY created_at LIMIT 1`,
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
        'Egyptian catalogue package (2026-12-16). Read on each source page: no licence text grants reuse. The repository holds no page text, no price and no HTML: each page is recorded by URL, retrieval date and the SHA-256 of a page-text snapshot held outside the repository and not redistributed, published or served; no image or logo is copied. Only the model name the page prints and the fact that the model is sold in Egypt are used as data, and the publisher is cited as the source on every row that comes from it.',
        'The dealer or distributor named for each page in data/egypt/sources.json',
      ],
    ));

  /* data_sources: one row per dealer page, keyed by url (uq_data_sources_url, 0010). */
  const sourceIds = new Map();
  let sourcesCreated = 0;
  for (const source of sources) {
    const name = `${source.brand} — Egyptian catalogue page (${source.id})`.slice(0, 200);
    const notes =
      `proprietary-source: ${source.brand} Egyptian catalogue page. ${source.terms?.note ?? ''} Snapshot SHA-256: ${source.snapshot.sha256} (${source.snapshot.bytes} bytes, ${source.snapshot.lines} lines), held outside this repository as ${source.snapshot.file}.`.slice(
        0,
        4000,
      );
    const existing = await idOf('SELECT id FROM data_sources WHERE url = $1', [source.source_url]);
    if (existing) {
      sourceIds.set(source.id, existing);
      continue;
    }
    const created = await idOf(
      `INSERT INTO data_sources (name, url, retrieved_at, notes, license_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [name, source.source_url, source.retrieved_at, notes, licenceId],
    );
    sourceIds.set(source.id, created);
    sourcesCreated += 1;
  }

  const stats = {
    manufacturers_created: 0,
    brands_created: 0,
    models_inserted: 0,
    models_present: 0,
    sources_filled: 0,
  };
  const byBrand = {};

  for (const brand of brands) {
    const firstSource = sourceById.get(brand.models[0]?.source_id ?? '');
    if (!firstSource) fail(`${brand.file}: brand has no model with a resolvable source`);

    const manufacturerSlug = brand.manufacturer.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    let manufacturerId = await idOf(
      'SELECT id FROM manufacturers WHERE slug = $1 OR name = $2 LIMIT 1',
      [manufacturerSlug, brand.manufacturer],
    );
    if (!manufacturerId) {
      manufacturerId = await idOf(
        `INSERT INTO manufacturers (name, slug, source_id) VALUES ($1, $2, $3) RETURNING id`,
        [brand.manufacturer, manufacturerSlug, sourceIds.get(firstSource.id)],
      );
      await provenance('manufacturers', manufacturerId, firstSource, sourceIds.get(firstSource.id));
      stats.manufacturers_created += 1;
    }

    const brandSlug = brand.brand.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    let brandId = await idOf('SELECT id FROM brands WHERE slug = $1', [brandSlug]);
    if (!brandId) {
      brandId = await idOf(
        'INSERT INTO brands (manufacturer_id, name, slug) VALUES ($1, $2, $3) RETURNING id',
        [manufacturerId, brand.brand, brandSlug],
      );
      await provenance('brands', brandId, firstSource, sourceIds.get(firstSource.id));
      stats.brands_created += 1;
    }

    let inserted = 0;
    let present = 0;
    for (const model of brand.models) {
      const source = sourceById.get(model.source_id);
      const sourceId = sourceIds.get(source.id);
      const created = await idOf(
        `INSERT INTO vehicle_models (brand_id, name, slug, body_style, status, source_id, verification_status)
         VALUES ($1, $2, $3, $4, 'draft', $5, 'unverified')
         ON CONFLICT (slug) DO NOTHING
         RETURNING id`,
        [brandId, model.name, model.slug, model.body_style ?? null, sourceId],
      );
      if (created) {
        await provenance('vehicle_models', created, source, sourceId);
        inserted += 1;
        continue;
      }
      present += 1;
      /* The one field this script will fill on an existing row: a source that is still
         NULL. It never rewrites a source another package already recorded. */
      const filled = await idOf(
        `UPDATE vehicle_models SET source_id = $2
         WHERE slug = $1 AND source_id IS NULL RETURNING id`,
        [model.slug, sourceId],
      );
      if (filled) {
        await provenance('vehicle_models', filled, source, sourceId);
        stats.sources_filled += 1;
      }
    }
    stats.models_inserted += inserted;
    stats.models_present += present;
    byBrand[brand.brand] = { models: brand.models.length, inserted, present };
  }

  await client.query('COMMIT');

  const summary = {
    run_id: runId,
    dataset: { sources: sources.length, brands: brands.length, models: modelTotal },
    sources_created: sourcesCreated,
    ...stats,
    by_brand: byBrand,
  };

  if (asJson) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(`Egypt catalogue (models layer) imported — run ${runId}`);
    console.log(
      `  dataset: ${summary.dataset.brands} brands, ${summary.dataset.models} models, ${summary.dataset.sources} sources`,
    );
    console.log(`  data_sources created: ${sourcesCreated}`);
    console.log(`  manufacturers created: ${stats.manufacturers_created}`);
    console.log(`  brands created: ${stats.brands_created}`);
    console.log(`  models inserted: ${stats.models_inserted}`);
    console.log(
      `  models already present: ${stats.models_present} (source_id filled on ${stats.sources_filled})`,
    );
    for (const [brand, n] of Object.entries(byBrand)) {
      console.log(
        `    ${brand.padEnd(12)} ${String(n.models).padStart(3)} models — ${n.inserted} new, ${n.present} already there`,
      );
    }
  }
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  fail(error instanceof Error ? error.message : String(error));
} finally {
  await client.end();
}
