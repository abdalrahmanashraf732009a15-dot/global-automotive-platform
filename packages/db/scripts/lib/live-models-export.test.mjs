import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLiveModelsExport,
  LIVE_ALIASES_QUERY,
  LIVE_MODELS_ACTIVE_QUERY,
  LIVE_MODELS_DIRECT_YEARS_ACTIVE_QUERY,
  LIVE_MODELS_DIRECT_YEARS_QUERY,
  LIVE_MODELS_QUERY,
  parseLiveModelsExportArgs,
  readLiveModelsExport,
  validateLiveModelsExport,
} from './live-models-export.mjs';

const rows = [
  {
    brand_name: 'Fixture',
    brand_slug: 'fixture',
    model_id: '11111111-1111-4111-8111-111111111111',
    model_name: 'Fixture One',
    model_slug: 'fixture-one',
    body_style: 'suv',
    segment: 'compact',
    status: 'published',
    years: [2024, 2022, 2024, null],
    configurations: 3,
    brand_active: true,
    manufacturer_active: true,
    rejected_deprecated_configurations: 0,
    unknown_year_configurations: 0,
  },
  {
    brand_name: 'Fixture',
    brand_slug: 'fixture',
    model_id: '22222222-2222-4222-8222-222222222222',
    model_name: 'Fixture Two',
    model_slug: 'fixture-two',
    body_style: null,
    segment: null,
    status: 'draft',
    years: [],
    configurations: 0,
    brand_active: true,
    manufacturer_active: true,
    rejected_deprecated_configurations: 0,
    unknown_year_configurations: 0,
  },
];

test('export counts distinct models separately from configurations', () => {
  const document = buildLiveModelsExport(
    rows,
    [
      {
        brand_slug: 'fixture',
        model_slug: 'fixture-one',
        alias_name: 'Fixture Uno',
        alias_name_ar: null,
        alias_type: 'market_name',
        market: 'EG',
      },
    ],
    '2026-12-31T00:00:00.000Z',
  );
  assert.equal(document.internal, true);
  assert.deepEqual(document.counts, {
    brands: 1,
    brandsWithModels: 1,
    models: 2,
    configurations: 3,
    aliases: 1,
    modelYears: 2,
    modelsWithYears: 1,
    unknownYearConfigurations: 0,
    modelsUnderInactiveBrand: 0,
    modelsUnderInactiveManufacturer: 0,
    rejectedDeprecatedConfigurations: 0,
    modelsByStatus: { published: 1, draft: 1 },
    modelsByBodyStyle: { suv: 1, not_recorded: 1 },
  });
  assert.deepEqual(document.models[0].years, [2022, 2024]);
  assert.deepEqual(document.models[1].years, []);
  assert.equal(document.aliasesStatus, 'present');
  assert.match(document.aliasesReport, /table present; 1 active/);
  assert.equal(document.models[0].aliases[0].name, 'Fixture Uno');
  assert.deepEqual(document.models[1].aliases, []);
});

test('absent aliases table is reported, never guessed', () => {
  const document = buildLiveModelsExport(rows, null, '2026-12-31T00:00:00.000Z');
  assert.equal(document.aliasesTablePresent, false);
  assert.equal(document.aliasesStatus, 'absent');
  assert.match(document.aliasesReport, /0064 not applied.*must not be treated as empty/);
  assert.equal(document.counts.aliases, null);
});

