#!/usr/bin/env node
/*
 * Validator for the Egyptian catalogue's models layer (data/egypt/).
 *
 *   node scripts/ingestion/egypt/validate-egypt.mjs            files only, no database
 *   node scripts/ingestion/egypt/validate-egypt.mjs --json     the same report as JSON
 *   node scripts/ingestion/egypt/validate-egypt.mjs --import-check
 *                                                              files, then import into
 *                                                              DATABASE_URL twice and
 *                                                              assert what landed
 *
 * What it refuses, and why each rule exists:
 *
 *   1. a model with no source_id, or one whose source is not in the registry — the order's
 *      own rule: no row without a source.
 *   2. a model whose name is not printed in the snapshot the source points at. The evidence
 *      line must be in the snapshot verbatim, and the name must be inside that line, so a
 *      name cannot be typed in from memory: it is the dealer's own wording or it fails.
 *   3. a snapshot whose header disagrees with the registry (url or retrieval date), so a
 *      source cannot be re-dated without the page being read again.
 *   4. a source with no recorded terms reading, or a retrieval date outside the project's
 *      window, so every row says when it was read.
 *   5. two rows claiming one slug or one (brand, name).
 *   6. a body_style, price, generation or any other value this package did not read: the
 *      file schema is closed to the models layer's fields, and unknown keys are an error.
 *
 * --import-check is the database half: it runs the importer twice (the second run must
 * insert nothing), then reads the rows back and requires source_id set, verification_status
 * 'unverified', status 'draft', and no generation hanging off an imported model.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const DATA = join(ROOT, 'data', 'egypt');

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const importCheck = argv.includes('--import-check');

const MIN_RETRIEVED_AT = '2025-01-01';
const MAX_RETRIEVED_AT = '2026-12-31';
const EVIDENCE_KINDS = new Set(['page_heading', 'page_line', 'page_title']);
const MODEL_KEYS = new Set([
  'name',
  'slug',
  'body_style',
  'source_id',
  'evidence_kind',
  'evidence',
]);
const BRAND_KEYS = new Set(['brand', 'manufacturer', 'market', 'models']);
const SOURCE_KEYS = new Set([
  'id',
  'brand',
  'manufacturer',
  'url',
  'page_title',
  'retrieved_at',
  'snapshot',
  'terms',
]);
const PLACEHOLDER_NAMES = new Set([
  'car',
  'cars',
  'model',
  'models',
  'vehicle',
  'tbd',
  'unknown',
  'n/a',
]);

const results = [];
const check = (name, passed, detail) => results.push({ name, passed, detail });

function slugOf(value) {
  return String(value)
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const unknownKeys = (object, allowed) => Object.keys(object).filter((k) => !allowed.has(k));

function readSnapshot(source) {
  const path = join(ROOT, source.snapshot);
  if (!existsSync(path)) return { error: `snapshot missing: ${source.snapshot}` };
  const raw = readFileSync(path, 'utf8');
  const marker = '--- page text ---';
  const at = raw.indexOf(marker);
  if (at < 0) return { error: `snapshot has no "${marker}" marker: ${source.snapshot}` };
  const header = raw.slice(0, at);
  const text = raw.slice(at + marker.length).replace(/^\n/, '');
  const field = (label) => {
    const line = header.split('\n').find((l) => l.startsWith(`# ${label}:`));
    return line ? line.slice(label.length + 3).trim() : '';
  };
  return {
    url: field('url'),
    retrieved_at: field('retrieved_at'),
    page_title: field('page_title'),
    lines: new Set(text.split('\n').map((l) => l.trim())),
    text,
  };
}

/* ---------- the files ---------- */
let registry = null;
try {
  registry = JSON.parse(readFileSync(join(DATA, 'sources.json'), 'utf8'));
} catch (error) {
  check('data/egypt/sources.json parses', false, String(error));
}

const sources = registry?.sources ?? [];
const sourceById = new Map();
const snapshots = new Map();

check(
  'the registry names the launch market as Egypt',
  registry?.market?.name === 'Egypt',
  `market: ${registry?.market?.name ?? 'missing'}`,
);
check('the registry holds at least one source', sources.length > 0, `${sources.length} source(s)`);

