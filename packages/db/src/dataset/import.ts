/**
 * Import the curated dataset into Postgres.
 *
 * The dataset under data/vehicles/ is import input: the site reads the database, never the
 * files. This script is the only writer, and it is built to be run again: every row carries
 * a stable `dataset_row_id` derived from its identity and its values, so a second run
 * updates instead of duplicating, and a row deleted by hand comes back.
 *
 * What it refuses to do, on purpose:
 *   * invent a value. A component the page does not publish stays NULL, and the
 *     configuration records `powertrain_state`.
 *   * drop a row it cannot import. Every refusal is written to
 *     `dataset_import_rejections` with a reason code, and the run row counts it.
 *   * read the files at request time. The API and the web app read Postgres only.
 *
 * Usage:
 *   pnpm db:import-dataset                 # one batch, when data/batches holds exactly one
 *   pnpm db:import-dataset -- --dry-run    # validate and report, write nothing
 *   pnpm db:import-dataset -- --file data/vehicles/toyota/corolla.json
 *   pnpm db:import-dataset -- --make toyota
 *   pnpm db:import-dataset -- --batch batch-2026-12-07   # one named batch
 *
 * A tree with several batches is imported one batch at a time, oldest first, so every run row
 * names the manifest it applied; the command without --batch prints the batches and the order.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { databaseUrl } from '../env.js';
import { manifestSha256, verifyBatch, type BatchManifest } from './batch.js';
import { CLAIM_UPSERT_SQL } from './claims.js';
import {
  PUBLISHER_UPSERT_SQL,
  publisherForUrl,
  publisherRegistryProblems,
  publishersInWriteOrder,
  type PublisherConfig,
} from './publishers.js';
import { importedValueVerification } from '../verification/policy.js';
import {
  FIELD_CATEGORIES,
  FIELD_UNITS,
  MARKET_ALIASES,
  NUMERIC_FIELDS,
  planRow,
  type DatasetModel,
  type DatasetVariant,
  type RowPlan,
} from './row-plan.js';

type Args = { dryRun: boolean; file: string | null; make: string | null; batch: string | null };

function parseArgs(argv: string[]): Args {
  const args: Args = { dryRun: false, file: null, make: null, batch: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--file') args.file = argv[++i] ?? null;
    else if (a === '--make') args.make = argv[++i] ?? null;
    else if (a === '--batch') args.batch = argv[++i] ?? null;
  }
  return args;
}

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const dataDir = process.env.GAP_DATA_DIR ?? join(repoRoot, 'data');

function schemaFields(): string[] {
  const file = JSON.parse(readFileSync(join(dataDir, 'schema', 'fields.json'), 'utf8')) as {
    fields?: string[];
  };
  if (!file.fields?.length)
    throw new Error(`no fields in ${join(dataDir, 'schema', 'fields.json')}`);
  return file.fields;
}

function datasetFiles(args: Args): string[] {
  if (args.file) return [resolve(args.file)];
  const vehicles = join(dataDir, 'vehicles');
  const makes = readdirSync(vehicles).filter((m) => statSync(join(vehicles, m)).isDirectory());
  const wanted = args.make ? makes.filter((m) => m === args.make) : makes;
  if (args.make && wanted.length === 0) throw new Error(`no make "${args.make}" in ${vehicles}`);
  const files: string[] = [];
  for (const make of wanted.sort()) {
    const dir = join(vehicles, make);
    for (const f of readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .sort()) {
      files.push(join(dir, f));
    }
  }
  return files;
}

/** The manifest this run must match: the one named with --batch, or the only one in
 *  data/batches/. A tree with several manifests and no --batch is refused, because guessing
 *  which batch a file belongs to is exactly the review step this is here to force. */
function loadManifest(args: Args): BatchManifest | null {
  const dir = join(dataDir, 'batches');
  if (args.batch) {
    const path = join(dir, `${args.batch}.json`);
    if (!existsSync(path)) throw new Error(`no manifest at ${relative(repoRoot, path)}`);
    return JSON.parse(readFileSync(path, 'utf8')) as BatchManifest;
  }
  if (!existsSync(dir)) return null;
  const found = readdirSync(dir).filter((f) => f.endsWith('.json'));
  if (found.length === 0) return null;
  if (found.length > 1) {
    // The command in the header used to say "the whole dataset" and then fail here with a
    // sentence that did not say what to type. A tree with several batches is imported one
    // batch at a time on purpose: the run row records which manifest it applied, and the
    // manifest is what proves the files were reviewed. So the message names the batches and
    // gives the command, in the order they were created.
    const ids = found.map((f) => f.replace(/\.json$/, '')).sort((a, b) => a.localeCompare(b));
    throw new Error(
      `${found.length} manifests in data/batches, so one run applies one batch and says which: ` +
        ids.map((id) => `--batch ${id}`).join(' | ') +
        `. Import them in that order to load the whole dataset.`,
    );
  }
  return JSON.parse(readFileSync(join(dir, found[0]), 'utf8')) as BatchManifest;
}

