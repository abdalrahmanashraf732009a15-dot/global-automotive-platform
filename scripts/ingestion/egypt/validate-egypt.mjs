#!/usr/bin/env node
/*
 * Validator for the Egyptian catalogue's models layer (data/egypt/).
 *
 *   node scripts/ingestion/egypt/validate-egypt.mjs                      files only, no database
 *   node scripts/ingestion/egypt/validate-egypt.mjs --json               the same report as JSON
 *   node scripts/ingestion/egypt/validate-egypt.mjs --import-check       files, then import into
 *                                                                        DATABASE_URL twice and
 *                                                                        assert what landed
 *   node scripts/ingestion/egypt/validate-egypt.mjs --verify-snapshots DIR
 *                                                                        files, then the snapshots
 *                                                                        held outside the repository
 *
 * What this package holds, and what it deliberately does not:
 *
 *   The repository is public. It holds the facts and the manifest, never the pages. For each
 *   source there is a record with the page URL, the date it was read, a SHA-256 of the
 *   page-text snapshot (which is held outside the repository), the snapshot's byte and line
 *   count, and the terms reading. For each model there is the name the dealer prints, its
 *   slug, and the line of that external snapshot the name was read at. No page text, no price
 *   and no HTML is stored here.
 *
 * What it refuses, and why each rule exists:
 *
 *   1. page text, HTML or a price in the tree: no `.txt`, `.html`, `.htm` or `.pdf` under
 *      data/egypt, no `snapshots/` directory, no markup marker, no currency code, no
 *      thousand-separated amount. A public repository may not carry the dealers' pages or
 *      their prices.
 *   2. a model with no source_id, or one whose source is not in the registry — the order's
 *      own rule: no row without a source.
 *   3. an evidence anchor that does not resolve: a kind this package does not use, a line
 *      number outside the snapshot the manifest describes, or a line number on a page-title
 *      citation. The anchor is what replaces the quoted line, so it has to be checkable.
 *   4. a manifest that cannot be re-checked: a missing or malformed SHA-256, a byte or line
 *      count that is not a positive integer, a snapshot file named inside the repository.
 *   5. a source with no recorded terms reading, or a retrieval date outside the project's
 *      window, so every row says when it was read.
 *   6. two rows claiming one slug or one (brand, name), an unknown key, or a value this
 *      package did not read (body_style included: the schema is closed to the models layer).
 *
 * --verify-snapshots DIR is the offline half that needs the external copies: it recomputes
 * each snapshot's SHA-256, byte and line count and compares them with the manifest, then
 * requires the model's name to appear in the line its anchor names. That is the check that a
 * name was read and not typed in from memory; it runs wherever the snapshots are held, and
 * the repository itself never needs them.
 *
 * --import-check is the database half: it runs the importer twice (the second run must
 * insert nothing), then reads the rows back and requires source_id set, verification_status
 * 'unverified', status 'draft', and no generation hanging off an imported model.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const DATA = join(ROOT, 'data', 'egypt');
const REPORT = join(ROOT, 'docs', 'reports', 'EGYPT-CATALOGUE-SOURCES.md');

const argv = process.argv.slice(2);
const asJson = argv.includes('--json');
const importCheck = argv.includes('--import-check');
const snapshotsAt = argv.includes('--verify-snapshots')
  ? argv[argv.indexOf('--verify-snapshots') + 1]
  : null;

const MIN_RETRIEVED_AT = '2025-01-01';
const MAX_RETRIEVED_AT = '2026-12-31';
const EVIDENCE_KINDS = new Set(['heading', 'line', 'title']);
const MODEL_KEYS = new Set(['name', 'slug', 'body_style', 'source_id', 'evidence']);
const EVIDENCE_KEYS = new Set(['kind', 'line']);
const BRAND_KEYS = new Set(['brand', 'manufacturer', 'market', 'models']);
const SOURCE_KEYS = new Set([
  'id',
  'brand',
  'manufacturer',
  'source_url',
  'retrieved_at',
  'snapshot',
  'terms',
]);
const SNAPSHOT_KEYS = new Set(['file', 'sha256', 'bytes', 'lines']);
const TERMS_KEYS = new Set(['reading', 'checked_at', 'note']);
const FORBIDDEN_EXTENSIONS = new Set(['.txt', '.html', '.htm', '.pdf']);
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
const MARKUP = /<(!doctype|html|div|script|body)\b/i;
const CURRENCY = /\bEGP\b|ج\.م|جنيه|\bLE\s?\d/i;
const AMOUNT = /\b\d{1,3}(,\d{3})+\b/;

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

/* ---------- no page text, no prices, no markup in the tree ---------- */
function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(path));
    else out.push(path);
  }
  return out;
}