for (const source of sources) {
  const label = `source ${source.id ?? '(no id)'}`;
  const unknown = unknownKeys(source, SOURCE_KEYS);
  check(`${label}: no unknown keys`, unknown.length === 0, unknown.join(', ') || 'ok');
  check(
    `${label}: id is unique`,
    !sourceById.has(source.id),
    sourceById.has(source.id) ? 'duplicate id' : 'ok',
  );
  check(
    `${label}: url is https`,
    typeof source.url === 'string' && source.url.startsWith('https://'),
    source.url ?? 'missing',
  );
  check(
    `${label}: retrieval date is inside the project window`,
    typeof source.retrieved_at === 'string' &&
      source.retrieved_at >= MIN_RETRIEVED_AT &&
      source.retrieved_at <= MAX_RETRIEVED_AT,
    source.retrieved_at ?? 'missing',
  );
  check(
    `${label}: terms reading is recorded`,
    Boolean(source.terms?.reading),
    source.terms?.reading ?? 'missing',
  );
  const snapshot = readSnapshot(source);
  if (snapshot.error) {
    check(`${label}: ${snapshot.error}`, false, snapshot.error);
    continue;
  }
  check(
    `${label}: the snapshot was fetched from the url the registry names`,
    snapshot.url === source.url,
    `snapshot says ${snapshot.url || '(none)'}`,
  );
  check(
    `${label}: the snapshot carries the registry's retrieval date`,
    snapshot.retrieved_at === source.retrieved_at,
    `snapshot says ${snapshot.retrieved_at || '(none)'}`,
  );
  check(
    `${label}: the snapshot has page text`,
    snapshot.text.trim().length > 0,
    `${snapshot.text.length} chars`,
  );
  sourceById.set(source.id, source);
  snapshots.set(source.id, snapshot);
}

const modelFiles = existsSync(join(DATA, 'models'))
  ? readdirSync(join(DATA, 'models'))
      .filter((f) => f.endsWith('.json'))
      .sort()
  : [];
check('there is at least one brand file', modelFiles.length > 0, `${modelFiles.length} file(s)`);

const seenSlugs = new Map();
const seenNames = new Map();
let modelCount = 0;
const perBrand = {};