test('the read runs in a read-only transaction and writes nothing', async () => {
  const queries = [];
  const client = {
    async query(sql) {
      queries.push(sql);
      if (sql.startsWith('SAVEPOINT'))
        throw Object.assign(new Error('no transaction'), { code: '25P01' });
      if (sql.includes('transaction_read_only')) return { rows: [{ read_only: 'on' }] };
      if (sql.includes('to_regclass')) return { rows: [{ present: false }] };
      if (sql === LIVE_MODELS_QUERY) return { rows };
      if (sql.includes('FROM public.brands')) return { rows: [{ slug: 'fixture' }] };
      return { rows: [] };
    },
  };
  const document = await readLiveModelsExport(client, '2026-12-31T00:00:00.000Z');
  assert.equal(document.counts.models, 2);
  assert.match(queries[0], /^SAVEPOINT vision_export_probe_/);
  assert.equal(queries[1], 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  assert.equal(queries.at(-1), 'COMMIT');
  assert.ok(
    queries.every((sql) => !/^\s*(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP)\b/i.test(sql)),
    'no writing statement reaches the live database',
  );
});

test('expected counts and duplicate slugs hard-fail', () => {
  const document = buildLiveModelsExport(rows, [], '2026-12-31T00:00:00.000Z', {
    brandSlugs: ['fixture', 'model-less'],
    migrationHead: '0067_example',
    appliedMigrations: ['0064_car_spec_nine_schema', '0067_example'],
    sourceLabel: 'production-db',
    environment: 'production',
    commit: 'a'.repeat(40),
    databaseFingerprint: 'b'.repeat(64),
  });
  assert.equal(document.counts.brands, 2);
  assert.equal(document.counts.brandsWithModels, 1);
  assert.equal(document.migrationHead, '0067_example');
  assert.equal(
    validateLiveModelsExport(document, { models: 2, brands: 2, configurations: 3 }),
    document,
  );
  assert.throws(
    () => validateLiveModelsExport(document, { models: 595 }),
    /models count 2 does not match expected 595/,
  );
  const duplicate = buildLiveModelsExport([rows[0], rows[0]], null, '2026-12-31T00:00:00.000Z');
  assert.throws(() => validateLiveModelsExport(duplicate), /duplicate brand\/model slugs/);
});

test('counts are recomputed from rows, never trusted', () => {
  const document = buildLiveModelsExport(rows, null, '2027-01-01T00:00:00.000Z', {
    brandSlugs: ['fixture', ...Array.from({ length: 60 }, (_, i) => `brand-${i}`)],
  });
  const lying = structuredClone(document);
  lying.counts.models = 595;
  lying.counts.configurations = 3063;
  assert.throws(
    () => validateLiveModelsExport(lying, { models: 595, brands: 61, configurations: 3063 }),
    /counts\.models 595 does not match 2 recomputed/,
  );
  const deleted = structuredClone(document);
  delete deleted.counts.models;
  assert.throws(() => validateLiveModelsExport(deleted), /counts\.models is required/);
  const dupId = structuredClone(document);
  dupId.models[1].modelId = dupId.models[0].modelId;
  dupId.models[1].modelSlug = 'another-slug';
  assert.throws(() => validateLiveModelsExport(dupId), /duplicate modelId/);
  const badConfigs = structuredClone(document);
  badConfigs.models[0].configurations = -1;
  assert.throws(() => validateLiveModelsExport(badConfigs), /configurations invalid/);
});

test('only active aliases enter current matching', () => {
  assert.match(LIVE_ALIASES_QUERY, /WHERE a\.status = 'active'/);
  assert.match(LIVE_ALIASES_QUERY, /JOIN public\.brands b ON b\.id = m\.brand_id/);
});

test('orphan aliases hard-fail validation', () => {
  const document = buildLiveModelsExport(
    rows,
    [{ brand_slug: 'missing', model_slug: 'missing', alias_name: 'Orphan' }],
    '2027-01-01T00:00:00.000Z',
  );
  assert.throws(() => validateLiveModelsExport(document), /refusing orphan aliases/);
});

test('distinct years are read through baseline and direct production-year links', () => {
  for (const query of [LIVE_MODELS_QUERY, LIVE_MODELS_DIRECT_YEARS_QUERY]) {
    assert.match(query, /array_agg\(DISTINCT py\.model_year ORDER BY py\.model_year\)/);
    assert.match(query, /FILTER \(WHERE py\.model_year IS NOT NULL AND vc\.id IS NOT NULL/);
  }
  assert.match(LIVE_MODELS_QUERY, /py\.generation_id = g\.id/);
  assert.match(LIVE_MODELS_DIRECT_YEARS_QUERY, /py\.model_id = m\.id/);
});

test('active export years require an active counted configuration', () => {
  for (const query of [LIVE_MODELS_ACTIVE_QUERY, LIVE_MODELS_DIRECT_YEARS_ACTIVE_QUERY]) {
    assert.match(
      query,
      /array_agg\(DISTINCT py\.model_year[\s\S]*vc\.lifecycle = 'active' AND t\.lifecycle = 'active'/,
    );
  }
});

test('read uses direct years and exports aliases when both tables/columns exist', async () => {
  const queries = [];
  const client = {
    async query(sql) {
      queries.push(sql);
      if (sql.startsWith('SAVEPOINT'))
        throw Object.assign(new Error('no transaction'), { code: '25P01' });
      if (sql.includes('transaction_read_only')) return { rows: [{ read_only: 'on' }] };
      if (sql.includes("'lifecycle'")) return { rows: [{ present: 2 }] };
      if (sql.includes('information_schema.columns')) return { rows: [{ present: true }] };
      if (sql.includes('to_regclass')) return { rows: [{ present: true }] };
      if (sql.includes("vc.lifecycle = 'active'")) return { rows };
      if (sql === LIVE_ALIASES_QUERY)
        return {
          rows: [
            {
              brand_slug: 'fixture',
              model_slug: 'fixture-one',
              alias_name: 'Fixture Uno',
              alias_name_ar: null,
              alias_type: 'market_name',
              market: 'EG',
            },
          ],
        };
      if (sql.includes('FROM public.brands')) return { rows: [{ brands: 1 }] };
      if (sql.includes('FROM public.pgmigrations')) return { rows: [{ name: '0064_example' }] };
      return { rows: [] };
    },
  };
  const document = await readLiveModelsExport(client, '2027-01-01T00:00:00.000Z');
  assert.ok(queries.some((sql) => sql.includes("vc.lifecycle = 'active'")));
  assert.ok(queries.includes(LIVE_ALIASES_QUERY));
  assert.deepEqual(document.models[0].years, [2022, 2024]);
  assert.equal(document.aliasesStatus, 'present');
  assert.equal(document.counts.aliases, 1);
});

test('read refuses production years whose model disagrees with their generation', async () => {
  const client = {
    async query(sql) {
      if (sql.startsWith('SAVEPOINT'))
        throw Object.assign(new Error('no transaction'), { code: '25P01' });
      if (sql.includes('transaction_read_only')) return { rows: [{ read_only: 'on' }] };
      if (sql.includes('information_schema.columns')) return { rows: [{ present: true }] };
      if (sql.includes('AS conflicts')) return { rows: [{ conflicts: 2 }] };
      return { rows: [] };
    },
  };
  await assert.rejects(
    readLiveModelsExport(client, '2027-01-01T00:00:00.000Z'),
    /disagrees with their generation/,
  );
});

test('validation refuses duplicate or unsorted years', () => {
  const document = buildLiveModelsExport(rows, null, '2027-01-01T00:00:00.000Z');
  document.models[0].years = [2024, 2024];
  assert.throws(() => validateLiveModelsExport(document), /not distinct sorted model years/);
});

test('export arguments are strict and provenance is recorded', () => {
  const parsed = parseLiveModelsExportArgs([
    '--out',
    'data/internal/x.json',
    '--source-label',
    'live-catalogue',
    '--environment',
    'production',
    '--commit',
    'a'.repeat(40),
    '--expect-models',
    '595',
    '--expect-brands',
    '61',
    '--expect-brands-with-models',
    '61',
    '--expect-configurations',
    '3063',
  ]);
  assert.deepEqual(parsed.expected, {
    models: 595,
    brands: 61,
    brandsWithModels: 61,
    configurations: 3063,
  });
  assert.throws(
    () =>
      parseLiveModelsExportArgs([
        '--expect-models',
        '595',
        '--expect-brands',
        '61',
        '--expect-configurations',
        '3063',
      ]),
    /--expect-brands-with-models is required/,
  );
  assert.equal(parsed.sourceLabel, 'live-catalogue');
  assert.throws(() => parseLiveModelsExportArgs(['--out', '--force']), /--out needs a value/);
  assert.throws(
    () =>
      parseLiveModelsExportArgs(['--out', 'data/internal/x.json', '--out', 'data/internal/y.json']),
    /duplicate option --out/,
  );
  assert.throws(() => parseLiveModelsExportArgs(['positional']), /unknown option positional/);
  for (const bad of ['0x253', '5.95e2', '595.0', '-1']) {
    assert.throws(() => parseLiveModelsExportArgs(['--expect-models', bad]), /whole number/, bad);
  }
  assert.throws(
    () => parseLiveModelsExportArgs(['--out', 'data/internal/x.json', '--source-label', 'live']),
    /--expect-models is required/,
  );
  const document = buildLiveModelsExport(rows, null, '2027-01-01T00:00:00.000Z', {
    sourceLabel: 'live-catalogue',
    environment: 'production',
    commit: 'a'.repeat(40),
    databaseFingerprint: 'b'.repeat(64),
    migrationHead: '0067_example',
    appliedMigrations: ['0001_a', '0067_example'],
  });
  assert.deepEqual(document.source, {
    label: 'live-catalogue',
    environment: 'production',
    commit: 'a'.repeat(40),
    databaseFingerprint: 'b'.repeat(64),
  });
  assert.deepEqual(document.appliedMigrations, ['0001_a', '0067_example']);
});

test('duplicate aliases hard-fail validation', () => {
  const alias = {
    brand_slug: 'fixture',
    model_slug: 'fixture-one',
    alias_name: 'Uno',
    alias_name_ar: null,
    alias_type: 'market_name',
    market: 'EG',
  };
  const document = buildLiveModelsExport(rows, [alias, alias], '2026-12-31T00:00:00.000Z');
  assert.throws(() => validateLiveModelsExport(document), /duplicate alias/);
});

test('normalized Arabic alias collisions hard-fail validation', () => {
  const document = buildLiveModelsExport(
    rows,
    [
      {
        brand_slug: 'fixture',
        model_slug: 'fixture-one',
        alias_name: 'Uno',
        alias_name_ar: 'كورولة',
        alias_type: 'market_name',
        market: 'EG',
      },
      {
        brand_slug: 'fixture',
        model_slug: 'fixture-two',
        alias_name: 'Dos',
        alias_name_ar: 'كوروله',
        alias_type: 'market_name',
        market: 'EG',
      },
    ],
    '2026-12-31T00:00:00.000Z',
  );
  assert.equal(document.models[0].aliases[0].normalizedNameAr, 'كوروله');
  assert.throws(() => validateLiveModelsExport(document), /normalized Arabic alias collision/);
});

test('export destination and metadata cannot leak the internal file', () => {
  const base = [
    '--source-label',
    'live',
    '--environment',
    'production',
    '--commit',
    'a'.repeat(40),
    '--expect-models',
    '595',
    '--expect-brands',
    '61',
    '--expect-brands-with-models',
    '61',
    '--expect-configurations',
    '3063',
  ];
  for (const out of [
    'apps/web/public/live.json',
    'apps/web/public/data/internal/live.json',
    '/tmp/x/data/internal/live.json',
    'x/data/internal/live.json',
    'live.json',
    'data/internal/../live.json',
    'data/internal/live.txt',
    'data\\internal\\live.json',
  ]) {
    assert.throws(() => parseLiveModelsExportArgs(['--out', out, ...base]), /data\/internal/, out);
  }
  assert.throws(
    () =>
      parseLiveModelsExportArgs([
        '--out',
        'data/internal/x.json',
        '--source-label',
        'postgres://u:p@h/db',
        '--environment',
        'production',
        '--commit',
        'a'.repeat(40),
        '--expect-models',
        '1',
        '--expect-brands',
        '1',
        '--expect-brands-with-models',
        '1',
        '--expect-configurations',
        '1',
      ]),
    /non-secret name/,
  );
});

test('alias brand mismatch and invalid years hard-fail instead of hiding', () => {
  assert.throws(
    () =>
      buildLiveModelsExport(
        rows,
        [
          {
            brand_slug: 'fixture',
            alias_brand_slug: 'other',
            model_slug: 'fixture-one',
            alias_name: 'Uno',
          },
        ],
        '2027-01-01T00:00:00.000Z',
      ),
    /carries brand other/,
  );
  assert.throws(
    () =>
      buildLiveModelsExport([{ ...rows[0], years: [0, 2024] }], null, '2027-01-01T00:00:00.000Z'),
    /invalid model year/,
  );
});

test('normalized alias collisions and missing provenance hard-fail', () => {
  const colliding = buildLiveModelsExport(
    rows,
    [
      {
        brand_slug: 'fixture',
        model_slug: 'fixture-one',
        alias_name: 'Uno!',
        alias_type: 'market_name',
      },
      {
        brand_slug: 'fixture',
        model_slug: 'fixture-two',
        alias_name: 'u n o',
        alias_type: 'market_name',
      },
    ],
    '2027-01-01T00:00:00.000Z',
  );
  assert.throws(() => validateLiveModelsExport(colliding), /normalized alias collision/);
  assert.throws(
    () =>
      parseLiveModelsExportArgs([
        '--out',
        'data/internal/x.json',
        '--source-label',
        'live',
        '--expect-models',
        '595',
        '--expect-brands',
        '61',
        '--expect-brands-with-models',
        '61',
        '--expect-configurations',
        '3063',
      ]),
    /--environment is required/,
  );
});

test('validation refuses inconsistent alias, distribution and unknown-year counts', () => {
  const doc = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z');
  assert.throws(
    () =>
      validateLiveModelsExport({
        ...doc,
        counts: { ...doc.counts, aliases: null },
        aliasesTablePresent: false,
        aliasesStatus: 'absent',
        models: doc.models.map((model, index) =>
          index === 0
            ? {
                ...model,
                aliases: [
                  {
                    name: 'Uno',
                    nameAr: null,
                    normalizedName: 'uno',
                    normalizedNameAr: null,
                    type: 'market_name',
                    market: null,
                  },
                ],
              }
            : model,
        ),
      }),
    /aliases count is null/,
  );
  assert.throws(
    () =>
      validateLiveModelsExport({
        ...doc,
        counts: { ...doc.counts, modelsByStatus: { published: 999 } },
      }),
    /modelsByStatus/,
  );
  assert.throws(
    () =>
      validateLiveModelsExport({
        ...doc,
        counts: {
          ...doc.counts,
          unknownYearConfigurations: doc.models[0].configurations + 1,
        },
        models: doc.models.map((model, index) =>
          index === 0 ? { ...model, unknownYearConfigurations: model.configurations + 1 } : model,
        ),
      }),
    /unknown-year count invalid/,
  );
});

test('validation refuses missing provenance and inconsistent migrations', () => {
  const meta = {
    sourceLabel: 'production-db',
    environment: 'production',
    commit: 'b'.repeat(40),
    appliedMigrations: ['0064_car_spec_nine_schema'],
    migrationHead: '0064_car_spec_nine_schema',
    databaseFingerprint: 'b'.repeat(64),
  };
  const good = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z', meta);
  assert.equal(validateLiveModelsExport(good), good);
  const noSource = structuredClone(good);
  noSource.source = { label: null, environment: null, commit: null };
  assert.throws(() => validateLiveModelsExport(noSource), /source\.label/);
  const fakeMigrations = structuredClone(good);
  fakeMigrations.appliedMigrations = ['9999_fake', '0001_a', '9999_fake'];
  fakeMigrations.migrationHead = '0001_a';
  assert.throws(() => validateLiveModelsExport(fakeMigrations), /appliedMigrations/);
  const wrongHead = structuredClone(good);
  wrongHead.migrationHead = '0067_example';
  assert.throws(() => validateLiveModelsExport(wrongHead), /migrationHead/);
  const aliasesNo0064 = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z', {
    ...meta,
    appliedMigrations: ['0063_active_catalogue_search'],
    migrationHead: '0063_active_catalogue_search',
  });
  assert.throws(() => validateLiveModelsExport(aliasesNo0064), /no 0064/);
  /* Absent migration provenance must not bypass the 0064 gate that a
     present-but-incomplete list fails. */
  const aliasesNoProvenance = structuredClone(good);
  aliasesNoProvenance.appliedMigrations = null;
  aliasesNoProvenance.migrationHead = null;
  assert.throws(() => validateLiveModelsExport(aliasesNoProvenance), /no 0064/);
  const absentBut0064 = structuredClone(good);
  absentBut0064.counts.aliases = null;
  absentBut0064.aliasesTablePresent = false;
  absentBut0064.aliasesStatus = 'absent';
  absentBut0064.aliasesReport =
    'model_aliases table absent (0064 not applied); aliases were not exported and must not be treated as empty';
  assert.throws(
    () => validateLiveModelsExport(absentBut0064),
    /schema and migration record disagree/,
  );
  const lyingReport = structuredClone(good);
  lyingReport.aliasesReport = 'model_aliases table absent; nothing exported';
  assert.throws(() => validateLiveModelsExport(lyingReport), /aliasesReport contradicts/);
  const future = structuredClone(good);
  future.exportedAt = '2999-01-01T00:00:00.000Z';
  assert.throws(() => validateLiveModelsExport(future), /in the future/);
});

test('alias identity collides across the latin and arabic fields', () => {
  const colliding = buildLiveModelsExport(
    rows,
    [
      {
        brand_slug: 'fixture',
        model_slug: 'fixture-one',
        alias_name: 'Uno',
        alias_type: 'market_name',
      },
      {
        brand_slug: 'fixture',
        model_slug: 'fixture-two',
        alias_name: 'Dos',
        alias_name_ar: 'uno',
        alias_type: 'market_name',
      },
    ],
    '2027-01-01T00:00:00.000Z',
  );
  assert.throws(() => validateLiveModelsExport(colliding), /alias collision/);
});

test('validation refuses a model row with missing identity fields', () => {
  const doc = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z');
  for (const field of ['modelId', 'brand', 'model', 'brandSlug', 'modelSlug', 'status']) {
    const broken = structuredClone(doc);
    delete broken.models[0][field];
    assert.throws(() => validateLiveModelsExport(broken), /identity field/);
  }
});

test('validation refuses a model whose normalized identity is empty', () => {
  const doc = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z');
  doc.models[0].model = '---';
  doc.models[0].modelSlug = '!!!';
  assert.throws(() => validateLiveModelsExport(doc), /not a plain slug|carries no identity/);
  const emptyBrand = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z');
  emptyBrand.models[0].brand = '---';
  assert.throws(() => validateLiveModelsExport(emptyBrand), /empty normalized identity/);
});

test('brand split by case and same-model Arabic aliases are judged by identity', () => {
  const split = buildLiveModelsExport(
    [
      {
        ...rows[0],
        brand_name: 'Citroen',
        brand_slug: 'citroen',
        model_name: 'One',
        model_slug: 'one',
      },
      {
        ...rows[1],
        brand_name: 'Citroën',
        brand_slug: 'citro-n',
        model_name: 'One',
        model_slug: 'one',
      },
    ],
    null,
    '2026-12-31T00:00:00.000Z',
  );
  assert.throws(() => validateLiveModelsExport(split), /normalized brand identity collision/);
  const sameModel = buildLiveModelsExport(
    rows,
    [
      {
        brand_slug: 'fixture',
        model_slug: 'fixture-one',
        alias_name: 'Uno',
        alias_name_ar: 'كورولة',
        alias_type: 'market_name',
        market: 'EG',
      },
      {
        brand_slug: 'fixture',
        model_slug: 'fixture-one',
        alias_name: 'Dos',
        alias_name_ar: 'كوروله',
        alias_type: 'market_name',
        market: 'SA',
      },
    ],
    '2026-12-31T00:00:00.000Z',
    {
      sourceLabel: 'production-db',
      environment: 'production',
      commit: 'a'.repeat(40),
      databaseFingerprint: 'b'.repeat(64),
      migrationHead: '0064_car_spec_nine_schema',
      appliedMigrations: ['0064_car_spec_nine_schema'],
    },
  );
  assert.equal(validateLiveModelsExport(sameModel), sameModel);
});

test('read refuses a writable caller transaction without settling it', async () => {
  const queries = [];
  const client = {
    async query(sql) {
      queries.push(sql);
      if (sql.startsWith('SAVEPOINT'))
        throw Object.assign(new Error('no transaction'), { code: '25P01' });
      if (sql.includes('transaction_read_only')) return { rows: [{ read_only: 'off' }] };
      return { rows: [] };
    },
  };
  await assert.rejects(
    readLiveModelsExport(client, '2027-01-01T00:00:00.000Z'),
    /own read-only transaction/,
  );
  assert.ok(!queries.includes('COMMIT') && queries.at(-1) === 'ROLLBACK');
});

test('identity folding, report text and enums are validated', () => {
  const meta = {
    brandSlugs: ['fixture'],
    migrationHead: '0064_example',
    appliedMigrations: ['0064_example'],
    sourceLabel: 'production-db',
    environment: 'production',
    commit: 'a'.repeat(40),
    databaseFingerprint: 'b'.repeat(64),
  };
  const accented = buildLiveModelsExport(
    [
      { ...rows[0], model_name: 'Citroën C3', model_slug: 'citroen-c3-a' },
      { ...rows[1], model_name: 'Citroen C3', model_slug: 'citroen-c3-b' },
    ],
    [],
    '2027-01-01T00:00:00.000Z',
    meta,
  );
  assert.throws(() => validateLiveModelsExport(accented), /normalized model identity collision/);
  const document = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z', meta);
  const lyingReport = structuredClone(document);
  lyingReport.aliasesReport = 'model_aliases table present; 999 active alias(es) exported';
  assert.throws(() => validateLiveModelsExport(lyingReport), /aliasesReport contradicts/);
  const badStatus = structuredClone(document);
  badStatus.models[0].status = 'live';
  badStatus.counts.modelsByStatus = { live: 1, draft: 1 };
  assert.throws(() => validateLiveModelsExport(badStatus), /not a publish_status/);
});

test('counting mode must agree with the applied migration record', () => {
  const base = {
    sourceLabel: 'production-db',
    environment: 'production',
    commit: 'a'.repeat(40),
    databaseFingerprint: 'b'.repeat(64),
  };
  const drifted = buildLiveModelsExport(rows, null, '2027-01-01T00:00:00.000Z', {
    ...base,
    migrationHead: '0057_example',
    appliedMigrations: ['0053_example', '0057_example'],
    countingMode: 'legacy_generations_all',
  });
  assert.throws(() => validateLiveModelsExport(drifted), /countingMode is not active-only/);
  const honest = buildLiveModelsExport(rows, null, '2027-01-01T00:00:00.000Z', {
    ...base,
    migrationHead: '0057_example',
    appliedMigrations: ['0053_example', '0057_example'],
    countingMode: 'direct_years_active',
  });
  assert.equal(validateLiveModelsExport(honest, { brandsWithModels: 1 }), honest);
  assert.throws(
    () => validateLiveModelsExport(honest, { brandsWithModels: 61 }),
    /brands-with-models count/,
  );
});

test('read refuses a caller transaction and one-sided lifecycle drift', async () => {
  const callerQueries = [];
  const inTxn = {
    async query(sql) {
      callerQueries.push(sql);
      if (sql.startsWith('SAVEPOINT') || sql.includes('SAVEPOINT')) return { rows: [] };
      throw new Error('must not begin');
    },
  };
  await assert.rejects(
    () => readLiveModelsExport(inTxn, '2027-01-01T00:00:00.000Z'),
    /refusing to settle a caller transaction/,
  );
  assert.ok(
    callerQueries.every((sql) => !/^(BEGIN|COMMIT|ROLLBACK)$/.test(sql)),
    'caller transaction is never settled',
  );
  const drift = {
    async query(sql) {
      if (sql.startsWith('SAVEPOINT'))
        throw Object.assign(new Error('no transaction'), { code: '25P01' });
      if (sql.includes('transaction_read_only')) return { rows: [{ read_only: 'on' }] };
      if (sql.includes('production_years') && sql.includes('information_schema'))
        return { rows: [{ present: true }] };
      if (sql.includes('conflicts')) return { rows: [{ conflicts: 0 }] };
      if (sql.includes('unreachable')) return { rows: [{ unreachable: 0 }] };
      if (sql.includes('lifecycle')) return { rows: [{ present: 1 }] };
      return { rows: [] };
    },
  };
  await assert.rejects(
    () => readLiveModelsExport(drift, '2027-01-01T00:00:00.000Z'),
    /only one of trims\/vehicle_configurations carries lifecycle/,
  );
});

test('same-model alias fields give one verdict in either order', () => {
  const aliases = [
    {
      brand_slug: 'fixture',
      model_slug: 'fixture-one',
      alias_name: 'Egea',
      alias_name_ar: 'Uno',
      alias_type: 'market_name',
      market: 'EG',
    },
    {
      brand_slug: 'fixture',
      model_slug: 'fixture-one',
      alias_name: 'Uno',
      alias_name_ar: null,
      alias_type: 'export_name',
      market: 'TR',
    },
  ];
  for (const ordered of [aliases, [...aliases].reverse()]) {
    const document = buildLiveModelsExport(rows, ordered, '2027-01-01T00:00:00.000Z', {
      sourceLabel: 'live-catalogue',
      environment: 'production',
      commit: 'a'.repeat(40),
      databaseFingerprint: 'b'.repeat(64),
      migrationHead: '0064_example',
      appliedMigrations: ['0064_example'],
    });
    assert.doesNotThrow(() => validateLiveModelsExport(document));
  }
});

test('empty migration list and non-text identity fields refuse', () => {
  const base = () =>
    buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z', {
      sourceLabel: 'live-catalogue',
      environment: 'production',
      commit: 'a'.repeat(40),
      databaseFingerprint: 'b'.repeat(64),
      migrationHead: '0064_example',
      appliedMigrations: ['0064_example'],
    });
  const empty = base();
  empty.appliedMigrations = [];
  empty.migrationHead = null;
  assert.throws(() => validateLiveModelsExport(empty), /appliedMigrations/);
  const segment = base();
  segment.models[0].segment = {};
  assert.throws(() => validateLiveModelsExport(segment), /segment is not text/);
  const body = base();
  body.models[0].bodyStyle = ['suv'];
  assert.throws(() => validateLiveModelsExport(body), /bodyStyle is not text/);
});

