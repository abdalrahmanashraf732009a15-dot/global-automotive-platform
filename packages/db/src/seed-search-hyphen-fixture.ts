/**
 * The 39 BMW rows the public baseline answers with, in the job's own database.
 *
 * The baseline was observed on the deployed app: "بي ام دبليو" (spaces) answers 39 vehicles
 * across four pages (12+12+12+3) on the web pages and in the API, and "بي-ام-دبليو" (hyphens)
 * answers nothing. The ids are that public set, frozen in apps/web/e2e/fixtures/bmw-39-ids.json
 * so the tests assert the exact set rather than a count.
 *
 * Only the minimum the search reads is written: a market, a manufacturer, the brand, one model,
 * a generation, a production year, a trim per row, one transmission, one drivetrain, the Arabic
 * name of the brand as a translation row, and one Mercedes-Benz row as the Latin control.
 * Nothing is copied from a database - no dump, no production connection, no personal data.
 *
 * Where it may write. This seeder refuses to run outside the CI job that owns the database it
 * writes to, and it proves the target before the first write, with the same guard the database
 * test uses (tools/ci/service-identity.mjs): the runner's own job, the service container it
 * registered, the network that container is attached to, the database name and the role. A
 * missing identity, a container that is not the one named, a network the container is not on,
 * or a connection that reaches anything but this job's own service is a refusal, not a warning.
 * Run it locally against a development database and it will refuse, on purpose.
 *
 *   CI=true GITHUB_ACTIONS=true GITHUB_JOB=search-hyphen-candidate \
 *     CATALOGUE_SERVICE_CONTAINER_ID=… CATALOGUE_SERVICE_NETWORK=… \
 *     pnpm --filter @gap/db seed:search-hyphen
 *
 * Re-running is a no-op.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { databaseUrl } from './env.js';
import {
  annotate,
  declaredService,
  readServiceContainerAddress,
  serviceMetadataRefusal,
  SERVICE,
} from '../../../tools/ci/service-identity.mjs';

/** The only jobs this seeder may write in: the two that run the Arabic search comparison. */
const JOBS = ['search-hyphen-baseline', 'search-hyphen-candidate'];

const fixture = JSON.parse(
  readFileSync(
    fileURLToPath(new URL('../../../apps/web/e2e/fixtures/bmw-39-ids.json', import.meta.url)),
    'utf8',
  ),
) as { querySpaced: string; queryHyphenated: string; ids: string[] };

const ID = {
  manufacturer: 'b0000000-0000-4000-8000-000000000001',
  brand: 'b0000000-0000-4000-8000-000000000002',
  model: 'b0000000-0000-4000-8000-000000000003',
  generation: 'b0000000-0000-4000-8000-000000000004',
  year: 'b0000000-0000-4000-8000-000000000005',
  transmission: 'b0000000-0000-4000-8000-000000000006',
  drivetrain: 'b0000000-0000-4000-8000-000000000007',
  translation: 'b0000000-0000-4000-8000-000000000008',
  mercedesManufacturer: 'b0000000-0000-4000-8000-000000000011',
  mercedesBrand: 'b0000000-0000-4000-8000-000000000012',
  mercedesModel: 'b0000000-0000-4000-8000-000000000013',
  mercedesGeneration: 'b0000000-0000-4000-8000-000000000014',
  mercedesYear: 'b0000000-0000-4000-8000-000000000015',
  mercedesTrim: 'b0000000-0000-4000-8000-000000000016',
  mercedesConfiguration: 'b0000000-0000-4000-8000-000000000017',
};

function refuse(code: string, detail: string): never {
  annotate('seed-search-hyphen', code);
  throw new Error(`seed-search-hyphen: ${detail}: refusing to write`);
}

/* The job itself. A seeder that writes catalogue rows may only run in the jobs that ask for it. */
const job = process.env.GITHUB_JOB ?? '';
const actions = process.env.GITHUB_ACTIONS ?? '';
if (process.env.CI !== 'true' || actions !== 'true' || !JOBS.includes(job)) {
  refuse(
    'wrong_job',
    `this seeder writes only in CI, in ${JOBS.join(' or ')}; it was asked to run in "${job}" (CI "${process.env.CI ?? ''}", actions "${actions}")`,
  );
}

/* The target, before anything is written: this job's own service, database and role. */
const meta = declaredService();
const metaProblem = serviceMetadataRefusal(meta);
if (metaProblem !== null) refuse('service_metadata_invalid', metaProblem);
const container = readServiceContainerAddress(meta);

/* 1. The container, before a socket is opened. addressRefusal accepts loopback first, which is
     right for a database test that may legitimately run on a developer's machine; these two jobs
     are not that, so the container has to be proven here or nothing else is asked. */
if (!container.ok) {
  refuse(
    'service_container_unproven',
    `the job's service container could not be identified (${container.reason ?? 'unknown'})`,
  );
}

/* 2. The connection string, as a URL, before a socket is opened: the job's own service, database
     and role. The value is never printed - only which part disagreed. */
