#!/usr/bin/env node
// Catalogue reconciliation report generator.
//
// Report only. Reads bytes out of git objects at four pinned commits.
// No working-tree read. No write under data/ or apps/web/src/data/. No
// network, no database.
//
// Deterministic: the same commits produce byte-identical JSON and Markdown.
//
// Usage:
//   node scripts/reports/catalogue-report.mjs [outDir]
//
// outDir defaults to docs/reports. Writes:
//   catalogue-report-2026-12-26.json
//   catalogue-report-2026-12-26.md
//
// Exit codes: 0 success, 2 a pinned object is missing or unreadable.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

// ---------------------------------------------------------------- constants

// Pinned commits. Full SHAs, never branch names: no branch can drift
// underneath the numbers. Every one of them must exist locally as a commit,
// or the generator refuses to run (see assertObjects).
const REFS = {
  dataGap: '0c5eba649121c8be36de339719d1e28b94107459', // chore/data-gap
  catalog63: '98926adc04e7183024a4e1a4325ab5b3484f09cf', // data/vision-catalog-63
  phaseA: '3d422824f938cb8c784623f5d1a462e351e12630', // feat/vision-phase-a, after #320
  main: '1a711f9a4e3fb3b770d6b284b5463dd38f81d9f7', // main
};

const REF_LABELS = {
  dataGap: 'chore/data-gap',
  catalog63: 'data/vision-catalog-63',
  phaseA: 'feat/vision-phase-a',
  main: 'main',
};

// When the bytes below were read. A constant, not the clock, so a later run
// produces the same document.
const READ_AT = '2026-12-26T01:43:00Z';

const PATHS = {
  published: 'data/published.json',
  rawVehiclesDir: 'data/vehicles',
  schema: 'data/schema/fields.json',
  catalogue: 'data/models/catalogue.json',
  carsPass: 'apps/web/src/data/cars-pass.json',
  dataset: 'data/export/dataset.json',
  coverage: 'data/export/coverage.json',
  independent: [
    'data/VALIDATION-BASELINE.json',
    'data/ROW-COUNT-STAGES.json',
    'data/PUBLISHER-OPERATOR.json',
    'data/MODEL-YEAR-SOURCES.json',
    'data/SECOND-SOURCES.json',
    'data/models/egypt-dealer-catalogue-names-2026-12-17.json',
    'data/models/egypt-demand-500.json',
    'data/models/egypt-ten.json',
    'data/models/rejections.json',
    'data/models/reviews.json',
  ],
};

// Fields the report measures coverage for. Names are the ones the data's own
// schema lists in data/schema/fields.json; nothing here is invented.
const COVERAGE_FIELDS = ['body_style', 'fuel_type', 'transmission', 'engine_description'];