test('brand-prefixed model identity collides and prototype body styles count', () => {
  const meta = {
    sourceLabel: 'production-db',
    environment: 'production',
    commit: 'a'.repeat(40),
    databaseFingerprint: 'b'.repeat(64),
    appliedMigrations: ['0064_car_spec_nine_schema'],
    migrationHead: '0064_car_spec_nine_schema',
    databaseFingerprint: 'b'.repeat(64),
  };
  const prefixed = buildLiveModelsExport(
    [
      {
        ...rows[0],
        brand_name: 'Toyota',
        brand_slug: 'toyota',
        model_name: 'Toyota Corolla',
        model_slug: 'toyota-corolla',
      },
      {
        ...rows[1],
        brand_name: 'Toyota',
        brand_slug: 'toyota',
        model_name: 'Corolla',
        model_slug: 'corolla',
      },
    ],
    [],
    '2027-01-01T00:00:00.000Z',
    meta,
  );
  assert.throws(() => validateLiveModelsExport(prefixed), /normalized model identity collision/);

  /* Prototype-named body styles count safely in a pre-0064 document,
     where body_style was still free text; under 0064 they are refused
     by the canonical check above. */
  const proto = buildLiveModelsExport(
    [
      { ...rows[0], body_style: '__proto__' },
      { ...rows[1], body_style: 'constructor' },
    ],
    null,
    '2027-01-01T00:00:00.000Z',
    {
      ...meta,
      appliedMigrations: ['0063_active_catalogue_search'],
      migrationHead: '0063_active_catalogue_search',
    },
  );
  assert.equal(proto.counts.modelsByBodyStyle['__proto__'], 1);
  assert.equal(proto.counts.modelsByBodyStyle['constructor'], 1);
  assert.equal(validateLiveModelsExport(proto), proto);
});