const treeFiles = existsSync(DATA) ? walk(DATA) : [];
check('data/egypt holds files', treeFiles.length > 0, `${treeFiles.length} file(s)`);
check(
  'there is no snapshots/ directory: the page text is not in the repository',
  !existsSync(join(DATA, 'snapshots')),
  'data/egypt/snapshots exists',
);
const textFiles = treeFiles.filter((f) => FORBIDDEN_EXTENSIONS.has(f.slice(f.lastIndexOf('.'))));
check(
  'no page text, HTML or PDF is stored under data/egypt',
  textFiles.length === 0,
  textFiles.map((f) => relative(ROOT, f)).join(', '),
);
const scanned = [...treeFiles, ...(existsSync(REPORT) ? [REPORT] : [])];
const markup = [];
const currency = [];
const amounts = [];
for (const path of scanned) {
  const body = readFileSync(path, 'utf8');
  const rel = relative(ROOT, path);
  if (MARKUP.test(body)) markup.push(rel);
  if (CURRENCY.test(body)) currency.push(rel);
  /* Amounts are refused in the dataset files only: prose may cite a year or a count. */
  if (path.startsWith(DATA) && AMOUNT.test(body)) amounts.push(rel);
}
check('no HTML marker in the dataset or the report', markup.length === 0, markup.join(', '));
check(
  'no currency code (EGP, ج.م, جنيه) in the dataset or the report',
  currency.length === 0,
  currency.join(', '),
);
check('no thousand-separated amount in the dataset', amounts.length === 0, amounts.join(', '));

/* ---------- the manifest ---------- */
let registry = null;
try {
  registry = JSON.parse(readFileSync(join(DATA, 'sources.json'), 'utf8'));
} catch (error) {
  check('data/egypt/sources.json parses', false, String(error));
}

const sources = registry?.sources ?? [];
const sourceById = new Map();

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
    `${label}: source_url is https`,
    typeof source.source_url === 'string' && source.source_url.startsWith('https://'),
    source.source_url ?? 'missing',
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
  const termsUnknown = unknownKeys(source.terms ?? {}, TERMS_KEYS);
  check(
    `${label}: terms carry no unknown keys`,
    termsUnknown.length === 0,
    termsUnknown.join(', '),
  );

  const snapshot = source.snapshot ?? {};
  const snapshotUnknown = unknownKeys(snapshot, SNAPSHOT_KEYS);
  check(
    `${label}: the snapshot manifest has no unknown keys`,
    snapshotUnknown.length === 0,
    snapshotUnknown.join(', ') || 'ok',
  );
  check(
    `${label}: the snapshot is named outside the repository`,
    typeof snapshot.file === 'string' &&
      snapshot.file.length > 0 &&
      !snapshot.file.startsWith('data/') &&
      !snapshot.file.includes('..'),
    snapshot.file ?? 'missing',
  );
  check(
    `${label}: the snapshot carries a SHA-256 of the external file`,
    typeof snapshot.sha256 === 'string' && /^[0-9a-f]{64}$/.test(snapshot.sha256),
    snapshot.sha256 ?? 'missing',
  );
  check(
    `${label}: the snapshot byte count is a positive integer`,
    Number.isInteger(snapshot.bytes) && snapshot.bytes > 0,
    String(snapshot.bytes ?? 'missing'),
  );
  check(
    `${label}: the snapshot line count is a positive integer`,
    Number.isInteger(snapshot.lines) && snapshot.lines > 0,
    String(snapshot.lines ?? 'missing'),
  );
  sourceById.set(source.id, source);
}

/* ---------- the model rows ---------- */
const modelFiles = existsSync(join(DATA, 'models'))
  ? readdirSync(join(DATA, 'models'))
      .filter((f) => f.endsWith('.json'))
      .sort()
  : [];