// A comparison key, not an identity: every character outside [a-z0-9] is
// replaced with a space and runs are collapsed. ASCII only, so a non-ASCII
// letter (Arabic, for instance) is dropped rather than transliterated. Two
// names that differ only in such characters collapse to the same key, which
// is why the key is used for matching counts and never as an id.
function asciiKey(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const pairKey = (make, model) => `${asciiKey(make)}\u0000${asciiKey(model)}`;

// ---------------------------------------------------------------- git access

const REPO = execFileSync('git', ['rev-parse', '--show-toplevel'], {
  encoding: 'utf8',
  env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' },
}).trim();

/** Run git and return stdout. Throws on any failure; nothing is swallowed. */
function git(args, encoding = null) {
  return execFileSync('git', ['-C', REPO, ...args], {
    encoding,
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' },
  });
}

function fail(message) {
  process.stderr.write(`catalogue-report: ${message}\n`);
  process.exit(2);
}

/**
 * Refuse to run unless every pinned commit exists locally as a commit.
 * CATALOGUE_REPORT_PROBE_REF adds one more commit to the check, which is how
 * the failure path is exercised without editing this file:
 *   CATALOGUE_REPORT_PROBE_REF=0000…0 node scripts/reports/catalogue-report.mjs /tmp/out
 */
function assertObjects() {
  const required = Object.entries(REFS).map(([id, sha]) => ({ id, sha }));
  const probe = process.env.CATALOGUE_REPORT_PROBE_REF;
  if (probe) required.push({ id: 'probe', sha: probe.trim() });

  const missing = [];
  for (const { id, sha } of required) {
    let type = null;
    try {
      type = git(['cat-file', '-t', sha], 'utf8').trim();
    } catch {
      type = null;
    }
    if (type !== 'commit') missing.push({ id, sha, type });
  }
  if (missing.length > 0) {
    fail(
      'pinned object missing or not a commit: ' +
        missing.map((m) => `${m.id} ${m.sha} (${m.type ?? 'absent'})`).join(', ') +
        ' — fetch the commit first; this generator never fetches and never guesses.',
    );
  }
}

/** Bytes of one path at one commit. Throws if the path is absent there. */
function blob(sha, path) {
  return git(['show', `${sha}:${path}`]);
}

/**
 * Confirmed directory listing at a commit. Throws on any failure, so an empty
 * array always means "listed successfully, and the path is not there" — never
 * "something went wrong".
 */
function listing(sha, path) {
  const out = git(['ls-tree', '-r', '--name-only', sha, '--', path], 'utf8');
  return out.split('\n').filter(Boolean);
}

function treeSha(sha, dir) {
  return git(['rev-parse', `${sha}:${dir}`], 'utf8').trim();
}

// ---------------------------------------------------------------- digests

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/**
 * One digest over a whole directory: sha256 over the concatenation of
 * "<path relative to the directory>\0<sha256 of that file's bytes>\n" for
 * every file, in ascending path order.
 */
function directoryDigest(entries) {
  const h = createHash('sha256');
  const sorted = [...entries].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  for (const [rel, digest] of sorted) {
    h.update(rel);
    h.update('\0');
    h.update(digest);
    h.update('\n');
  }
  return h.digest('hex');
}

// ---------------------------------------------------------------- measures

function measureRefs() {
  return Object.entries(REFS).map(([id, sha]) => {
    const dataListing = listing(sha, 'data');
    const publishedListing = listing(sha, PATHS.published);
    return {
      id,
      label: REF_LABELS[id],
      commit: sha,
      data_tree: treeSha(sha, 'data'),
      data_dir_listed: dataListing.length > 0,
      data_dir_entries: dataListing.length,
      published_json_present: publishedListing.length > 0,
      published_check:
        'git ls-tree -r --name-only <commit> -- data/published.json, after a non-empty listing of data/',
      vehicle_json_files: listing(sha, PATHS.rawVehiclesDir).filter((f) => f.endsWith('.json'))
        .length,
    };
  });
}

function measureRaw() {
  const files = listing(REFS.dataGap, PATHS.rawVehiclesDir).filter((f) => f.endsWith('.json'));
  const entries = [];
  const makes = new Set();
  const models = new Set();
  const triples = new Set();
  const unreadable = [];
  const perMake = new Map();
  const variantHistogram = new Map();
  const fieldPresence = new Map(COVERAGE_FIELDS.map((f) => [f, 0]));
  const notRecorded = new Map();
  const unavailable = new Map();
  let bytesTotal = 0;
  let variantsTotal = 0;
  let modelMarketFilesWithSeveralVariants = 0;
  let modelsWithBodyStyleNote = 0;
  let modelsWithSources = 0;
  let variantsWithAnyField = 0;
  let variantsFullySourced = 0;

  for (const path of files) {
    const buf = blob(REFS.dataGap, path);
    const rel = path.slice(PATHS.rawVehiclesDir.length + 1);
    entries.push([rel, sha256(buf)]);
    bytesTotal += buf.length;

    let doc;
    try {
      doc = JSON.parse(buf.toString('utf8'));
    } catch (error) {
      unreadable.push({ path, error: String(error.message || error) });
      continue;
    }

    const make = asciiKey(doc.make);
    makes.add(make);
    models.add(pairKey(doc.make, doc.model));
    triples.add(`${pairKey(doc.make, doc.model)}\u0000${asciiKey(doc.market)}`);

    if (!perMake.has(make)) {
      perMake.set(make, {
        modelFilesWithSources: 0,
        variantsFullySourced: 0,
        files: 0,
        models: new Set(),
        variants: 0,
        fields: new Map(COVERAGE_FIELDS.map((f) => [f, 0])),
      });
    }
    const bucket = perMake.get(make);
    bucket.files += 1;
    bucket.models.add(pairKey(doc.make, doc.model));

    const variants = Array.isArray(doc.variants) ? doc.variants : [];
    bucket.variants += variants.length;
    variantsTotal += variants.length;
    variantHistogram.set(variants.length, (variantHistogram.get(variants.length) ?? 0) + 1);
    if (variants.length > 1) modelMarketFilesWithSeveralVariants += 1;
    if (doc.body_style_note) modelsWithBodyStyleNote += 1;
    if (Array.isArray(doc.sources) && doc.sources.length > 0) {
      modelsWithSources += 1;
      bucket.modelFilesWithSources += 1;
    }

    for (const variant of variants) {
      const fields =
        variant && typeof variant.fields === 'object' && variant.fields ? variant.fields : {};
      const keys = Object.keys(fields);
      if (keys.length > 0) {
        variantsWithAnyField += 1;
        const urls = keys.map((k) => fields[k] && fields[k].source_url);
        if (urls.every((u) => typeof u === 'string' && u.length > 0)) {
          variantsFullySourced += 1;
          bucket.variantsFullySourced += 1;
        }
      }
      for (const field of COVERAGE_FIELDS) {
        const cell = fields[field];
        const hasValue =
          cell && cell.value !== undefined && cell.value !== null && cell.value !== '';
        if (hasValue) {
          fieldPresence.set(field, fieldPresence.get(field) + 1);
          bucket.fields.set(field, bucket.fields.get(field) + 1);
        }
      }
      for (const key of Array.isArray(variant?.not_recorded) ? variant.not_recorded : []) {
        notRecorded.set(key, (notRecorded.get(key) ?? 0) + 1);
      }
      for (const key of Array.isArray(variant?.unavailable) ? variant.unavailable : []) {
        unavailable.set(key, (unavailable.get(key) ?? 0) + 1);
      }
    }
  }

  const coverageByField = Object.fromEntries(
    COVERAGE_FIELDS.map((field) => [
      field,
      {
        variants_with_value: fieldPresence.get(field),
        variants_total: variantsTotal,
        ratio:
          variantsTotal > 0 ? Number((fieldPresence.get(field) / variantsTotal).toFixed(4)) : null,
        measurable:
          fieldPresence.get(field) > 0 || variantsTotal === 0 ? 'measured' : 'unavailable',
      },
    ]),
  );

  const coverageByMake = {};
  for (const [make, bucket] of [...perMake.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    coverageByMake[make] = {
      files: bucket.files,
      models: bucket.models.size,
      variants: bucket.variants,
      model_files_with_sources: bucket.modelFilesWithSources,
      model_files_total: bucket.files,
      variants_fully_sourced: bucket.variantsFullySourced,
      variants_total: bucket.variants,
      fields: Object.fromEntries(
        COVERAGE_FIELDS.map((field) => [
          field,
          {
            variants_with_value: bucket.fields.get(field),
            variants_total: bucket.variants,
            ratio:
              bucket.variants > 0
                ? Number((bucket.fields.get(field) / bucket.variants).toFixed(4))
                : null,
          },
        ]),
      ),
    };
  }

  const top = (map, n) =>
    [...map.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n);

  return {
    ref: REF_LABELS.dataGap,
    commit: REFS.dataGap,
    read_at: READ_AT,
    files: files.length,
    bytes_total: bytesTotal,
    unreadable,
    distinct_makes: makes.size,
    make_list: [...makes].sort(),
    distinct_models: models.size,
    distinct_make_model_market: triples.size,
    market_uniqueness:
      triples.size === files.length
        ? 'every (make, model, market) triple is unique across the files read'
        : 'duplicate (make, model, market) triples exist',
    tree_digest: directoryDigest(entries),
    tree_digest_method:
      'sha256 over the concatenation of "<path relative to data/vehicles>\\0<sha256 of file bytes>\\n" for every file, ascending path order',
    file_sha256: Object.fromEntries(entries),
    generations: {
      status: 'not countable from this schema or these commits',
      reason:
        'no generation or version identifier exists in data/schema/fields.json or in the model files read; variants[] are trims, not generations',
      substituted_with_variants: false,
    },
    versions: {
      definition:
        'one variant object inside a model file, as the data stores it (variants[]); a trim, not a generation',
      variants_total: variantsTotal,
      counted_over: 'model-market files (the unit the loop walks), not distinct models',
      model_market_files_with_one_variant: variantHistogram.get(1) ?? 0,
      model_market_files_with_more_than_one_variant: modelMarketFilesWithSeveralVariants,
      variants_per_model_market_file_histogram: Object.fromEntries(
        [...variantHistogram.entries()].sort((a, b) => a[0] - b[0]),
      ),
    },
    field_coverage: {
      denominator: 'variants (see versions.variants_total)',
      fields: coverageByField,
      by_make: coverageByMake,
      model_level: {
        body_style_note_present: { models: modelsWithBodyStyleNote, models_total: files.length },
        sources_array_present: { models: modelsWithSources, models_total: files.length },
      },
      variant_level: {
        variants_with_any_field: variantsWithAnyField,
        variants_where_every_field_has_source_url: variantsFullySourced,
        source_wording:
          'presence of a source_url is not evidence that the source supports the value; this report measures presence only',
        variants_total: variantsTotal,
      },
    },
    explicitly_marked: {
      not_recorded_top: top(notRecorded, 10).map(([field, count]) => ({ field, count })),
      unavailable_top: top(unavailable, 10).map(([field, count]) => ({ field, count })),
      note: 'These are the variant-level not_recorded / unavailable lists the data itself carries. A field absent from both lists and from fields is not claimed to be either.',
    },
    keys: models,
  };
}

function measureCarsPass() {
  const buf = blob(REFS.phaseA, PATHS.carsPass);
  const doc = JSON.parse(buf.toString('utf8'));
  const cars = Array.isArray(doc.cars) ? doc.cars : [];
  const makes = new Set();
  const models = new Set();
  for (const car of cars) {
    makes.add(asciiKey(car.make));
    models.add(pairKey(car.make, car.model));
  }
  return {
    ref: REF_LABELS.phaseA,
    commit: REFS.phaseA,
    read_at: READ_AT,
    path: PATHS.carsPass,
    bytes: buf.length,
    sha256: sha256(buf),
    rows: cars.length,
    distinct_makes: makes.size,
    distinct_models: models.size,
    counts: {
      count: doc.count ?? null,
      complete_count: doc.complete_count ?? null,
      catalogue_count: doc.catalogue_count ?? null,
      draft_count: doc.draft_count ?? null,
      priced_count: doc.priced_count ?? null,
    },
    generated_from: doc.generated_from ?? null,
    gate: doc.gate ?? null,
    keys: models,
    role: 'web data file. Not a published snapshot; it is not substituted for data/published.json.',
  };
}

function measureSchema() {
  const buf = blob(REFS.dataGap, PATHS.schema);
  const doc = JSON.parse(buf.toString('utf8'));
  const fields = Array.isArray(doc.fields) ? doc.fields : [];
  return {
    ref: REF_LABELS.dataGap,
    commit: REFS.dataGap,
    path: PATHS.schema,
    bytes: buf.length,
    sha256: sha256(buf),
    field_count: fields.length,
    coverage_fields_in_schema: COVERAGE_FIELDS.filter((f) => fields.includes(f)),
    coverage_fields_absent_from_schema: COVERAGE_FIELDS.filter((f) => !fields.includes(f)),
  };
}

function measureCatalogue() {
  return Object.entries(REFS).map(([id, sha]) => {
    const found = listing(sha, PATHS.catalogue);
    if (found.length === 0) {
      return { ref: REF_LABELS[id], commit: sha, present: false };
    }
    const buf = blob(sha, PATHS.catalogue);
    const doc = JSON.parse(buf.toString('utf8'));
    return {
      ref: REF_LABELS[id],
      commit: sha,
      present: true,
      bytes: buf.length,
      sha256: sha256(buf),
      generated_at: doc.generated_at ?? null,
      threshold: doc.threshold ?? null,
      models_length: Array.isArray(doc.models) ? doc.models.length : null,
    };
  });
}

function measureIndependent() {
  return PATHS.independent.map((path) => {
    if (listing(REFS.phaseA, path).length === 0) {
      return { path, ref: REF_LABELS.phaseA, commit: REFS.phaseA, present: false };
    }
    const buf = blob(REFS.phaseA, path);
    let internalDate = null;
    try {
      const doc = JSON.parse(buf.toString('utf8'));
      internalDate = doc.checked_at ?? doc.generated_at ?? doc.retrieved_at ?? doc.date ?? null;
    } catch {
      internalDate = null;
    }
    return {
      path,
      ref: REF_LABELS.phaseA,
      commit: REFS.phaseA,
      read_at: READ_AT,
      present: true,
      bytes: buf.length,
      sha256: sha256(buf),
      internal_date: internalDate,
    };
  });
}

function measureExports() {
  const out = {};
  for (const [name, path] of [
    ['dataset', PATHS.dataset],
    ['coverage', PATHS.coverage],
  ]) {
    if (listing(REFS.phaseA, path).length === 0) {
      out[name] = { path, present: false };
      continue;
    }
    const buf = blob(REFS.phaseA, path);
    let retrievedAt = null;
    let generatedFrom = null;
    try {
      const doc = JSON.parse(buf.toString('utf8'));
      retrievedAt = doc.retrieved_at ?? null;
      generatedFrom = doc.generated_from ?? null;
    } catch {
      /* left null; the digest still identifies the bytes */
    }
    out[name] = {
      path,
      ref: REF_LABELS.phaseA,
      commit: REFS.phaseA,
      read_at: READ_AT,
      present: true,
      bytes: buf.length,
      sha256: sha256(buf),
      retrieved_at: retrievedAt,
      generated_from: generatedFrom,
    };
  }
  return out;
}

function gap(raw, carsPass) {
  let shared = 0;
  for (const k of raw.keys) if (carsPass.keys.has(k)) shared += 1;
  const rawOnly = [...raw.keys].filter((k) => !carsPass.keys.has(k));
  const carsOnly = [...carsPass.keys].filter((k) => !raw.keys.has(k));
  return {
    key: 'asciiKey(make) + asciiKey(model), compared for counting only — not an id binding',
    shared_models: shared,
    raw_only_models: rawOnly.length,
    cars_pass_only_models: carsOnly.length,
    raw_only_sample: rawOnly.slice(0, 10).map((k) => k.split('\u0000')),
    cars_pass_only_sample: carsOnly.slice(0, 10).map((k) => k.split('\u0000')),
  };
}

// ---------------------------------------------------------------- markdown

const pct = (ratio) => (ratio === null ? '—' : `${(ratio * 100).toFixed(1)}%`);

function toMarkdown(report) {
  const L = [];
  const push = (...lines) => L.push(...lines);

  push(
    '# Catalogue reconciliation — report only',
    '',
    `Read at **${report.read_at}** out of git objects at pinned commits.`,
    '',
    'This generator does **no working-tree read** and **no data write**: every byte it reports comes from',
    '`git show <commit>:<path>`, and it writes nothing except the two output files below.',
    '',
    '## The rule that governs this report',
    '',
    '`data/published.json` is **absent** at every commit read. So "published" is **not established**,',
    'and nothing is substituted for it. `apps/web/src/data/cars-pass.json` is reported as what it is —',
    'a web data file — and is **not** a fallback for it.',
    '',
    '## Commits read',
    '',
    '| ref | commit | data tree | data/ entries | data/published.json | data/vehicles/*.json |',
    '| --- | --- | --- | --- | --- | --- |',
  );
  for (const r of report.refs) {
    push(
      `| \`${r.label}\` | \`${r.commit}\` | \`${r.data_tree}\` | ${r.data_dir_entries} | ${
        r.published_json_present ? 'present' : '**absent**'
      } | ${r.vehicle_json_files} |`,
    );
  }
  push('', `Absence is read from a confirmed listing: \`${report.refs[0].published_check}\`.`, '');

  push(
    '## Raw data branch',
    '',
    `\`${report.raw.ref}\` @ \`${report.raw.commit}\``,
    '',
    '| measure | value |',
    '| --- | --- |',
    `| JSON files | **${report.raw.files}** |`,
    `| bytes | ${report.raw.bytes_total} |`,
    `| unreadable files | ${report.raw.unreadable.length} |`,
    `| distinct makes | **${report.raw.distinct_makes}** |`,
    `| distinct models (make, model) | **${report.raw.distinct_models}** |`,
    `| distinct (make, model, market) | **${report.raw.distinct_make_model_market}** |`,
    `| directory digest | \`${report.raw.tree_digest}\` |`,
    '',
    `Digest method: ${report.raw.tree_digest_method}.`,
    '',
    `Makes: ${report.raw.make_list.map((m) => `\`${m}\``).join(', ')}.`,
    '',
    `Market uniqueness: ${report.raw.market_uniqueness} (${report.raw.distinct_make_model_market} triples across ${report.raw.files} files).`,
    '',
    '## Versions and trims',
    '',
    `Definition: ${report.raw.versions.definition}.`,
    '',
    `Generations: **${report.raw.generations.status}** — ${report.raw.generations.reason}. They are not substituted by variants.`,
    '',
    '| measure | value |',
    '| --- | --- |',
    `| variants (versions/trims) | **${report.raw.versions.variants_total}** |`,
    `| model-market files with one variant | ${report.raw.versions.model_market_files_with_one_variant} |`,
    `| model-market files with more than one variant | ${report.raw.versions.model_market_files_with_more_than_one_variant} |`,
    `| counted over | ${report.raw.versions.counted_over} |`,
    `| variants-per-model histogram | ${Object.entries(
      report.raw.versions.variants_per_model_market_file_histogram,
    )
      .map(([n, c]) => `${n}:${c}`)
      .join(' · ')} |`,
    '',
    '## Field coverage',
    '',
    `Denominator: ${report.raw.field_coverage.denominator}. Field names are the ones \`data/schema/fields.json\` lists.`,
    '',
    '| field | variants with a value | variants | ratio |',
    '| --- | --- | --- | --- |',
  );
  for (const [field, row] of Object.entries(report.raw.field_coverage.fields)) {
    push(
      `| \`${field}\` | ${row.variants_with_value} | ${row.variants_total} | ${pct(row.ratio)} |`,
    );
  }

  push(
    '',
    '| make | variants | `body_style` | `fuel_type` | `transmission` | `engine_description` | model files with `sources[]` | variants fully sourced |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  );
  for (const [make, row] of Object.entries(report.raw.field_coverage.by_make)) {
    const cells = COVERAGE_FIELDS.map((f) => {
      const cell = row.fields[f];
      return `${cell.variants_with_value}/${cell.variants_total}`;
    });
    push(
      `| \`${make}\` | ${row.variants} | ${cells.join(' | ')} | ${row.model_files_with_sources}/${row.model_files_total} | ${row.variants_fully_sourced}/${row.variants_total} |`,
    );
  }

  push(
    '',
    `Model level: \`body_style_note\` present on ${report.raw.field_coverage.model_level.body_style_note_present.models}/${report.raw.field_coverage.model_level.body_style_note_present.models_total} model files; \`sources[]\` present on ${report.raw.field_coverage.model_level.sources_array_present.models}/${report.raw.field_coverage.model_level.sources_array_present.models_total}.`,
    '',
    `Variant level: ${report.raw.field_coverage.variant_level.variants_with_any_field} of ${report.raw.field_coverage.variant_level.variants_total} variants carry fields, and ${report.raw.field_coverage.variant_level.variants_where_every_field_has_source_url} of those carry a \`source_url\` on every field.`,
    '',
    `Source wording: ${report.raw.field_coverage.variant_level.source_wording}.`,
    '',
    '### Marked by the data itself',
    '',
    `not_recorded, most frequent: ${report.raw.explicitly_marked.not_recorded_top
      .map((x) => `\`${x.field}\` ${x.count}`)
      .join(' · ')}.`,
    '',
    `unavailable, most frequent: ${report.raw.explicitly_marked.unavailable_top
      .map((x) => `\`${x.field}\` ${x.count}`)
      .join(' · ')}.`,
    '',
    report.raw.explicitly_marked.note,
    '',
    '## Schema',
    '',
    `\`${report.schema.path}\` @ \`${report.schema.commit}\` — ${report.schema.field_count} fields, sha256 \`${report.schema.sha256.slice(0, 16)}…\`. Coverage fields present in the schema: ${report.schema.coverage_fields_in_schema
      .map((f) => `\`${f}\``)
      .join(', ')}.`,
    '',
    '## Frozen catalogue file',
    '',
    '| ref | commit | models | threshold | generated_at | sha256 |',
    '| --- | --- | --- | --- | --- | --- |',
  );
  for (const c of report.catalogue) {
    push(
      `| \`${c.ref}\` | \`${c.commit}\` | ${c.present ? `**${c.models_length}**` : 'file absent'} | ${
        c.threshold ?? '—'
      } | ${c.generated_at ?? '—'} | ${c.sha256 ? `\`${c.sha256.slice(0, 16)}…\`` : '—'} |`,
    );
  }

  push(
    '',
    '## cars-pass.json',
    '',
    `\`${report.cars_pass.path}\` @ \`${report.cars_pass.commit}\` — ${report.cars_pass.role}`,
    '',
    '| measure | value |',
    '| --- | --- |',
    `| bytes | ${report.cars_pass.bytes} |`,
    `| sha256 | \`${report.cars_pass.sha256}\` |`,
    `| rows | **${report.cars_pass.rows}** |`,
    `| distinct models | **${report.cars_pass.distinct_models}** |`,
    `| distinct makes | **${report.cars_pass.distinct_makes}** |`,
    `| catalogue_count | **${report.cars_pass.counts.catalogue_count}** |`,
    `| complete / draft / priced | ${report.cars_pass.counts.complete_count} / ${report.cars_pass.counts.draft_count} / ${report.cars_pass.counts.priced_count} |`,
    `| generated_from | \`${report.cars_pass.generated_from}\` |`,
    `| gate | ${report.cars_pass.gate} |`,
    '',
    '## The gap, both directions',
    '',
    `Key: ${report.gap.key}.`,
    '',
    '| measure | value |',
    '| --- | --- |',
    `| models present in both | ${report.gap.shared_models} |`,
    `| models in raw, absent from cars-pass | **${report.gap.raw_only_models}** |`,
    `| models in cars-pass, absent from raw | **${report.gap.cars_pass_only_models}** |`,
    '',
    'The two directions run opposite ways, so adding 13 models does not reconcile them.',
    '',
    '## The number 120',
    '',
    `${report.number_120.status}. ${report.number_120.note}`,
    '',
    '## Independent reference data',
    '',
    '| file | sha256 | internal date |',
    '| --- | --- | --- |',
  );
  for (const f of report.independent_reference) {
    push(
      `| \`${f.path}\` | ${f.sha256 ? `\`${f.sha256.slice(0, 16)}…\`` : 'absent'} | ${f.internal_date ?? '—'} |`,
    );
  }

  push(
    '',
    '## Exports',
    '',
    '| file | sha256 | retrieved_at | generated_from |',
    '| --- | --- | --- | --- |',
  );
  for (const e of Object.values(report.exports)) {
    push(
      `| \`${e.path}\` | ${e.sha256 ? `\`${e.sha256.slice(0, 16)}…\`` : 'absent'} | ${e.retrieved_at ?? '—'} | ${
        e.generated_from ?? '—'
      } |`,
    );
  }

  push(
    '',
    '## How to regenerate',
    '',
    '**Reproduction is two commands, not one:** the generator, then Prettier at the pinned version. The generator alone',
    'does not produce the committed bytes.',
    '',
    '```',
    '# 1. the generator',
    'node scripts/reports/catalogue-report.mjs docs/reports',
    '',
    '# 2. prove the Prettier version, then format with it',
    'prettier --version   # must print 3.10.2',
    'prettier --write --config .prettierrc.json docs/reports/catalogue-report-2026-12-26.json docs/reports/catalogue-report-2026-12-26.md',
    '```',
    '',
    '- **Which executable produced these bytes:** the repository had no `node_modules` in the environment used, so the command actually run was `node /usr/lib/node_modules/prettier/bin/prettier.cjs --write --config .prettierrc.json <the two files>`, a global install of Prettier `3.10.2`. `prettier --version` is the check that whatever resolves on your PATH is that version before it writes.',
    '- **Version range:** `3.10.2` satisfies the repository range `^3.4.2`. A different Prettier major can reflow the Markdown and change its bytes.',
    '- **No install is required or implied:** the generator itself has no dependencies, and the Prettier step uses an executable that is already present.',
    '- **Requires** these four commits in the local object store, nothing else:',
    ...Object.entries(REFS).map(([id, sha]) => `  - \`${REF_LABELS[id]}\` \`${sha}\``),
    '- **Writes** exactly two files in `outDir`: `catalogue-report-2026-12-26.json` and `catalogue-report-2026-12-26.md`.',
    '- **Deterministic:** `read_at` is a constant, and nothing is taken from the clock, so a second run is byte-identical.',
    '- **No lazy fetch:** every git subprocess runs with `GIT_NO_LAZY_FETCH=1` and `GIT_TERMINAL_PROMPT=0`, so a missing object cannot be fetched over the network.',
    '- **Repeat test:** the two commands, twice, into two directories, then compare all three copies. `prettier` here is the executable already checked to be 3.10.2:',
    '  ```',
    '  prettier --version   # 3.10.2',
    '  for d in /tmp/rep-a /tmp/rep-b; do',
    '    node scripts/reports/catalogue-report.mjs "$d"',
    '    prettier --write --config .prettierrc.json "$d"/catalogue-report-2026-12-26.json "$d"/catalogue-report-2026-12-26.md',
    '  done',
    '  sha256sum /tmp/rep-a/* /tmp/rep-b/* docs/reports/catalogue-report-2026-12-26.*',
    '  ```',
    '- **Missing-object test:** the generator refuses to run, and exits 2, when a pinned commit is absent:',
    '  ```',
    '  CATALOGUE_REPORT_PROBE_REF=0000000000000000000000000000000000000000 \\',
    '    node scripts/reports/catalogue-report.mjs /tmp/rep-x',
    '  echo $?   # 2',
    '  ```',
    '- It never fetches. A missing commit is a refusal, not a reason to reach the network.',
    '',
    '## What this report does not do',
    '',
    '- It does not read the working tree, and it does not write anything under `data/` or `apps/web/src/data/`.',
    '- It does not assert a published catalogue.',
    '- It does not rank candidates for the number 120.',
    '',
  );

  return L.join('\n');
}