test('one brandSlug cannot carry two brands', () => {
  const document = buildLiveModelsExport(rows, null, '2027-01-01T00:00:00.000Z');
  document.models[1].brand = 'Toyoda';
  document.models[1].modelSlug = 'another-model';
  assert.throws(() => validateLiveModelsExport(document), /brandSlug .* carries two brands/);
});

test('real dotted migration names and corporate/full-name identity validate', () => {
  const appliedMigrations = [
    '0001_baseline_v1.3.1',
    '0064_car_spec_nine_schema',
    '0070_search_active_brands',
  ];
  const document = buildLiveModelsExport(
    [
      {
        ...rows[0],
        brand_name: 'Toyota Motor Corporation',
        brand_slug: 'toyota',
        model_name: 'Toyota Motor Corolla',
        model_slug: 'toyota-corolla',
      },
      {
        ...rows[1],
        brand_name: 'Toyota',
        brand_slug: 'toyota',
        model_name: 'Camry',
        model_slug: 'camry',
      },
    ],
    [],
    '2027-01-01T00:00:00.000Z',
    {
      sourceLabel: 'production-db',
      environment: 'production',
      commit: 'a'.repeat(40),
      databaseFingerprint: 'b'.repeat(64),
      appliedMigrations,
      migrationHead: appliedMigrations.at(-1),
      databaseFingerprint: 'b'.repeat(64),
    },
  );
  assert.equal(validateLiveModelsExport(document), document);

  const duplicate = buildLiveModelsExport(
    [
      {
        ...rows[0],
        brand_name: 'Kia Corporation',
        brand_slug: 'kia',
        model_name: 'Kia Corporation Rio',
        model_slug: 'kia-rio',
      },
      {
        ...rows[1],
        brand_name: 'Kia',
        brand_slug: 'kia',
        model_name: 'Rio',
        model_slug: 'rio',
      },
    ],
    [],
    '2027-01-01T00:00:00.000Z',
    {
      sourceLabel: 'production-db',
      environment: 'production',
      commit: 'a'.repeat(40),
      databaseFingerprint: 'b'.repeat(64),
      appliedMigrations,
      migrationHead: appliedMigrations.at(-1),
    },
  );
  assert.throws(() => validateLiveModelsExport(duplicate), /normalized model identity collision/);
});