check('there is at least one brand file', modelFiles.length > 0, `${modelFiles.length} file(s)`);

const seenSlugs = new Map();
const seenNames = new Map();
const modelRows = [];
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
    const evidence = model.evidence ?? {};
    const evidenceUnknown = unknownKeys(evidence, EVIDENCE_KEYS);
    check(
      `${label}: the evidence anchor has no unknown keys`,
      evidenceUnknown.length === 0,
      evidenceUnknown.join(', ') || 'ok',
    );
    check(
      `${label}: the evidence kind is known`,
      EVIDENCE_KINDS.has(evidence.kind),
      evidence.kind ?? 'missing',
    );
    if (evidence.kind === 'title') {
      check(
        `${label}: a page-title citation carries no line number`,
        evidence.line === null,
        String(evidence.line),
      );
    } else {
      check(
        `${label}: the evidence line is inside the snapshot the manifest describes`,
        Number.isInteger(evidence.line) &&
          evidence.line >= 1 &&
          evidence.line <= (source.snapshot?.lines ?? 0),
        `${evidence.line} of ${source.snapshot?.lines ?? 0}`,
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
    modelRows.push({ model, source, rel });
  }
}

/* ---------- the external snapshots, when they are at hand ---------- */
let snapshotSummary = null;
if (snapshotsAt) {
  if (!existsSync(snapshotsAt)) {
    check('--verify-snapshots needs a directory that exists', false, snapshotsAt);
  } else {
    let matched = 0;
    let named = 0;
    for (const [id, source] of sourceById) {
      const path = join(snapshotsAt, basename(source.snapshot.file));
      if (!existsSync(path)) {
        check(`source ${id}: the external snapshot is present`, false, path);
        continue;
      }
      const raw = readFileSync(path);
      const text = raw.toString('utf8');
      const lines = text.split('\n');
      const digest = createHash('sha256').update(raw).digest('hex');
      check(
        `source ${id}: the external snapshot matches the manifest's SHA-256`,
        digest === source.snapshot.sha256,
        digest,
      );
      check(
        `source ${id}: the external snapshot has the manifest's size`,
        raw.length === source.snapshot.bytes && lines.length === source.snapshot.lines,
        `${raw.length} bytes, ${lines.length} lines`,
      );
      check(
        `source ${id}: the external snapshot was fetched from the url the manifest names`,
        lines.some((l) => l.startsWith('# url:') && l.slice(6).trim() === source.source_url),
        source.source_url,
      );
      matched += 1;
    }
    for (const { model, source, rel } of modelRows) {
      const path = join(snapshotsAt, basename(source.snapshot.file));
      if (!existsSync(path)) continue;
      const lines = readFileSync(path, 'utf8').split('\n');
      const evidence = model.evidence ?? {};
      const haystack =
        evidence.kind === 'title'
          ? (lines.find((l) => l.startsWith('# page_title:')) ?? '')
          : (lines[evidence.line - 1] ?? '');
      const found = haystack.toLowerCase().includes(String(model.name).toLowerCase());
      if (!found)
        check(
          `${rel}: ${model.name}: the name is on the line the anchor names`,
          false,
          haystack.trim().slice(0, 80),
        );
      named += found ? 1 : 0;
    }
    check(
      'every model name is on the line its anchor names',
      named === modelCount,
      `${named} of ${modelCount}`,
    );
    snapshotSummary = { directory: snapshotsAt, snapshots_verified: matched };
    check(
      'every source has an external snapshot',
      matched === sourceById.size,
      `${matched} of ${sourceById.size}`,
    );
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
  snapshots: snapshotSummary,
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
  if (report.snapshots) {
    console.log(
      `  external snapshots: ${report.snapshots.snapshots_verified} of ${report.sources} re-hashed from ${report.snapshots.directory}`,
    );
  }
  if (report.database) {
    console.log(
      `  database: ${report.database.first_run_inserted} inserted on the first run, ${report.database.second_run_inserted} on the second`,
    );
  }
  for (const [brand, n] of Object.entries(perBrand).sort())
    console.log(`    ${brand.padEnd(12)} ${n}`);
}

process.exit(failed.length === 0 ? 0 : 1);