const target = new URL(databaseUrl);
const urlDatabase = target.pathname.replace(/^\//, '');
const urlUser = decodeURIComponent(target.username);
const urlPort = target.port === '' ? '5432' : target.port;
const loopbackHost = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(target.hostname);
if (
  !loopbackHost ||
  urlPort !== '5432' ||
  urlDatabase !== SERVICE.database ||
  urlUser !== SERVICE.role
) {
  refuse(
    'target_url_mismatch',
    `the connection string does not name ${SERVICE.database} as ${SERVICE.role} on port 5432 of this machine ` +
      `(host ${loopbackHost ? 'loopback' : 'not loopback'}, port ${urlPort}, database ${urlDatabase === SERVICE.database ? 'expected' : 'unexpected'}, user ${urlUser === SERVICE.role ? 'expected' : 'unexpected'})`,
  );
}

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  const identity = (
    await client.query<{ db: string; role: string; addr: string | null }>(
      'SELECT current_database() AS db, current_user AS role, host(inet_server_addr()) AS addr',
    )
  ).rows[0];
  if (identity?.db !== SERVICE.database || identity?.role !== SERVICE.role) {
    refuse(
      'target_mismatch',
      `the connection is ${identity?.db ?? 'no database'} as ${identity?.role ?? 'no role'}, not ${SERVICE.database} as ${SERVICE.role}`,
    );
  }
  /* 3. The address the server reports, which is the server's own - inet_server_addr() is the
     socket inside the container, not the host and port this side dialled. So it has to be the
     container's address on the job's network, exactly. The loopback in DATABASE_URL is the client
     end of a published port and says nothing about where the server is; accepting it here would
     accept any server that answered on this machine. */
  if (identity.addr !== container.address) {
    refuse(
      'target_address_refused',
      `the connection reports ${identity.addr ?? 'no address'}, not the service container's address`,
    );
  }
  process.stdout.write(
    `seed-search-hyphen: job ${job}, ${identity.db} as ${identity.role} on ${identity.addr ?? 'unix socket'}\n`,
  );

  await client.query('BEGIN');

  const market = await client.query<{ id: string }>(`SELECT id FROM markets WHERE code = 'AE'`);
  let marketId = market.rows[0]?.id;
  if (!marketId) {
    const created = await client.query<{ id: string }>(
      `INSERT INTO markets (code, name) VALUES ('AE','United Arab Emirates') RETURNING id`,
    );
    marketId = created.rows[0].id;
  }

  await client.query(
    `INSERT INTO manufacturers (id, name, slug) VALUES ($1,'BMW AG','hyphen-bmw-ag')
     ON CONFLICT (id) DO NOTHING`,
    [ID.manufacturer],
  );
  await client.query(
    `INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ($1,$2,'BMW','hyphen-bmw')
     ON CONFLICT (id) DO NOTHING`,
    [ID.brand, ID.manufacturer],
  );
  await client.query(
    `INSERT INTO vehicle_models (id, brand_id, name, slug, status)
     VALUES ($1,$2,'BMW 1 Series','hyphen-bmw-1-series','published') ON CONFLICT (id) DO NOTHING`,
    [ID.model, ID.brand],
  );
  await client.query(
    `INSERT INTO generations (id, model_id, code) VALUES ($1,$2,'HYPHEN') ON CONFLICT (id) DO NOTHING`,
    [ID.generation, ID.model],
  );
  await client.query(
    `INSERT INTO production_years (id, generation_id, market_id, model_id, model_year)
     VALUES ($1,$2,$3,$4,2026) ON CONFLICT (id) DO NOTHING`,
    [ID.year, ID.generation, marketId, ID.model],
  );
  await client.query(
    `INSERT INTO transmissions (id, code, type) VALUES ($1,'HYPHEN-CVT','automatic')
     ON CONFLICT (id) DO NOTHING`,
    [ID.transmission],
  );
  await client.query(
    `INSERT INTO drivetrains (id, code, name) VALUES ($1,'HYPHEN-AWD','All-wheel drive')
     ON CONFLICT (id) DO NOTHING`,
    [ID.drivetrain],
  );
  await client.query(
    `INSERT INTO translations (id, entity_type, entity_id, field, locale_code, value)
     VALUES ($1,'brand',$2,'name','ar',$3) ON CONFLICT (id) DO NOTHING`,
    [ID.translation, ID.brand, fixture.querySpaced],
  );

  for (const [index, configuration] of fixture.ids.entries()) {
    const trim = `b0000000-0000-4000-9000-${String(index + 1).padStart(12, '0')}`;
    await client.query(
      `INSERT INTO trims (id, production_year_id, name) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING`,
      [trim, ID.year, `320i ${index + 1}`],
    );
    await client.query(
      `INSERT INTO vehicle_configurations (id, trim_id, transmission_id, drivetrain_id)
       VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
      [configuration, trim, ID.transmission, ID.drivetrain],
    );
  }

  await client.query(
    `INSERT INTO manufacturers (id, name, slug) VALUES ($1,'Mercedes-Benz AG','hyphen-mercedes-ag')
     ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesManufacturer],
  );
  await client.query(
    `INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ($1,$2,'Mercedes-Benz','hyphen-mercedes')
     ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesBrand, ID.mercedesManufacturer],
  );
  await client.query(
    `INSERT INTO vehicle_models (id, brand_id, name, slug, status)
     VALUES ($1,$2,'C-Class','hyphen-c-class','published') ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesModel, ID.mercedesBrand],
  );
  await client.query(
    `INSERT INTO generations (id, model_id, code) VALUES ($1,$2,'HYPHEN-MB') ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesGeneration, ID.mercedesModel],
  );
  await client.query(
    `INSERT INTO production_years (id, generation_id, market_id, model_id, model_year)
     VALUES ($1,$2,$3,$4,2026) ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesYear, ID.mercedesGeneration, marketId, ID.mercedesModel],
  );
  await client.query(
    `INSERT INTO trims (id, production_year_id, name) VALUES ($1,$2,'C 200') ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesTrim, ID.mercedesYear],
  );
  await client.query(
    `INSERT INTO vehicle_configurations (id, trim_id, transmission_id, drivetrain_id)
     VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING`,
    [ID.mercedesConfiguration, ID.mercedesTrim, ID.transmission, ID.drivetrain],
  );

  await client.query('COMMIT');
  process.stdout.write(
    `seed-search-hyphen: ${fixture.ids.length} BMW rows and 1 Mercedes-Benz control in place\n`,
  );
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