test('Latin special letters are one export identity', () => {
  for (const [a, b] of [
    ['Æon', 'Aeon'],
    ['Straße', 'Strasse'],
    ['Łódź', 'Lodz'],
  ]) {
    const document = buildLiveModelsExport(
      [
        {
          ...rows[0],
          brand_name: 'Fixture',
          brand_slug: 'fixture',
          model_name: a,
          model_slug: 'one',
        },
        {
          ...rows[1],
          brand_name: 'Fixture',
          brand_slug: 'fixture',
          model_name: b,
          model_slug: 'two',
        },
      ],
      [],
      '2027-01-01T00:00:00.000Z',
    );
    assert.throws(
      () => validateLiveModelsExport(document),
      /normalized model identity collision/,
      `${a} / ${b}`,
    );
  }
});

test('brand total is recomputed from exported slugs and shapes refuse cleanly', () => {
  const document = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z', {
    brandSlugs: ['fixture'],
  });
  const inflated = structuredClone(document);
  inflated.counts.brands = 61;
  assert.throws(
    () => validateLiveModelsExport(inflated, { brands: 61 }),
    /counts\.brands 61 does not match 1 exported brand slugs/,
  );
  const missingList = structuredClone(document);
  delete missingList.brandSlugs;
  assert.throws(() => validateLiveModelsExport(missingList), /brandSlugs is required/);
  assert.throws(() => validateLiveModelsExport(null), /document must be an object/);
  assert.throws(
    () => validateLiveModelsExport({ models: [null], counts: {} }),
    /every model must be an object/,
  );
  const badAliases = structuredClone(document);
  badAliases.models[0].aliases = {};
  assert.throws(() => validateLiveModelsExport(badAliases), /aliases must be an array/);
});