for (const file of modelFiles) {
  const path = join(DATA, 'models', file);
  const rel = relative(ROOT, path);
  let doc;
  try {
    doc = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    check(`${rel} parses`, false, String(error));
    continue;
  }
  const unknown = unknownKeys(doc, BRAND_KEYS);
  check(`${rel}: no unknown keys`, unknown.length === 0, unknown.join(', ') || 'ok');
  check(`${rel}: market is Egypt`, doc.market === 'Egypt', doc.market ?? 'missing');
  const expectedFile = `${slugOf(doc.brand)}.json`;
  check(
    `${rel}: the file is named after its brand`,
    file === expectedFile,
    `expected ${expectedFile}`,
  );
  const models = Array.isArray(doc.models) ? doc.models : [];
  check(`${rel}: holds at least one model`, models.length > 0, `${models.length} model(s)`);
  perBrand[doc.brand] = models.length;

  for (const model of models) {
    modelCount += 1;
    const label = `${rel}: ${model.name ?? '(no name)'}`;
    const modelUnknown = unknownKeys(model, MODEL_KEYS);
    check(`${label}: no unknown keys`, modelUnknown.length === 0, modelUnknown.join(', ') || 'ok');
    check(
      `${label}: has a name`,
      typeof model.name === 'string' && model.name.trim().length > 0,
      model.name ?? 'missing',
    );
    check(
      `${label}: the name is not a placeholder`,
      !PLACEHOLDER_NAMES.has(
        String(model.name ?? '')
          .trim()
          .toLowerCase(),
      ),
      model.name ?? 'missing',
    );
    check(
      `${label}: slug is the brand and the name`,
      model.slug === `${slugOf(doc.brand)}-${slugOf(model.name)}`,
      model.slug ?? 'missing',
    );
    check(`${label}: carries a source_id`, Boolean(model.source_id), model.source_id ?? 'missing');
    const source = sourceById.get(model.source_id);
    if (!source) {
      check(
        `${label}: the source_id resolves in the registry`,
        false,
        `${model.source_id} not found`,
      );
      continue;
    }
    check(
      `${label}: the source belongs to the same brand`,
      source.brand === doc.brand,
      `${source.brand} vs ${doc.brand}`,
    );
    check(
      `${label}: the evidence kind is known`,
      EVIDENCE_KINDS.has(model.evidence_kind),
      model.evidence_kind ?? 'missing',
    );
    check(
      `${label}: carries an evidence line`,
      typeof model.evidence === 'string' && model.evidence.trim().length > 0,
      'missing',
    );
    if (typeof model.evidence === 'string' && model.evidence.trim()) {
      const snapshot = snapshots.get(source.id);
      const evidence = model.evidence.trim();
      if (model.evidence_kind === 'page_title') {
        check(
          `${label}: the evidence is the page title the snapshot recorded`,
          snapshot?.page_title === evidence,
          snapshot?.page_title ? `title is ${JSON.stringify(snapshot.page_title)}` : 'no title',
        );
      } else if (snapshot) {
        check(
          `${label}: the evidence line is in the snapshot verbatim`,
          snapshot.lines.has(evidence),
          evidence,
        );
      }
      check(
        `${label}: the name appears in its own evidence line`,
        evidence.toLowerCase().includes(String(model.name).toLowerCase()),
        `evidence ${JSON.stringify(evidence)}`,
      );
    }
    const slugKey = String(model.slug);
    check(
      `${label}: the slug is unique in the dataset`,
      !seenSlugs.has(slugKey),
      seenSlugs.has(slugKey) ? `also in ${seenSlugs.get(slugKey)}` : 'ok',
    );
    seenSlugs.set(slugKey, rel);
    const nameKey = `${slugOf(doc.brand)}::${String(model.name).toLowerCase()}`;
    check(
      `${label}: the brand and name are unique in the dataset`,
      !seenNames.has(nameKey),
      seenNames.has(nameKey) ? `also in ${seenNames.get(nameKey)}` : 'ok',
    );
    seenNames.set(nameKey, rel);
  }
}