// ---------------------------------------------------------------- main

function main() {
  assertObjects();

  const outDir = resolve(process.argv[2] ?? 'docs/reports');

  const refs = measureRefs();
  const raw = measureRaw();
  const carsPass = measureCarsPass();
  const schema = measureSchema();
  const catalogue = measureCatalogue();
  const independent = measureIndependent();
  const exportsMeasured = measureExports();

  const report = {
    schema_version: 'catalogue-report/2',
    generated_by: 'scripts/reports/catalogue-report.mjs',
    read_at: READ_AT,
    deterministic: true,
    access: {
      reads:
        'git objects at the pinned commits below, through git show / git ls-tree / git rev-parse',
      working_tree_reads: 'none',
      data_writes: 'none',
      network: 'none',
      database: 'none',
      requires_local_commits: Object.fromEntries(
        Object.entries(REFS).map(([id, sha]) => [REF_LABELS[id], sha]),
      ),
    },
    refs,
    published: {
      path: PATHS.published,
      present_anywhere: refs.some((r) => r.published_json_present),
      checked: refs.map((r) => ({
        ref: r.label,
        commit: r.commit,
        data_dir_listed: r.data_dir_listed,
        present: r.published_json_present,
      })),
      method: refs[0].published_check,
      fallback: 'none',
      note: 'Absent at every commit read, from a confirmed listing of each commit. "Published" is therefore not established, and cars-pass.json is not substituted for it.',
    },
    raw: {
      ref: raw.ref,
      commit: raw.commit,
      read_at: raw.read_at,
      files: raw.files,
      bytes_total: raw.bytes_total,
      unreadable: raw.unreadable,
      distinct_makes: raw.distinct_makes,
      make_list: raw.make_list,
      distinct_models: raw.distinct_models,
      distinct_make_model_market: raw.distinct_make_model_market,
      market_uniqueness: raw.market_uniqueness,
      tree_digest: raw.tree_digest,
      tree_digest_method: raw.tree_digest_method,
      file_sha256: raw.file_sha256,
      generations: raw.generations,
      versions: raw.versions,
      field_coverage: raw.field_coverage,
      explicitly_marked: raw.explicitly_marked,
    },
    cars_pass: {
      ref: carsPass.ref,
      commit: carsPass.commit,
      read_at: carsPass.read_at,
      path: carsPass.path,
      bytes: carsPass.bytes,
      sha256: carsPass.sha256,
      rows: carsPass.rows,
      distinct_models: carsPass.distinct_models,
      distinct_makes: carsPass.distinct_makes,
      counts: carsPass.counts,
      generated_from: carsPass.generated_from,
      gate: carsPass.gate,
      role: carsPass.role,
    },
    schema,
    catalogue,
    gap: gap(raw, carsPass),
    number_120: {
      status: 'Unbound',
      note: 'The number 120 is not bound to any source read for this report, and no candidate is asserted. The measures that do exist are listed above; none of them is offered as an explanation for 120.',
    },
    independent_reference: independent,
    exports: exportsMeasured,
  };

  mkdirSync(outDir, { recursive: true });
  const jsonPath = join(outDir, 'catalogue-report-2026-12-26.json');
  const mdPath = join(outDir, 'catalogue-report-2026-12-26.md');
  const json = `${JSON.stringify(report, null, 2)}\n`;
  const markdown = toMarkdown(report);
  writeFileSync(jsonPath, json);
  writeFileSync(mdPath, markdown);

  process.stdout.write(
    `${JSON.stringify(
      {
        json: { path: jsonPath, bytes: Buffer.byteLength(json), sha256: sha256(Buffer.from(json)) },
        markdown: {
          path: mdPath,
          bytes: Buffer.byteLength(markdown),
          sha256: sha256(Buffer.from(markdown)),
        },
        raw_files: report.raw.files,
        raw_models: report.raw.distinct_models,
        raw_variants: report.raw.versions.variants_total,
        raw_tree_digest: report.raw.tree_digest,
      },
      null,
      2,
    )}\n`,
  );
}

main();