test('years and configuration counts must agree', () => {
  const document = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z', {
    brandSlugs: ['fixture'],
  });
  const yearsNoConfigs = structuredClone(document);
  yearsNoConfigs.models[0].configurations = 0;
  yearsNoConfigs.models[0].unknownYearConfigurations = 0;
  yearsNoConfigs.counts.configurations = 0;
  yearsNoConfigs.counts.unknownYearConfigurations = 0;
  assert.throws(() => validateLiveModelsExport(yearsNoConfigs), /unknown-year count invalid/);
  const configsNoYears = structuredClone(document);
  configsNoYears.models[0].years = [];
  configsNoYears.models[0].unknownYearConfigurations = 0;
  configsNoYears.counts.unknownYearConfigurations = 0;
  configsNoYears.counts.modelYears = 0;
  configsNoYears.counts.modelsWithYears = 0;
  assert.throws(() => validateLiveModelsExport(configsNoYears), /unknown-year count invalid/);
});

test('empty duplicate brand identity, placeholder and non-UUID refuse', () => {
  const document = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z', {
    brandSlugs: ['fixture', 'fixture-motor-corporation'],
    sourceLabel: 'production-db',
    environment: 'production',
    commit: 'a'.repeat(40),
    databaseFingerprint: 'b'.repeat(64),
  });
  assert.throws(() => validateLiveModelsExport(document), /brand identity collision/);

  const placeholder = buildLiveModelsExport(
    [
      {
        ...rows[0],
        brand_name: 'Unknown',
        brand_slug: 'unknown',
        model_name: 'TBD',
        model_slug: 'tbd',
      },
    ],
    [],
    '2027-01-01T00:00:00.000Z',
    { sourceLabel: 'production-db', environment: 'production', commit: 'a'.repeat(40) },
  );
  assert.throws(() => validateLiveModelsExport(placeholder), /placeholder identity/);

  const badId = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z', {
    sourceLabel: 'production-db',
    environment: 'production',
    commit: 'a'.repeat(40),
    databaseFingerprint: 'b'.repeat(64),
  });
  badId.models[0].modelId = 'not-a-uuid';
  assert.throws(() => validateLiveModelsExport(badId), /modelId is not a UUID/);
});