/* ---------- the database half ---------- */
let dbSummary = null;
if (importCheck) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    check('--import-check needs DATABASE_URL', false, 'DATABASE_URL is not set');
  } else {
    const importer = join(ROOT, 'packages', 'db', 'scripts', 'import-egypt-catalogue.mjs');
    const run = () =>
      JSON.parse(
        execFileSync(process.execPath, [importer, '--json', '--run-id', 'egypt-validate'], {
          env: { ...process.env, DATABASE_URL: url },
          encoding: 'utf8',
        }),
      );
    let first = null;
    let second = null;
    try {
      first = run();
      second = run();
    } catch (error) {
      check('the importer runs against the database', false, String(error?.stderr ?? error));
    }
    if (first && second) {
      dbSummary = { first, second };
      check(
        'the importer inserts the whole dataset on the first run',
        first.models_inserted === modelCount,
        `${first.models_inserted} of ${modelCount}`,
      );
      check(
        'a second run inserts nothing (idempotent)',
        second.models_inserted === 0,
        `${second.models_inserted} inserted`,
      );

      /* `pg` is @gap/db's dependency, not the root package's: resolve it from the
         package that declares it, the same way the importer does when it runs from
         packages/db/scripts. Importing it from here fails with ERR_MODULE_NOT_FOUND
         because pnpm does not hoist it to the repository root. */
      const requireFromDb = createRequire(join(ROOT, 'packages', 'db', 'package.json'));
      const pg = requireFromDb('pg');
      const client = new pg.Client({ connectionString: url });
      await client.connect();
      try {
        const { rows } = await client.query(
          `SELECT m.slug, m.status, m.verification_status, m.source_id,
                  ds.id IS NOT NULL AS has_source, ds.url AS source_url, ds.license_id,
                  (SELECT count(*)::int FROM generations g WHERE g.model_id = m.id) AS generations
             FROM vehicle_models m
             LEFT JOIN data_sources ds ON ds.id = m.source_id
            WHERE m.slug = ANY($1::text[])`,
          [[...seenSlugs.keys()]],
        );
        check(
          'every model in the dataset is in the database',
          rows.length === modelCount,
          `${rows.length} of ${modelCount}`,
        );
        check(
          'every imported model carries a source_id',
          rows.every((r) => r.source_id),
          `${rows.filter((r) => !r.source_id).length} without`,
        );
        check(
          'every imported model cites a source with a url and a licence',
          rows.every((r) => r.has_source && r.source_url && r.license_id),
          `${rows.filter((r) => !(r.has_source && r.license_id)).length} without`,
        );
        check(
          "every imported model starts 'unverified'",
          rows.every((r) => r.verification_status === 'unverified'),
          [...new Set(rows.map((r) => r.verification_status))].join(', '),
        );
        check(
          "every imported model is still 'draft'",
          rows.every((r) => r.status === 'draft'),
          [...new Set(rows.map((r) => r.status))].join(', '),
        );
        check(
          'no imported model has a generation yet (models layer only)',
          rows.every((r) => r.generations === 0),
          `${rows.filter((r) => r.generations > 0).length} with generations`,
        );

        /* The provenance row has to name the same source the column does: that equality is
           what scripts/ingestion/validate-all.ts reads for manufacturers, and the same rule is
           asserted here for the three tables this package writes, so a provenance row that
           names no source (or another one) fails in this step rather than two steps later. */
        const slugList = [...seenSlugs.keys()];
        /* Only the two tables that have the column: `brands` records its source in audit_logs
           alone (0010 never gave it one), so there is nothing there for the column to agree
           with. */
        const rowsWhere = {
          vehicle_models: 't.slug = ANY($1::text[])',
          manufacturers:
            't.id IN (SELECT b.manufacturer_id FROM brands b JOIN vehicle_models m ON m.brand_id = b.id WHERE m.slug = ANY($1::text[]))',
        };
        for (const [table, where] of Object.entries(rowsWhere)) {
          const { rows: disagreeing } = await client.query(
            `SELECT count(*)::int AS n FROM ${table} t
              WHERE ${where}
                AND t.source_id IS DISTINCT FROM (
                  SELECT (a.changes ->> 'source_id')::uuid FROM audit_logs a
                   WHERE a.entity_type = '${table}' AND a.entity_id = t.id
                     AND a.changes ->> 'source_id'
                         ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                   ORDER BY a.created_at DESC, a.id DESC LIMIT 1)`,
            [slugList],
          );
          check(
            `every imported row in ${table} names the same source its newest provenance row names`,
            disagreeing[0].n === 0,
            `${disagreeing[0].n} row(s) disagree`,
          );
        }
      } finally {
        await client.end();
      }
    }
  }
}

/* ---------- the report ---------- */
const failed = results.filter((r) => !r.passed);
const report = {
  checked: results.length,
  failed: failed.length,
  models: modelCount,
  brands: Object.keys(perBrand).length,
  sources: sourceById.size,
  per_brand: perBrand,
  database: dbSummary
    ? {
        first_run_inserted: dbSummary.first.models_inserted,
        second_run_inserted: dbSummary.second.models_inserted,
      }
    : null,
  results,
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  for (const r of results) {
    if (!r.passed) console.log(`FAIL  ${r.name} — ${r.detail}`);
  }
  console.log('');
  console.log(
    `Egypt catalogue: ${report.models} models, ${report.brands} brands, ${report.sources} sources`,
  );
  console.log(`  ${report.checked - report.failed} of ${report.checked} checks passed`);
  if (report.database) {
    console.log(
      `  database: ${report.database.first_run_inserted} inserted on the first run, ${report.database.second_run_inserted} on the second`,
    );
  }
  for (const [brand, n] of Object.entries(perBrand).sort())
    console.log(`    ${brand.padEnd(12)} ${n}`);
}

process.exit(failed.length === 0 ? 0 : 1);
