/**
 * The model lookup is brand-scoped, it creates nothing, and a miss or an ambiguity is a
 * refusal.
 *
 * This runs the real code both importers use — `upsertModel` / `lookupModelInBrand` for
 * the NHTSA path, `resolveModel` for the cars-pass path, and the whole `ingest` run —
 * against a real PostgreSQL: the repository's own migrations are applied to a throwaway
 * database on the server DATABASE_URL points at, so the unique keys that decide the answer
 * are the ones the catalogue actually carries (0046 made (brand_id, slug) unique;
 * `uq_model_name` already made (brand_id, name) unique). No production data, no
 * production ingest, no shared database.
 *
 * Isolation is settled before anything is created or migrated: the connection is opened
 * first and the server address PostgreSQL reports must be loopback. A unix socket
 * reports no address and is as local as loopback.
 *
 * Locally with no DATABASE_URL the file skips and says so. In CI a missing DATABASE_URL,
 * a non-loopback connection, or any skip is a failure: the gate is worth nothing if the
 * run it gates did not happen.
 *
 * Run: pnpm --filter @gap/db test:model-lookup
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { migrate } from '../src/migrate.js';
import { createScratchDb } from '../src/scratch-db.js';
import {
  describeLookupRefusal,
  MAKE_MISMATCH,
  normalizeModelName,
  resolveModelLookup,
} from '../../../scripts/ingestion/model-lookup.js';
import {
  ingest,
  isApprovedMake,
  lookupModelInBrand,
  TARGET_BRANDS,
  upsertModel,
  type TargetBrand,
} from '../../../scripts/ingestion/ingest-nhtsa.js';
import { resolveModel } from '../scripts/lib/model-resolve.mjs';
import {
  addressRefusal,
  annotate,
  declaredService,
  readServiceContainerAddress,
  SERVICE,
  serviceMetadataRefusal,
} from '../../../tools/ci/service-identity.mjs';
import { mkdtemp } from 'node:fs/promises';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { frozenCounters } from './import-fixture.mjs';

const databaseUrl = process.env.DATABASE_URL;

/** The one job this database test may run in, as the runner names it in the workflow. */
const JOB = 'database';