function readOrNull(path: string): string | null {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

type Counts = { inserted: number; updated: number; unchanged: number; rejected: number };

/** What the run has to say about decision 1 beyond the row counts: values stored with no
 *  claim behind them, and the hosts nobody has registered as a publisher yet. */
type VerificationReport = {
  valueWithoutRecord: number;
  unregisteredSources: Set<string>;
};

/** A row's identity: where it lives, not what it says. Two rows with the same identity are the
 *  same car, so a corrected value updates the row it belongs to instead of arriving as a new
 *  one. Kept byte-identical to migration 0013's backfill. */
export function rowIdentityOf(productionYearId: string, variantName: string | null): string {
  return `${productionYearId}|named_trim|${variantName ?? ''}`;
}

/** A model-level row has no trim name. Its identity is the powertrain triple that defines it,
 *  which for these rows is empty, so a production year holding more than one of them cannot be
 *  told apart by it and the fingerprint has to separate them. `shared` is that count. */
export function modelLevelIdentityOf(
  productionYearId: string,
  engineConfigurationId: string | null,
  transmissionId: string | null,
  drivetrainId: string | null,
  datasetRowId: string,
  shared: boolean,
): string {
  const triple = `${productionYearId}|model_level|${engineConfigurationId ?? ''}|${transmissionId ?? ''}|${drivetrainId ?? ''}`;
  return shared ? `${triple}|#${datasetRowId}` : triple;
}

/**
 * Registers the curated publisher registry before anything is written.
 *
 * Decision 1 cannot count a publisher it does not know, and it must not invent one from a
 * URL host, so the registry in publishers.ts is written first, manufacturers before the
 * distributors that name them. The config is checked against the same rules the database
 * enforces (verification/policy.ts), and a config that breaks rule 1 or rule 3 stops the run
 * instead of producing claims that would let one organisation confirm its own figures.
 *
 * The market link is filled when the market row exists. A distributor registered before its
 * market has been imported keeps market_id NULL, which is honest: the registry row does not
 * claim a market it cannot point at yet, and the next run fills it.
 */
async function registerPublishers(client: pg.Client): Promise<void> {
  const problems = publisherRegistryProblems();
  if (problems.length > 0) {
    throw new Error(
      `the publisher registry breaks decision 1: ${problems
        .map((p) => `${p.key}: ${p.reason}`)
        .join(' | ')}`,
    );
  }
  for (const publisher of publishersInWriteOrder()) {
    await client.query(PUBLISHER_UPSERT_SQL, [
      publisher.key,
      publisher.name,
      publisher.legalName ?? null,
      publisher.kind,
      publisher.groupKey,
      publisher.manufacturerKey ?? null,
      publisher.marketCode ?? null,
      publisher.termsUrl ?? null,
      publisher.termsSummary ?? null,
      publisher.termsCheckedAt ?? null,
    ]);
  }
}

async function findByIdentity(
  client: pg.Client,
  rowIdentity: string,
): Promise<{
  id: string;
  trim_id: string;
  engine_configuration_id: string | null;
  dataset_row_id: string | null;
} | null> {
  const r = await client.query<{
    id: string;
    trim_id: string;
    engine_configuration_id: string | null;
    dataset_row_id: string | null;
  }>(
    `SELECT id, trim_id, engine_configuration_id, dataset_row_id FROM vehicle_configurations WHERE row_identity = $1`,
    [rowIdentity],
  );
  return r.rows[0] ?? null;
}

/** One row, written inside a savepoint so a constraint refusal costs that row and nothing
 *  else. Returns 'inserted' | 'updated' | 'unchanged'. */
async function writePlan(
  client: pg.Client,
  plan: RowPlan,
  seenIdentities: Set<string> | null = null,
  report: VerificationReport | null = null,
): Promise<'inserted' | 'updated' | 'unchanged'> {
  // ---------- provenance ----------
  // Who published this page, from the registry. A host that is not registered gets no
  // publisher, so no claim can be recorded for it: the value is still imported, and the run
  // says so, instead of the importer guessing a publisher from the hostname.
  const publisher: PublisherConfig | null = publisherForUrl(plan.sourceUrl);
  const publisherId = publisher
    ? ((
        await client.query<{ id: string }>(`SELECT id FROM publishers WHERE publisher_key = $1`, [
          publisher.key,
        ])
      ).rows[0]?.id ?? null)
    : null;

  const source = await client.query<{ id: string }>(
    `SELECT id FROM data_sources
      WHERE url = $1 AND retrieved_at IS NOT DISTINCT FROM $2::date
      ORDER BY created_at LIMIT 1`,
    [plan.sourceUrl, plan.retrievedAt],
  );
  const sourceId =
    source.rows[0]?.id ??
    (
      await client.query<{ id: string }>(
        `INSERT INTO data_sources (name, url, retrieved_at, publisher_id)
         VALUES ($1,$2,$3,$4) RETURNING id`,
        [plan.sourceName, plan.sourceUrl, plan.retrievedAt, publisherId],
      )
    ).rows[0].id;
  if (source.rows[0] && publisherId) {
    // A source created before the registry existed gets its publisher on the next run.
    await client.query(
      `UPDATE data_sources SET publisher_id = $2, updated_at = now()
        WHERE id = $1 AND publisher_id IS NULL`,
      [sourceId, publisherId],
    );
  }

  // ---------- brand chain ----------
  const existingBrand = await client.query<{ id: string }>(
    `SELECT id FROM brands WHERE slug = $1`,
    [plan.makeSlug],
  );
  let brandId = existingBrand.rows[0]?.id;
  if (!brandId) {
    const manufacturer = await client.query<{ id: string }>(
      `INSERT INTO manufacturers (name, slug) VALUES ($1,$2)
       ON CONFLICT (slug) DO UPDATE SET name = manufacturers.name RETURNING id`,
      [plan.makeName, plan.makeSlug],
    );
    brandId = (
      await client.query<{ id: string }>(
        `INSERT INTO brands (manufacturer_id, name, slug, name_ar) VALUES ($1,$2,$3,$4)
         ON CONFLICT (slug) DO UPDATE SET name = brands.name,
           name_ar = COALESCE(EXCLUDED.name_ar, brands.name_ar) RETURNING id`,
        [manufacturer.rows[0].id, plan.makeName, plan.makeSlug, plan.makeNameAr],
      )
    ).rows[0].id;
  }

  const market = await client.query<{ id: string }>(
    `INSERT INTO markets (code, name, notes) VALUES ($1,$2,$3)
     ON CONFLICT (code) DO UPDATE SET notes = COALESCE(markets.notes, EXCLUDED.notes)
     RETURNING id`,
    [
      plan.marketCode,
      MARKET_ALIASES[plan.marketAlias]?.name ?? plan.marketAlias,
      MARKET_ALIASES[plan.marketAlias]?.notes ?? null,
    ],
  );
  const marketId = market.rows[0].id;
  await client.query(
    `INSERT INTO market_aliases (alias, market_id) VALUES ($1,$2)
     ON CONFLICT (alias) DO UPDATE SET market_id = EXCLUDED.market_id`,
    [plan.marketAlias, marketId],
  );

  const model = await client.query<{ id: string }>(
    `INSERT INTO vehicle_models (brand_id, name, slug, status, name_ar)
     VALUES ($1,$2,$3,'published',$4)
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name,
       name_ar = COALESCE(EXCLUDED.name_ar, vehicle_models.name_ar) RETURNING id`,
    [brandId, plan.modelName, plan.modelSlug, plan.modelNameAr],
  );
  const modelId = model.rows[0].id;
  // The brand usually already exists, so its Arabic name is set here rather than only on the
  // insert path above: an existing row would otherwise never receive it.
  if (plan.makeNameAr) {
    await client.query(
      `UPDATE brands SET name_ar = $2, updated_at = now()
        WHERE id = $1 AND name_ar IS DISTINCT FROM $2`,
      [brandId, plan.makeNameAr],
    );
  }

  // The dataset publishes no generations. One unnamed generation per model is the honest
  // container for its production years; `code_source` says the code is unknown.
  let generation = await client.query<{ id: string }>(
    `SELECT id FROM generations WHERE model_id = $1 AND code IS NULL ORDER BY created_at LIMIT 1`,
    [modelId],
  );
  if (!generation.rows[0]) {
    generation = await client.query<{ id: string }>(
      `INSERT INTO generations (model_id, code, code_source) VALUES ($1,NULL,'unknown') RETURNING id`,
      [modelId],
    );
  }
  const generationId = generation.rows[0].id;

  // The unique key covers the years that are known; a row whose page prints no year has no
  // key to conflict on, so it is looked up explicitly. Both paths stay idempotent.
  let productionYearId: string;
  if (plan.modelYear === null) {
    const known = await client.query<{ id: string }>(
      `SELECT id FROM production_years
        WHERE generation_id = $1 AND market_id = $2 AND model_year IS NULL
        ORDER BY created_at LIMIT 1`,
      [generationId, marketId],
    );
    productionYearId =
      known.rows[0]?.id ??
      (
        await client.query<{ id: string }>(
          `INSERT INTO production_years (generation_id, market_id, model_year) VALUES ($1,$2,NULL) RETURNING id`,
          [generationId, marketId],
        )
      ).rows[0].id;
  } else {
    productionYearId = (
      await client.query<{ id: string }>(
        `INSERT INTO production_years (generation_id, market_id, model_year) VALUES ($1,$2,$3)
         ON CONFLICT (generation_id, market_id, model_year) WHERE model_year IS NOT NULL
         DO UPDATE SET updated_at = now()
         RETURNING id`,
        [generationId, marketId, plan.modelYear],
      )
    ).rows[0].id;
  }

  // ---------- powertrain ----------
  let engineConfigurationId: string | null = null;
  if (plan.engine) {
    const sameEngine = await client.query<{ id: string }>(
      `SELECT id FROM engines
        WHERE name IS NOT DISTINCT FROM $1
          AND displacement_cc IS NOT DISTINCT FROM $2
          AND cylinders IS NOT DISTINCT FROM $3
          AND fuel_type IS NOT DISTINCT FROM $4
        ORDER BY created_at LIMIT 1`,
      [
        plan.engine.description,
        plan.engine.displacementCc,
        plan.engine.cylinders,
        plan.engine.fuelType,
      ],
    );
    const engineId =
      sameEngine.rows[0]?.id ??
      (
        await client.query<{ id: string }>(
          `INSERT INTO engines (engine_code, name, cylinders, displacement_cc, fuel_type)
         VALUES (NULL,$1,$2,$3,$4) RETURNING id`,
          [
            plan.engine.description,
            plan.engine.cylinders,
            plan.engine.displacementCc,
            plan.engine.fuelType,
          ],
        )
      ).rows[0].id;

    if (engineConfigurationId) {
      await client.query(
        `UPDATE engine_configurations SET engine_id=$2, power_hp=$3, power_ps=$4, power_basis=$5,
                torque_nm=$6, torque_basis=$7, torque_front_nm=$8, torque_rear_nm=$9,
                electrification=$10, source_id=$11, updated_at=now()
          WHERE id = $1`,
        [
          engineConfigurationId,
          engineId,
          plan.engineConfig?.powerHp ?? null,
          plan.engineConfig?.powerPs ?? null,
          plan.engineConfig?.powerBasis ?? null,
          plan.engineConfig?.torqueNm ?? null,
          plan.engineConfig?.torqueBasis ?? null,
          plan.engineConfig?.torqueFrontNm ?? null,
          plan.engineConfig?.torqueRearNm ?? null,
          plan.engineConfig?.electrification ?? null,
          sourceId,
        ],
      );
    } else {
      // Idempotent: the same engine with the same numbers is the same configuration, so a
      // re-run updates it instead of stacking a new one behind every import.
      const sameConfig = await client.query<{ id: string }>(
        `SELECT id FROM engine_configurations
          WHERE engine_id = $1
            AND power_hp IS NOT DISTINCT FROM $2
            AND torque_nm IS NOT DISTINCT FROM $3
          ORDER BY created_at LIMIT 1`,
        [engineId, plan.engineConfig?.powerHp ?? null, plan.engineConfig?.torqueNm ?? null],
      );
      engineConfigurationId =
        sameConfig.rows[0]?.id ??
        (
          await client.query<{ id: string }>(
            `INSERT INTO engine_configurations
             (engine_id, power_hp, power_ps, power_basis, torque_nm, torque_basis,
              torque_front_nm, torque_rear_nm, electrification, verification_status, source_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'unverified',$10) RETURNING id`,
            [
              engineId,
              plan.engineConfig?.powerHp ?? null,
              plan.engineConfig?.powerPs ?? null,
              plan.engineConfig?.powerBasis ?? null,
              plan.engineConfig?.torqueNm ?? null,
              plan.engineConfig?.torqueBasis ?? null,
              plan.engineConfig?.torqueFrontNm ?? null,
              plan.engineConfig?.torqueRearNm ?? null,
              plan.engineConfig?.electrification ?? null,
              sourceId,
            ],
          )
        ).rows[0].id;
    }
  }

  const transmissionId = plan.transmission
    ? (
        await client.query<{ id: string }>(
          `INSERT INTO transmissions (code, type, name) VALUES ($1,$2,$3)
           ON CONFLICT (code) DO UPDATE SET
             type = COALESCE(transmissions.type, EXCLUDED.type),
             name = COALESCE(transmissions.name, EXCLUDED.name)
           RETURNING id`,
          [plan.transmission.code, plan.transmission.type, plan.transmission.name],
        )
      ).rows[0].id
    : null;

  const drivetrainId = plan.drivetrain
    ? (
        await client.query<{ id: string }>(
          `INSERT INTO drivetrains (code, name) VALUES ($1,$2)
           ON CONFLICT (code) DO UPDATE SET name = COALESCE(drivetrains.name, EXCLUDED.name)
           RETURNING id`,
          [plan.drivetrain.code, plan.drivetrain.name],
        )
      ).rows[0].id
    : null;

  const present = [engineConfigurationId, transmissionId, drivetrainId].filter(Boolean).length;
  const powertrainState = present === 3 ? 'complete' : present === 0 ? 'unknown' : 'partial';

  // ---------- is this row already here? ----------
  // By identity, not by fingerprint: a corrected value must update the row it belongs to. The
  // powertrain is resolved above, so a model-level row's identity carries the real components
  // rather than an empty triple.
  const identityOf = (shared: boolean): string =>
    plan.trimKind === 'named_trim'
      ? rowIdentityOf(productionYearId, plan.variantName)
      : modelLevelIdentityOf(
          productionYearId,
          engineConfigurationId,
          transmissionId,
          drivetrainId,
          plan.datasetRowId,
          shared,
        );

  let rowIdentity = identityOf(false);
  let existingConfig = await findByIdentity(client, rowIdentity);
  if (
    plan.trimKind === 'model_level' &&
    (!existingConfig || existingConfig.dataset_row_id !== plan.datasetRowId)
  ) {
    // Either a sibling of the same production year already holds the plain identity, or the year
    // already holds model-level rows: the triple cannot separate them and the fingerprint does.
    rowIdentity = identityOf(true);
    existingConfig = await findByIdentity(client, rowIdentity);
  }
  if (seenIdentities) {
    if (seenIdentities.has(rowIdentity)) {
      throw new RowRejected(
        'duplicate_in_batch',
        `this batch carries two rows for the same trim "${plan.variantName ?? '-'}" in the same model year; one car, one row`,
        { row_identity: rowIdentity },
      );
    }
    seenIdentities.add(rowIdentity);
  }

  // ---------- trim ----------
  let trimId: string;
  if (existingConfig) {
    trimId = existingConfig.trim_id;
    await client.query(
      `UPDATE trims SET body_style = COALESCE($2, body_style), updated_at = now() WHERE id = $1`,
      [trimId, plan.bodyStyle],
    );
  } else if (plan.trimKind === 'named_trim') {
    const clash = await client.query<{ dataset_row_id: string | null }>(
      `SELECT vc.dataset_row_id
         FROM trims t LEFT JOIN vehicle_configurations vc ON vc.trim_id = t.id
        WHERE t.production_year_id = $1 AND t.trim_kind = 'named_trim' AND t.name = $2
        LIMIT 1`,
      [productionYearId, plan.variantName],
    );
    if (clash.rows[0] && clash.rows[0].dataset_row_id !== plan.datasetRowId) {
      throw new RowRejected(
        'trim_name_collision',
        `a different dataset row already holds the trim name "${plan.variantName}" in this model year`,
        { existing_dataset_row_id: clash.rows[0].dataset_row_id },
      );
    }
    trimId = (
      await client.query<{ id: string }>(
        `INSERT INTO trims (production_year_id, name, trim_kind, body_style, status)
         VALUES ($1,$2,'named_trim',$3,'published')
         ON CONFLICT (production_year_id, name) WHERE trim_kind = 'named_trim'
         DO UPDATE SET body_style = COALESCE(EXCLUDED.body_style, trims.body_style)
         RETURNING id`,
        [productionYearId, plan.variantName, plan.bodyStyle],
      )
    ).rows[0].id;
  } else {
    trimId = (
      await client.query<{ id: string }>(
        `INSERT INTO trims (production_year_id, name, trim_kind, body_style, status)
         VALUES ($1,NULL,'model_level',$2,'published') RETURNING id`,
        [productionYearId, plan.bodyStyle],
      )
    ).rows[0].id;
  }

  // ---------- configuration ----------
  let outcome: 'inserted' | 'updated' | 'unchanged';
  let configurationId: string;
  if (existingConfig) {
    configurationId = existingConfig.id;
    const updated = await client.query<{ id: string }>(
      // verification_status is set here as well as on insert, and it takes part in the change
      // detection below: a configuration written before decision 1 could be claiming verified,
      // and re-importing it has to take that claim away rather than leave it standing while the
      // values under it are unverified. Until a rule computes a configuration's state from its
      // values, the only state the importer may write is 'unverified'.
      `UPDATE vehicle_configurations SET
         trim_id = $2, engine_configuration_id = $3, transmission_id = $4, drivetrain_id = $5,
         powertrain_state = $6, source_id = $7, dataset_row_id = $8,
         verification_status = 'unverified', updated_at = now()
       WHERE id = $1
         AND ((trim_id, engine_configuration_id, transmission_id, drivetrain_id, powertrain_state,
              dataset_row_id)
             IS DISTINCT FROM ($2::uuid, $3::uuid, $4::uuid, $5::uuid, $6::powertrain_state, $8::text)
              OR verification_status <> 'unverified')
       RETURNING id`,
      [
        existingConfig.id,
        trimId,
        engineConfigurationId,
        transmissionId,
        drivetrainId,
        powertrainState,
        sourceId,
        plan.datasetRowId,
      ],
    );
    outcome = updated.rows[0] ? 'updated' : 'unchanged';
  } else {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO vehicle_configurations
         (trim_id, engine_configuration_id, transmission_id, drivetrain_id, is_default,
          content_level, verification_status, source_id, powertrain_state, dataset_row_id,
          row_identity)
       VALUES ($1,$2,$3,$4,true,1,$5,$6,$7,$8,$9) RETURNING id`,
      [
        trimId,
        engineConfigurationId,
        transmissionId,
        drivetrainId,
        // A configuration is written unverified: it has one source, and decision 1 confirms
        // data only when two independent publishers agree. The value rows below carry the
        // per-value state; nothing here is presented as confirmed on one source.
        'unverified',
        sourceId,
        powertrainState,
        plan.datasetRowId,
        rowIdentity,
      ],
    );
    configurationId = inserted.rows[0].id;
    outcome = 'inserted';
  }

  // ---------- dimensions ----------
  if (plan.dimensions) {
    await client.query(
      `INSERT INTO dimensions (vehicle_configuration_id, length_mm, width_mm, width_with_mirrors_mm,
              height_mm, wheelbase_mm, curb_weight_kg, fuel_tank_l, source_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (vehicle_configuration_id) DO UPDATE SET
         length_mm = EXCLUDED.length_mm, width_mm = EXCLUDED.width_mm,
         width_with_mirrors_mm = EXCLUDED.width_with_mirrors_mm, height_mm = EXCLUDED.height_mm,
         wheelbase_mm = EXCLUDED.wheelbase_mm, curb_weight_kg = EXCLUDED.curb_weight_kg,
         fuel_tank_l = EXCLUDED.fuel_tank_l, source_id = EXCLUDED.source_id, updated_at = now()`,
      [
        configurationId,
        plan.dimensions.lengthMm,
        plan.dimensions.widthMm,
        plan.dimensions.widthWithMirrorsMm,
        plan.dimensions.heightMm,
        plan.dimensions.wheelbaseMm,
        plan.dimensions.curbWeightKg,
        plan.dimensions.fuelTankL,
        sourceId,
      ],
    );
  }

  // ---------- facts: one row per schema field, whatever its state ----------
  for (const fact of plan.facts) {
    const definition = await client.query<{ id: string }>(
      `INSERT INTO specification_definitions (code, name, data_type, unit, category)
       VALUES ($1,$1,$2,$3,$4)
       ON CONFLICT (code) DO UPDATE SET unit = COALESCE(specification_definitions.unit, EXCLUDED.unit)
       RETURNING id`,
      [
        fact.code,
        NUMERIC_FIELDS.has(fact.code) ? 'number' : 'text',
        FIELD_UNITS[fact.code] ?? null,
        FIELD_CATEGORIES[fact.code] ?? null,
      ],
    );
    // Decision 1, in the writer. One source is one claim, so the value is written
    // unverified and the database derives rule 5's 'incomplete' from the claim. The answer
    // comes from verification/policy.ts rather than a literal here, so this line cannot
    // drift from the rule the database enforces.
    const claim =
      fact.state === 'value' && publisher
        ? {
            publisherKey: publisher.key,
            publisherGroupKey: publisher.groupKey,
            agreement: 'agrees' as const,
          }
        : null;
    const verification = claim
      ? importedValueVerification([claim])
      : { verificationStatus: 'unverified' as const, state: 'unverified' as const };

    const written = await client.query<{ id: string }>(
      `INSERT INTO vehicle_specifications
         (vehicle_configuration_id, definition_id, value_number, value_text, value_state,
          evidence, retrieved_at, verification_status, source_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (vehicle_configuration_id, definition_id) DO UPDATE SET
         value_number = EXCLUDED.value_number, value_text = EXCLUDED.value_text,
         value_state = EXCLUDED.value_state, evidence = EXCLUDED.evidence,
         retrieved_at = EXCLUDED.retrieved_at, source_id = EXCLUDED.source_id,
         updated_at = now()
       RETURNING id`,
      [
        configurationId,
        definition.rows[0].id,
        fact.valueNumber,
        fact.valueText,
        fact.state,
        fact.evidence,
        fact.retrievedAt,
        verification.verificationStatus,
        fact.state === 'value' ? sourceId : null,
      ],
    );

    // Rule 6: the record behind the value. Written for every value the importer stores, with
    // the source, the reference URL, the market and the date it was accessed. When there is
    // no registered publisher or no date to record, no claim is written and the run counts
    // the gap instead of inventing one of the two.
    if (fact.state === 'value') {
      const dateAccessed = fact.retrievedAt ?? plan.retrievedAt;
      if (publisher && dateAccessed) {
        await client.query(CLAIM_UPSERT_SQL, [
          written.rows[0].id,
          sourceId,
          marketId,
          fact.sourceUrl ?? plan.sourceUrl,
          dateAccessed,
          fact.valueNumber,
          fact.valueText,
          null,
          // A blank line is not evidence, and the claim's check refuses it; sending '' here
          // would cost the whole car for a missing quote, so it is recorded as no quote.
          fact.evidence && fact.evidence.trim() ? fact.evidence : null,
          'agrees',
        ]);
      } else if (report) {
        report.valueWithoutRecord += 1;
        if (!publisher) report.unregisteredSources.add(plan.sourceUrl);
      }
    }
  }

  // ---------- price ----------
  if (plan.price) {
    await client.query(
      `INSERT INTO vehicle_prices
         (vehicle_configuration_id, market_id, currency, amount_min, amount_max, price_kind,
          is_starting, source_id, retrieved_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (vehicle_configuration_id, market_id, price_kind) DO UPDATE SET
         currency = EXCLUDED.currency, amount_min = EXCLUDED.amount_min,
         amount_max = EXCLUDED.amount_max, is_starting = EXCLUDED.is_starting,
         source_id = EXCLUDED.source_id,
         retrieved_at = EXCLUDED.retrieved_at, updated_at = now()`,
      [
        configurationId,
        marketId,
        plan.price.currency,
        plan.price.min,
        plan.price.max,
        plan.price.kind,
        plan.price.isStarting,
        sourceId,
        plan.retrievedAt,
      ],
    );
  }

  return outcome;
}

class RowRejected extends Error {
  constructor(
    readonly reasonCode: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const fields = schemaFields();
  const counts: Counts = { inserted: 0, updated: 0, unchanged: 0, rejected: 0 };
  const report: VerificationReport = { valueWithoutRecord: 0, unregisteredSources: new Set() };
  const manifest = loadManifest(args);
  // A named batch replays its own files and nothing else: a file that belongs to another
  // manifest is not this run's business, which is what lets a batch be replayed after later
  // batches have landed. The protection stays: a listed file that is missing from disk or does
  // not match its recorded hash still refuses the run. Without --batch, or when --file or
  // --make narrows the run, the file set is what the tree holds and the check compares it whole.
  const files =
    manifest && !args.file && !args.make
      ? manifest.files.map((f) => resolve(repoRoot, f.path))
      : datasetFiles(args);
  let batchSha: string | null = null;
  if (manifest) {
    const check = verifyBatch(
      manifest,
      (path) => readOrNull(join(repoRoot, path)),
      files.map((f) => relative(repoRoot, f)),
    );
    if (!check.ok) {
      console.log(
        JSON.stringify({ ok: false, batch: manifest.id, problems: check.problems }, null, 2),
      );
      process.exitCode = 1;
      return;
    }
    batchSha = manifestSha256(manifest);
  }
  const rejections: { file: string; variant: string; reasonCode: string; reason: string }[] = [];

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  let runId: string | null = null;
  try {
    if (!args.dryRun) {
      if (manifest && batchSha) {
        const dates = manifest.files
          .map((f) => f.retrievedAt)
          .filter((d): d is string => !!d)
          .sort();
        await client.query(
          `INSERT INTO dataset_batches (id, description, manifest_sha256, file_count, row_count,
                                        first_retrieved_at, last_retrieved_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (id) DO UPDATE SET description = EXCLUDED.description,
             manifest_sha256 = EXCLUDED.manifest_sha256, file_count = EXCLUDED.file_count,
             row_count = EXCLUDED.row_count, first_retrieved_at = EXCLUDED.first_retrieved_at,
             last_retrieved_at = EXCLUDED.last_retrieved_at`,
          [
            manifest.id,
            manifest.description,
            batchSha,
            manifest.files.length,
            manifest.files.reduce((n, f) => n + f.rows, 0),
            dates[0] ?? null,
            dates[dates.length - 1] ?? null,
          ],
        );
      }
      runId = (
        await client.query<{ id: string }>(
          `INSERT INTO dataset_import_runs (source_path, batch_id, manifest_sha256)
           VALUES ($1,$2,$3) RETURNING id`,
          [relative(repoRoot, dataDir), manifest?.id ?? null, batchSha],
        )
      ).rows[0].id;
      // The run row is written before the data transaction so a failure can still be
      // recorded against it; the rows themselves commit or roll back together.
      await client.query('BEGIN');
      // The publisher registry first: a claim cannot be recorded against a publisher that
      // does not exist, and decision 1 counts publishers.
      await registerPublishers(client);
    }

    // One set for the whole run: a duplicate inside one batch is refused rather than merged.
    const seenIdentities = new Set<string>();
    for (const file of files) {
      const rel = relative(repoRoot, file);
      let model: DatasetModel;
      try {
        model = JSON.parse(readFileSync(file, 'utf8')) as DatasetModel;
      } catch (error) {
        counts.rejected += 1;
        rejections.push({
          file: rel,
          variant: '-',
          reasonCode: 'file_unreadable',
          reason: (error as Error).message,
        });
        continue;
      }
      const variants: DatasetVariant[] = model.variants ?? [];
      for (const variant of variants) {
        const planned = planRow({ filePath: rel, model, variant, schemaFields: fields });
        if (!planned.ok) {
          counts.rejected += 1;
          rejections.push({
            file: rel,
            variant: variant.name,
            reasonCode: planned.rejection.reasonCode,
            reason: planned.rejection.reason,
          });
          if (runId) await recordRejection(client, runId, rel, model, variant, planned.rejection);
          continue;
        }
        if (args.dryRun) {
          counts.inserted += 1;
          continue;
        }
        await client.query('SAVEPOINT row');
        try {
          const outcome = await writePlan(client, planned.plan, seenIdentities, report);
          await client.query('RELEASE SAVEPOINT row');
          counts[outcome] += 1;
        } catch (error) {
          await client.query('ROLLBACK TO SAVEPOINT row');
          counts.rejected += 1;
          const rejection =
            error instanceof RowRejected
              ? { reasonCode: error.reasonCode, reason: error.message, details: error.details }
              : { reasonCode: 'database_refused', reason: (error as Error).message };
          rejections.push({
            file: rel,
            variant: variant.name,
            reasonCode: rejection.reasonCode,
            reason: rejection.reason,
          });
          if (runId) await recordRejection(client, runId, rel, model, variant, rejection);
        }
      }
    }

    if (runId) await client.query('COMMIT');
    if (runId) {
      await client.query(
        `UPDATE dataset_import_runs SET finished_at = now(), status = 'completed',
                files_seen = $2, rows_seen = $3, rows_inserted = $4, rows_updated = $5,
                rows_unchanged = $6, rows_rejected = $7
          WHERE id = $1`,
        [
          runId,
          files.length,
          counts.inserted + counts.updated + counts.unchanged + counts.rejected,
          counts.inserted,
          counts.updated,
          counts.unchanged,
          counts.rejected,
        ],
      );
    }
  } catch (error) {
    if (runId) await client.query('ROLLBACK').catch(() => {});
    if (runId) {
      await client
        .query(
          `UPDATE dataset_import_runs SET finished_at = now(), status = 'failed', notes = $2 WHERE id = $1`,
          [runId, (error as Error).message],
        )
        .catch(() => {});
    }
    throw error;
  } finally {
    await client.end();
  }

  const summary = {
    dryRun: args.dryRun,
    files: files.length,
    inserted: counts.inserted,
    updated: counts.updated,
    unchanged: counts.unchanged,
    rejected: counts.rejected,
    // Rule 6: values stored with no claim behind them. Not an error in the run, but the
    // number the reviewer looks at, because a value with no record can never be confirmed.
    valueWithoutRecord: report.valueWithoutRecord,
    // Sources the dataset reads that have no registered publisher: their values are
    // imported unverified until someone registers the publisher deliberately.
    unregisteredSources: [...report.unregisteredSources].sort(),
    runId,
    rejections,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (counts.rejected > 0 && !args.dryRun) {
    console.error(
      `${counts.rejected} row(s) rejected; see dataset_import_rejections for run ${runId}`,
    );
  }
}

async function recordRejection(
  client: pg.Client,
  runId: string,
  filePath: string,
  model: DatasetModel,
  variant: DatasetVariant,
  rejection: { reasonCode: string; reason: string; details?: Record<string, unknown> },
): Promise<void> {
  await client.query(
    `INSERT INTO dataset_import_rejections (run_id, file_path, make, model, variant, reason_code, reason, details)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      runId,
      filePath,
      model.make ?? null,
      model.model ?? null,
      variant.name ?? null,
      rejection.reasonCode,
      rejection.reason,
      rejection.details ? JSON.stringify(rejection.details) : null,
    ],
  );
}

await main();