test('Arabic placeholder identity and UUID case refuse', () => {
  const arabic = buildLiveModelsExport(
    [
      {
        ...rows[0],
        brand_name: 'غير معروف',
        brand_slug: 'ghayr-maruf',
        model_name: 'غير معروف',
        model_slug: 'ghayr-maruf-model',
      },
    ],
    [],
    '2027-01-01T00:00:00.000Z',
    { sourceLabel: 'production-db', environment: 'production', commit: 'a'.repeat(40) },
  );
  assert.throws(() => validateLiveModelsExport(arabic), /placeholder identity/);

  const document = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z', {
    sourceLabel: 'production-db',
    environment: 'production',
    commit: 'a'.repeat(40),
    databaseFingerprint: 'b'.repeat(64),
  });
  const twin = structuredClone(document);
  twin.models.push({
    ...structuredClone(twin.models[0]),
    model: 'Other',
    modelSlug: 'other',
    modelId: twin.models[0].modelId.toUpperCase(),
  });
  assert.throws(() => validateLiveModelsExport(twin), /duplicate modelId/);
});

test('impossible visibility split values are refused', () => {
  const document = buildLiveModelsExport(rows, [], '2026-12-31T00:00:00.000Z');
  const impossible = structuredClone(document);
  impossible.models[0].rejectedDeprecatedConfigurations = 999;
  impossible.counts.rejectedDeprecatedConfigurations = 999;
  assert.throws(
    () => validateLiveModelsExport(impossible),
    /rejectedDeprecatedConfigurations invalid/,
  );
  const stringFlag = structuredClone(document);
  stringFlag.models[0].brandActive = 'false';
  assert.throws(() => validateLiveModelsExport(stringFlag), /brandActive is not boolean/);
});

test('Arabic glued brand spelling collides in export identity', () => {
  const document = buildLiveModelsExport(
    [
      {
        ...rows[0],
        brand_name: 'Chevrolet',
        brand_slug: 'chevrolet',
        model_name: 'كورولا',
        model_slug: 'corolla',
      },
      {
        ...rows[1],
        brand_name: 'Chevrolet',
        brand_slug: 'chevrolet',
        model_name: 'شيفروليهكورولا',
        model_slug: 'corolla-2',
      },
    ],
    [],
    '2027-01-01T00:00:00.000Z',
  );
  assert.throws(() => validateLiveModelsExport(document), /normalized model identity collision/);
});

test('deleting visibility or provenance fields refuses, never passes stripped', () => {
  const base = () =>
    buildLiveModelsExport(rows, [], '2026-12-31T00:00:00.000Z', {
      brandSlugs: ['fixture'],
      migrationHead: '0067_example',
      appliedMigrations: ['0064_car_spec_nine_schema', '0067_example'],
      sourceLabel: 'production-db',
      environment: 'production',
      commit: 'a'.repeat(40),
      databaseFingerprint: 'b'.repeat(64),
    });
  assert.doesNotThrow(() => validateLiveModelsExport(base()));
  for (const mutate of [
    (d) => delete d.models[0].aliases,
    (d) => delete d.models[0].brandActive,
    (d) => delete d.models[0].manufacturerActive,
    (d) => delete d.models[0].rejectedDeprecatedConfigurations,
    (d) => delete d.models[0].unknownYearConfigurations,
    (d) => delete d.counts.modelsByStatus,
    (d) => delete d.counts.modelsByBodyStyle,
    (d) => delete d.counts.aliases,
    (d) => delete d.aliasesTablePresent,
    (d) => delete d.aliasesStatus,
    (d) => {
      delete d.appliedMigrations;
      d.migrationHead = null;
    },
  ]) {
    const document = base();
    mutate(document);
    assert.throws(() => validateLiveModelsExport(document));
  }
  /* The builder invents no visibility for a row the query never read. */
  assert.throws(
    () =>
      buildLiveModelsExport(
        [{ ...rows[0], brand_active: undefined }],
        [],
        '2026-12-31T00:00:00.000Z',
      ),
    /missing brand_active/,
  );
});