if (!databaseUrl) {
  if (process.env.CI) {
    throw new Error(
      'model-brand-lookup: CI ran without DATABASE_URL, so the behavioural test did not execute',
    );
  }
  test('model-brand-lookup', { skip: 'no DATABASE_URL: behavioural database test not run' });
} else {
  let scratch: Awaited<ReturnType<typeof createScratchDb>> | undefined;
  let db: pg.Client;

  test.before(async () => {
    /* Isolation first: nothing is created, migrated or written until every identity check
       below has passed. */

    /* The job itself. In CI this test may only run in the Database job, and the runner
       says which job it is - not the step, not a variable the workflow sets. */
    const job = process.env.GITHUB_JOB ?? '';
    const actions = process.env.GITHUB_ACTIONS ?? '';
    if (process.env.CI && (actions !== 'true' || job !== JOB)) {
      annotate('model-brand-lookup', 'wrong_job');
      throw new Error(
        `model-brand-lookup: the runner reports job "${job}" (actions "${actions}"), not "${JOB}": refusing to run`,
      );
    }

    const meta = declaredService();
    const metaProblem = serviceMetadataRefusal(meta);
    if (process.env.CI && metaProblem !== null) {
      annotate('model-brand-lookup', 'service_metadata_invalid');
      throw new Error(`model-brand-lookup: ${metaProblem}: refusing to run`);
    }
    const container =
      metaProblem === null ? readServiceContainerAddress(meta) : { ok: false, reason: metaProblem };

    /* The parent connection is proved before the scratch database exists: this job's own
       database, this job's own role, and an address that is loopback or that container. */
    const probe = new pg.Client({ connectionString: databaseUrl });
    await probe.connect();
    const parent = (
      await probe.query<{ db: string; role: string; addr: string | null }>(
        'SELECT current_database() AS db, current_user AS role, host(inet_server_addr()) AS addr',
      )
    ).rows[0];
    await probe.end();
    if (parent?.db !== SERVICE.database || parent?.role !== SERVICE.role) {
      annotate('model-brand-lookup', 'parent_target_mismatch');
      throw new Error(
        `model-brand-lookup: the parent connection is ${parent?.db} as ${parent?.role}, not ${SERVICE.database} as ${SERVICE.role}: refusing to run`,
      );
    }
    const parentProblem = addressRefusal(parent.addr, container);
    if (parentProblem !== null) {
      annotate('model-brand-lookup', 'parent_address_refused');
      throw new Error(`model-brand-lookup: ${parentProblem}: refusing to run`);
    }

    scratch = await createScratchDb('model_lookup_test');
    /* The scratch target is checked on its own connection before a single migration runs
       against it: same service, same role, the name this test just generated. */
    db = new pg.Client({ connectionString: scratch.url });
    await db.connect();
    const scratchIdentity = (
      await db.query<{ db: string; role: string; addr: string | null }>(
        'SELECT current_database() AS db, current_user AS role, host(inet_server_addr()) AS addr',
      )
    ).rows[0];
    const scratchAddress = addressRefusal(scratchIdentity?.addr ?? null, container);
    if (scratchIdentity?.db !== scratch.name) {
      annotate('model-brand-lookup', 'scratch_name_mismatch');
      throw new Error('model-brand-lookup: the scratch connection is not the database it created');
    }
    if (scratchIdentity?.role !== SERVICE.role) {
      annotate('model-brand-lookup', 'scratch_role_mismatch');
      throw new Error('model-brand-lookup: the scratch connection is not the job role');
    }
    if (scratchAddress !== null) {
      annotate('model-brand-lookup', 'scratch_address_refused');
      throw new Error(`model-brand-lookup: the scratch connection: ${scratchAddress}`);
    }
    /* And on the same URL: same host, port and role as the parent, only the database name
       differs. The scratch is not a second server that happens to look similar. */
    const parentUrl = new URL(databaseUrl);
    const scratchUrl = new URL(scratch.url);
    if (scratchUrl.host !== parentUrl.host || scratchUrl.username !== parentUrl.username) {
      annotate('model-brand-lookup', 'scratch_url_changed');
      throw new Error(
        `model-brand-lookup: the scratch URL is ${scratchUrl.host} as ${scratchUrl.username}, while the parent URL is ${parentUrl.host} as ${parentUrl.username}: refusing to run`,
      );
    }
    /* The scratch is the same target as the parent: the same address, not merely an
       address each of them happens to be allowed on. */
    if (scratchIdentity?.addr !== parent?.addr) {
      annotate('model-brand-lookup', 'scratch_target_changed');
      throw new Error(
        `model-brand-lookup: the scratch connection is on ${scratchIdentity?.addr ?? 'no address'} while the parent is on ${parent?.addr ?? 'no address'}: refusing to run`,
      );
    }

    /* The engine, before anything is migrated. */
    const engine = (await db.query<{ version: string }>('SELECT version() AS version')).rows[0]
      ?.version;
    if (!engine || !engine.startsWith('PostgreSQL ')) {
      annotate('model-brand-lookup', 'engine_not_postgresql');
      throw new Error('model-brand-lookup: the scratch target does not report PostgreSQL');
    }
    const identity = scratchIdentity;
    process.stdout.write(
      `model-brand-lookup: pre-migrate target ${identity?.db} as ${identity?.role} on ${identity?.addr ?? 'unix socket'} (${container.ok ? `service network ${container.networkId}` : 'loopback'}) - ${engine.split(' on ')[0]}\n`,
    );
    await migrate(scratch.url, 'up');
    /* And after: the migrations left this same database, on the same address. */
    const afterMigrate = await db.query<{ db: string; addr: string | null }>(
      'SELECT current_database() AS db, host(inet_server_addr()) AS addr',
    );
    if (
      afterMigrate.rows[0]?.db !== scratch.name ||
      addressRefusal(afterMigrate.rows[0]?.addr ?? null, container) !== null
    ) {
      throw new Error('model-brand-lookup: the migrations did not land on the scratch database');
    }
    process.stdout.write(
      `model-brand-lookup: migrated scratch database ${scratch.name} on ${afterMigrate.rows[0]?.addr ?? 'unix socket'}\n`,
    );
  });

  test.after(async () => {
    await db?.end();
    await scratch?.drop();
  });

  /** Two real brands that both sell a Duster, and nothing else. */
  async function seedBrands(): Promise<{ renault: string; dacia: string }> {
    await db.query('TRUNCATE vehicle_models, brands, manufacturers RESTART IDENTITY CASCADE');
    await db.query(`
      INSERT INTO manufacturers (name, slug)
        VALUES ('Renault Group', 'renault-group'), ('Stellantis', 'stellantis');
      INSERT INTO brands (manufacturer_id, name, slug)
        SELECT id, 'Renault', 'renault' FROM manufacturers WHERE slug = 'renault-group';
      INSERT INTO brands (manufacturer_id, name, slug)
        SELECT id, 'Dacia', 'dacia' FROM manufacturers WHERE slug = 'stellantis';
    `);
    const { rows } = await db.query<{ id: string; name: string }>('SELECT id, name FROM brands');
    const byName = new Map(rows.map((row) => [row.name, row.id]));
    return { renault: byName.get('Renault') as string, dacia: byName.get('Dacia') as string };
  }

  async function modelCount(): Promise<number> {
    const { rows } = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM vehicle_models');
    return rows[0].n;
  }

  test('the same slug under two brands returns each brand its own row', async () => {
    const { renault, dacia } = await seedBrands();
    await db.query(`
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Duster', 'duster' FROM brands WHERE name = 'Renault';
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Duster', 'duster' FROM brands WHERE name = 'Dacia';
    `);
    const { rows } = await db.query<{ id: string; brand_id: string }>(
      "SELECT id, brand_id FROM vehicle_models WHERE slug = 'duster'",
    );
    assert.equal(rows.length, 2, 'the fixture holds one Duster under each brand');

    const [daciaId, daciaCreated] = await upsertModel(db as never, dacia, 'Duster');
    const [renaultId, renaultCreated] = await upsertModel(db as never, renault, 'Duster');

    assert.equal(daciaCreated, false);
    assert.equal(renaultCreated, false);
    assert.equal(daciaId, rows.find((row) => row.brand_id === dacia)?.id);
    assert.equal(renaultId, rows.find((row) => row.brand_id === renault)?.id);
    assert.notEqual(daciaId, renaultId, 'each brand got its own row, not the other brand’s');
  });

  test('a plain miss refuses, and writes nothing, with no constraint involved', async () => {
    const { renault } = await seedBrands();
    await db.query(`
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Clio', 'clio' FROM brands WHERE name = 'Renault';
    `);
    const before = await modelCount();
    const snapshot = await db.query('SELECT id, name, slug FROM vehicle_models ORDER BY id');

    // No slug collision and no name collision: the row simply does not exist.
    await assert.rejects(
      () => upsertModel(db as never, renault, 'Sandero'),
      /no row named "sandero" under brand .*: refused, nothing created/,
    );

    assert.equal(await modelCount(), before, 'a refused miss creates nothing');
    const after = await db.query('SELECT id, name, slug FROM vehicle_models ORDER BY id');
    assert.deepEqual(after.rows, snapshot.rows, 'no row changed');
  });

  test('an ambiguity refuses on a slug nothing conflicts with, and leaves every row alone', async () => {
    const { renault } = await seedBrands();
    await db.query(`
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Duster', 'duster' FROM brands WHERE name = 'Renault';
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Duster.', 'duster-two' FROM brands WHERE name = 'Renault';
    `);
    const before = await modelCount();
    const snapshot = await db.query('SELECT id, name, slug FROM vehicle_models ORDER BY id');

    await assert.rejects(
      () => upsertModel(db as never, renault, 'Duster'),
      /is ambiguous under brand .*: refused, nothing linked/,
    );

    assert.equal(await modelCount(), before, 'an ambiguous lookup writes nothing');
    const after = await db.query('SELECT id, name, slug FROM vehicle_models ORDER BY id');
    assert.deepEqual(after.rows, snapshot.rows, 'no row changed');
  });

  test('an alias is matched inside the brand by the shared decision, and only there', () => {
    // No approved alias source exists in the catalogue today (there is no alias column or
    // table, and no reviewed alias file), so neither import path passes aliases: this
    // asserts the decision itself, not a wiring that does not exist.
    const rows = [{ id: 'row-1', name: 'Duster Oroch', aliases: ['Duster'] }];
    assert.deepEqual(resolveModelLookup('brand-1', 'Duster Oroch', [], rows), {
      kind: 'found',
      modelId: 'row-1',
    });
    assert.deepEqual(resolveModelLookup('brand-1', 'Duster', ['Duster Oroch'], rows), {
      kind: 'found',
      modelId: 'row-1',
    });
    assert.equal(resolveModelLookup('brand-1', 'Logan', [], rows).kind, 'miss');
    /* A glued brand prefix is the same model, not a second row. */
    assert.deepEqual(
      resolveModelLookup(
        'brand-1',
        'ChevyCruze',
        [],
        [{ id: 'row-2', name: 'Cruze' }],
        'Chevrolet',
      ),
      { kind: 'found', modelId: 'row-2' },
    );
  });

  test('a record resolving through an alias onto a held row is refused as pending', () => {
    const rows = [{ id: 'row-optra', name: 'Optra', aliases: ['Cruze'], brand_name: 'Chevrolet' }];
    assert.equal(resolveModelLookup('brand-1', 'Cruze', [], rows, 'Chevrolet').kind, 'pending');
    assert.equal(resolveModelLookup('brand-1', 'Cruze', [], rows).kind, 'pending');
  });

  test('case, spacing, hyphens and NFKC do not decide a lookup', () => {
    assert.equal(normalizeModelName('  MERCEDES-BENZ  '), 'mercedes benz');
    assert.equal(normalizeModelName('C_Class'), 'c class');
    assert.equal(normalizeModelName('Ｃ－Ｃｌａｓｓ'), 'c class', 'NFKC folds the full-width form');
    const rows = [{ id: 'row-1', name: 'C-Class' }];
    assert.deepEqual(resolveModelLookup('brand-1', 'c class', [], rows), {
      kind: 'found',
      modelId: 'row-1',
    });
  });

  /*
   * The cars-pass importer resolves models through this function; the script itself is a
   * top-level program that reads a dataset file and opens its own connection, so the
   * shared decision is tested here through the same function it calls, against the same
   * migrated database.
   */
  test('the cars-pass path refuses a miss and an ambiguity, and writes nothing', async () => {
    const { renault, dacia } = await seedBrands();
    await db.query(`
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Duster', 'duster' FROM brands WHERE name = 'Renault';
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Duster', 'duster' FROM brands WHERE name = 'Dacia';
    `);
    const { rows } = await db.query<{ id: string; brand_id: string }>(
      "SELECT id, brand_id FROM vehicle_models WHERE slug = 'duster'",
    );
    const renaultId = await resolveModel(db as never, { brandId: renault, name: 'Duster' });
    const daciaId = await resolveModel(db as never, { brandId: dacia, name: 'Duster' });
    assert.equal(renaultId, rows.find((row) => row.brand_id === renault)?.id);
    assert.equal(daciaId, rows.find((row) => row.brand_id === dacia)?.id);
    assert.notEqual(renaultId, daciaId);

    // A plain miss: refused, nothing written.
    const before = await modelCount();
    await assert.rejects(
      () => resolveModel(db as never, { brandId: renault, name: 'Kangoo' }),
      /no row named "kangoo" under brand .*: refused, nothing created/,
    );
    assert.equal(await modelCount(), before, 'the cars-pass path writes nothing on a miss');

    // An ambiguity on a slug nothing conflicts with: refused, rows unchanged.
    await db.query(`
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Clio.', 'clio-two' FROM brands WHERE name = 'Renault';
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Clio', 'clio' FROM brands WHERE name = 'Renault';
    `);
    const count = await modelCount();
    const snapshot = await db.query('SELECT id, name, slug FROM vehicle_models ORDER BY id');
    await assert.rejects(
      () => resolveModel(db as never, { brandId: renault, name: 'CLIO' }),
      /is ambiguous under brand .*: refused, nothing linked/,
    );
    assert.equal(await modelCount(), count, 'an ambiguous row writes nothing');
    const after = await db.query('SELECT id, name, slug FROM vehicle_models ORDER BY id');
    assert.deepEqual(after.rows, snapshot.rows, 'no row changed');
  });

  /*
   * The whole ingestion run, driven by a stub vPIC. One brand answers with a make that is
   * not its own; another model is already in the catalogue and must be reused. The run
   * creates no model: every model it does not hold is a refused row with its reason, and
   * the rows that are fine still land.
   */
  test('a run refuses what it does not hold, quarantines a wrong make, and keeps the good rows', async () => {
    const { renault } = await seedBrands();
    await db.query(`
      INSERT INTO manufacturers (name, slug) VALUES ('Bayerische Motoren Werke', 'bmw-ag');
      INSERT INTO brands (manufacturer_id, name, slug)
        SELECT id, 'BMW', 'bmw' FROM manufacturers WHERE slug = 'bmw-ag';
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'Model One', 'bmw-model-one' FROM brands WHERE slug = 'bmw';
    `);
    const seeded = await db.query<{ id: string }>(
      "SELECT id FROM vehicle_models WHERE slug = 'bmw-model-one'",
    );
    const manifestsDir = await mkdtemp(join(tmpdir(), 'ingest-manifests-'));
    const stub = {
      // ingest() reports the client's call counters at the end of a run.
      stats: { network: 0, cached: 0 },
      async makesForVehicleType() {
        return TARGET_BRANDS.map((brand, index) => ({
          makeId: 1000 + index,
          makeName: brand.vpicMake,
        }));
      },
      async modelsForMakeYear(make: string, year: number) {
        // Kia answers with a make that is not its own: the row must be quarantined.
        if (make === 'KIA') {
          return [{ makeId: 1, makeName: 'HYUNDAI', modelName: 'Duster', modelYear: year }];
        }
        return [{ makeId: 2, makeName: make, modelName: 'Model One', modelYear: year }];
      },
    };

    const before = await modelCount();
    const brandsBefore = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM brands');
    const manufacturersBefore = await db.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM manufacturers',
    );
    const manifest = await ingest(db as never, [2024], false, manifestsDir, stub as never);

    const quarantined = manifest.quarantined.filter((entry) => entry.reason === MAKE_MISMATCH);
    assert.equal(quarantined.length, 1, 'exactly one make_mismatch is recorded');
    assert.equal(quarantined[0].key, 'kia/kia-duster');
    assert.equal(quarantined[0].detail.vpic_make_name, 'HYUNDAI');

    const duster = await db.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM vehicle_models WHERE name = 'Duster'",
    );
    assert.equal(duster.rows[0].n, 0, 'the quarantined row created no model under any brand');

    // The seeded BMW row is the run's answer for BMW: reused, not created.
    assert.ok(
      manifest.skipped.models.includes(seeded.rows[0].id),
      'the model that was already there is reused',
    );

    // Every other brand's model is absent from the catalogue, so its row is refused with
    // a reason and the run carries on. Nothing is created.
    const refusals = manifest.failed.filter((entry) => entry.entity === 'vehicle_models');
    // Ten target brands: BMW's model is reused and Kia's row was quarantined before the
    // lookup, so the remaining eight are refused rows.
    assert.equal(refusals.length, TARGET_BRANDS.length - 2, 'one refused row per remaining brand');
    for (const refusal of refusals) {
      assert.match(refusal.error, /refused, nothing created/);
    }
    assert.equal(await modelCount(), before, 'the run created no model at all');
    /* What the run did write is the manufacturer and brand rows it is supposed to write:
       those are created before the model loop, and the run's transaction is the caller's
       (main() wraps it in BEGIN/COMMIT), so they persist. Stated as a count rather than
       claimed as "no writes at all". */
    const brandsAfter = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM brands');
    const manufacturersAfter = await db.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM manufacturers',
    );
    assert.ok(
      brandsAfter.rows[0].n > brandsBefore.rows[0].n,
      'the run created the brands it imports for; only models were refused',
    );
    assert.ok(manufacturersAfter.rows[0].n > manufacturersBefore.rows[0].n);
    assert.ok(renault, 'the fixture brands are still there');
  });

  test('a make the brand does not own is a make_mismatch, before the lookup', () => {
    const renault: TargetBrand = { name: 'Renault', slug: 'renault', vpicMake: 'RENAULT' };
    const mercedes: TargetBrand = {
      name: 'Mercedes-Benz',
      slug: 'mercedes-benz',
      vpicMake: 'MERCEDES-BENZ',
      aliases: ['MERCEDES BENZ'],
    };
    assert.equal(isApprovedMake('RENAULT', renault), true);
    assert.equal(isApprovedMake('DACIA', renault), false);
    assert.equal(isApprovedMake('MERCEDES BENZ', mercedes), true);
    assert.equal(MAKE_MISMATCH, 'make_mismatch');
  });

  test('the refusal sentence names what was refused, and the lookup reads without writing', async () => {
    assert.match(
      describeLookupRefusal({ kind: 'miss', brandId: 'b1', normalizedName: 'duster' }),
      /no row named "duster" under brand b1/,
    );
    assert.match(
      describeLookupRefusal({
        kind: 'ambiguous',
        brandId: 'b1',
        normalizedName: 'duster',
        candidateIds: ['a', 'b'],
      }),
      /ambiguous under brand b1 \(a, b\)/,
    );
    const { renault } = await seedBrands();
    const before = await modelCount();
    const lookup = await lookupModelInBrand(db as never, renault, 'Nothing Here');
    assert.equal(lookup.kind, 'miss');
    assert.equal(await modelCount(), before, 'the lookup wrote nothing');
  });

  /*
   * The cars-pass loop itself, not a helper: the script is spawned with a one-row fixture
   * and the scratch database, so what runs is the code that ships — its per-row try, its
   * model lookup, and its BEGIN/ROLLBACK around a refused record.
   */
  function oneRowFixture(model: string): string {
    const data = JSON.parse(
      readFileSync(
        fileURLToPath(new URL('../../../apps/web/src/data/cars-pass.json', import.meta.url)),
        'utf8',
      ),
    ) as {
      cars: Record<string, unknown>[];
    };
    const row = { ...data.cars[0] };
    delete row.generation;
    row.id = 'fixture-cars-pass-row';
    row.make = 'Audi';
    row.model = model;
    const dir = mkdtempSync(join(tmpdir(), 'cars-pass-fixture-'));
    const file = join(dir, 'cars.json');
    writeFileSync(file, JSON.stringify({ ...frozenCounters([row]), cars: [row] }));
    return file;
  }

  function runImport(file: string) {
    return spawnSync(process.execPath, ['packages/db/scripts/import-cars-pass.mjs', file], {
      cwd: fileURLToPath(new URL('../../../', import.meta.url)),
      env: { ...process.env, DATABASE_URL: scratch!.url },
      encoding: 'utf8',
      timeout: 120_000,
    });
  }

  test('the cars-pass importer imports a row whose model its brand holds', async () => {
    await db.query('TRUNCATE vehicle_models, brands, manufacturers RESTART IDENTITY CASCADE');
    await db.query(`
      INSERT INTO manufacturers (name, slug) VALUES ('Audi AG', 'audi-ag');
      INSERT INTO brands (manufacturer_id, name, slug)
        SELECT id, 'Audi', 'audi' FROM manufacturers WHERE slug = 'audi-ag';
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'A3 Sedan', 'a3-sedan' FROM brands WHERE slug = 'audi';
    `);
    const before = await modelCount();

    const run = runImport(oneRowFixture('A3 Sedan'));

    assert.equal(run.status, 0, `import failed: ${run.stderr?.slice(-600)}`);
    assert.equal(await modelCount(), before, 'the importer reused the model; it created none');
    const trims = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM trims');
    assert.ok(trims.rows[0].n > 0, 'the row itself was imported');
  });

  test('the cars-pass importer refuses a row whose model its brand does not hold, and rolls back', async () => {
    await db.query('TRUNCATE vehicle_models, brands, manufacturers RESTART IDENTITY CASCADE');
    await db.query(`
      INSERT INTO manufacturers (name, slug) VALUES ('Audi AG', 'audi-ag');
      INSERT INTO brands (manufacturer_id, name, slug)
        SELECT id, 'Audi', 'audi' FROM manufacturers WHERE slug = 'audi-ag';
    `);
    const modelsBefore = await modelCount();
    const brandsBefore = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM brands');

    const run = runImport(oneRowFixture('A3 Sedan'));

    assert.notEqual(run.status, 0, 'a refused record fails the import');
    assert.match(
      run.stderr ?? '',
      /no row named "a3 sedan" under brand .*: refused, nothing created/,
    );
    assert.equal(await modelCount(), modelsBefore, 'no model was created for the refused row');
    const brandsAfter = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM brands');
    assert.equal(
      brandsAfter.rows[0].n,
      brandsBefore.rows[0].n,
      'the import rolled back, so nothing it wrote survives',
    );
  });

  test('the cars-pass importer refuses an ambiguous model name, and rolls back', async () => {
    await db.query('TRUNCATE vehicle_models, brands, manufacturers RESTART IDENTITY CASCADE');
    await db.query(`
      INSERT INTO manufacturers (name, slug) VALUES ('Audi AG', 'audi-ag');
      INSERT INTO brands (manufacturer_id, name, slug)
        SELECT id, 'Audi', 'audi' FROM manufacturers WHERE slug = 'audi-ag';
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'A3 Sedan', 'a3-sedan' FROM brands WHERE slug = 'audi';
      INSERT INTO vehicle_models (brand_id, name, slug)
        SELECT id, 'A3 Sedan.', 'a3-sedan-two' FROM brands WHERE slug = 'audi';
    `);
    const modelsBefore = await modelCount();
    const brandsBefore = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM brands');
    const snapshot = await db.query('SELECT id, name, slug FROM vehicle_models ORDER BY id');

    const run = runImport(oneRowFixture('A3 Sedan'));

    assert.notEqual(run.status, 0, 'a refused record fails the import');
    assert.match(run.stderr ?? '', /is ambiguous under brand .*: refused, nothing linked/);
    assert.match(run.stderr ?? '', /import rolled back at record/);
    assert.equal(await modelCount(), modelsBefore, 'no model was created or linked');
    const brandsAfter = await db.query<{ n: number }>('SELECT count(*)::int AS n FROM brands');
    assert.equal(brandsAfter.rows[0].n, brandsBefore.rows[0].n, 'the import rolled back');
    const after = await db.query('SELECT id, name, slug FROM vehicle_models ORDER BY id');
    assert.deepEqual(after.rows, snapshot.rows, 'no row changed');
  });
}