test('export carries Arabic identity, database fingerprint and honest chain proof', () => {
  assert.match(LIVE_MODELS_QUERY, /public\.translations tr/);
  assert.match(LIVE_MODELS_QUERY, /tr\.entity_type = 'vehicle_model'/);
  const withArabic = buildLiveModelsExport(
    [{ ...rows[0], name_ar_values: ['فيكستشر واحد'] }],
    [],
    '2027-01-01T00:00:00.000Z',
    {
      brandSlugs: ['fixture'],
      migrationHead: '0067_example',
      appliedMigrations: ['0064_car_spec_nine_schema', '0067_example'],
      sourceLabel: 'production-db',
      environment: 'production',
      commit: 'a'.repeat(40),
      databaseFingerprint: 'b'.repeat(64),
    },
  );
  assert.equal(withArabic.models[0].nameAr, 'فيكستشر واحد');
  assert.equal(validateLiveModelsExport(withArabic), withArabic);

  const unbound = structuredClone(withArabic);
  unbound.source.databaseFingerprint = null;
  assert.throws(() => validateLiveModelsExport(unbound), /databaseFingerprint missing/);

  const unproven = structuredClone(withArabic);
  unproven.appliedMigrations = null;
  unproven.migrationHead = null;
  assert.throws(() => validateLiveModelsExport(unproven), /appliedMigrations is absent/);

  const qualified = buildLiveModelsExport(
    [
      { ...rows[0], model_name: 'Corolla', model_slug: 'corolla' },
      {
        ...rows[1],
        model_name: 'New Corolla',
        model_slug: 'new-corolla',
        status: 'published',
      },
    ],
    [],
    '2027-01-01T00:00:00.000Z',
    {
      brandSlugs: ['fixture'],
      migrationHead: '0067_example',
      appliedMigrations: ['0064_car_spec_nine_schema', '0067_example'],
      sourceLabel: 'production-db',
      environment: 'production',
      commit: 'a'.repeat(40),
      databaseFingerprint: 'b'.repeat(64),
    },
  );
  assert.throws(() => validateLiveModelsExport(qualified), /identity collision/);
});

test('Arabic identity and alias fields cannot be stripped or contradicted', () => {
  const base = () =>
    buildLiveModelsExport(
      [{ ...rows[0], name_ar_values: ['فيكستشر واحد'] }],
      [
        {
          brand_slug: 'fixture',
          model_slug: 'fixture-one',
          alias_name: 'Fixture Uno',
          alias_name_ar: null,
          alias_type: 'market_name',
          market: 'EG',
        },
      ],
      '2026-12-31T00:00:00.000Z',
      {
        brandSlugs: ['fixture'],
        migrationHead: '0067_example',
        appliedMigrations: ['0064_car_spec_nine_schema', '0067_example'],
        sourceLabel: 'production-db',
        environment: 'production',
        commit: 'a'.repeat(40),
        databaseFingerprint: 'b'.repeat(64),
      },
    );
  assert.doesNotThrow(() => validateLiveModelsExport(base()));
  for (const mutate of [
    (d) => delete d.models[0].nameAr,
    (d) => delete d.models[0].nameArValues,
    (d) => {
      d.models[0].nameAr = 'كامري';
    },
    (d) => {
      d.models[0].nameArValues = 'فيكستشر واحد';
    },
    (d) => delete d.models[0].aliases[0].normalizedName,
    (d) => delete d.models[0].aliases[0].market,
    (d) => {
      d.models[0].aliases[0].market = 'unknown';
    },
    (d) => {
      d.appliedMigrations = null;
      d.migrationHead = null;
      d.countingMode = 'legacy_generations_all';
      d.source.environment = 'Production';
    },
    (d) => {
      d.appliedMigrations = null;
      d.migrationHead = null;
      d.countingMode = 'legacy_generations_all';
      d.source.environment = 'prod';
    },
    (d) => {
      d.appliedMigrations = null;
      d.migrationHead = null;
      d.countingMode = 'legacy_generations_all';
      d.source.environment = 'production-eu';
    },
    (d) => {
      d.models[0].nameAr = '!!!';
      d.models[0].nameArValues = ['!!!'];
    },
    (d) => {
      d.models[0].model = '!!!';
    },
    (d) => {
      d.models[0].nameAr = 'ـ';
      d.models[0].nameArValues = ['ـ'];
    },
    (d) => {
      d.models[0].nameAr = '١٢٣';
      d.models[0].nameArValues = ['١٢٣'];
    },
    (d) => {
      d.models[0].nameAr = 'مجهول';
      d.models[0].nameArValues = ['مجهول'];
    },
    (d) => {
      d.brandSlugs = ['fixture', 'unknown'];
      d.counts.brands = 2;
    },
    (d) => {
      d.models[0].aliases[0].market = 'unknown-market';
    },
  ]) {
    const document = base();
    mutate(document);
    assert.throws(() => validateLiveModelsExport(document));
  }
});

test('bodyStyle/segment impossible under 0064 are refused', () => {
  const meta = {
    migrationHead: '0064_car_spec_nine_schema',
    appliedMigrations: ['0064_car_spec_nine_schema'],
    sourceLabel: 'production-db',
    environment: 'production',
    commit: 'a'.repeat(40),
    databaseFingerprint: 'b'.repeat(64),
  };
  for (const [field, value] of [
    ['bodyStyle', 'banana'],
    ['bodyStyle', 'SUV'],
    ['segment', 'unknown'],
    ['segment', 'Compact'],
  ]) {
    const document = buildLiveModelsExport(rows, [], '2026-12-31T00:00:00.000Z', meta);
    document.models[0][field] = value;
    assert.throws(() => validateLiveModelsExport(document), /impossible under 0064/);
  }
});

test('brand contradicting its slug and gapped migration chain refuse', () => {
  const meta = {
    sourceLabel: 'production-db',
    environment: 'production',
    commit: 'a'.repeat(40),
    databaseFingerprint: 'b'.repeat(64),
    appliedMigrations: ['0064_car_spec_nine_schema'],
    migrationHead: '0064_car_spec_nine_schema',
  };
  const contradicted = buildLiveModelsExport(
    [
      {
        ...rows[0],
        brand_name: 'Chevrolet',
        brand_slug: 'toyota',
        model_name: 'Optra',
        model_slug: 'optra',
      },
    ],
    [],
    '2027-01-01T00:00:00.000Z',
    { ...meta, brandSlugs: ['toyota'] },
  );
  assert.throws(() => validateLiveModelsExport(contradicted), /contradicts its brandSlug/);
  /* A head at 0064 with a legacy counting mode: the list kept only 0064,
     but that database necessarily passed 0053/0057. */
  const gapped = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z', {
    ...meta,
    countingMode: 'legacy_generations_all',
  });
  assert.throws(() => validateLiveModelsExport(gapped), /head is at or past 0057/);
  const honest = buildLiveModelsExport(rows, [], '2027-01-01T00:00:00.000Z', meta);
  assert.equal(honest.countingMode, 'direct_years_active');
  assert.equal(validateLiveModelsExport(honest), honest);
});
