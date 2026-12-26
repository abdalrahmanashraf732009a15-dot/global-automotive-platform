/**
 * What this job is about to write to, proved before the first migration runs.
 *
 * The database jobs get their PostgreSQL from a service container the runner registers, and the
 * only trustworthy statement about it comes from the runner's own job context
 * (job.services.postgres.id and .network) - not from a hostname, a port, a private range or a
 * value the workflow chose. This check proves the container, the network it is attached to, the
 * database name and the role, and it exits non-zero when any of them is not what the job claims.
 *
 * It runs before `db:migrate:deploy` and `db:seed`, so a job pointed at the wrong database stops
 * before it creates a table, and the seeder that follows keeps its own copy of the same guard.
 *
 *   CI=true GITHUB_ACTIONS=true GITHUB_JOB=… \
 *     CATALOGUE_SERVICE_CONTAINER_ID=… CATALOGUE_SERVICE_NETWORK=… \
 *     pnpm --filter @gap/db verify:job-database
 */
import pg from 'pg';
import { databaseUrl } from './env.js';
import {
  addressRefusal,
  annotate,
  declaredService,
  readServiceContainerAddress,
  serviceMetadataRefusal,
  SERVICE,
} from '../../../tools/ci/service-identity.mjs';

function refuse(code: string, detail: string): never {
  annotate('verify-job-database', code);
  throw new Error(`verify-job-database: ${detail}: refusing to continue`);
}

const meta = declaredService();
const metaProblem = serviceMetadataRefusal(meta);
if (metaProblem !== null) refuse('service_metadata_invalid', metaProblem);
const container = readServiceContainerAddress(meta);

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
  const addressProblem = addressRefusal(identity.addr, container);
  if (addressProblem !== null) refuse('target_address_refused', addressProblem);
  process.stdout.write(
    `verify-job-database: ${identity.db} as ${identity.role} on ${identity.addr ?? 'unix socket'}, ` +
      `service ${SERVICE.name} (${container.ok ? `network ${container.networkId}` : 'loopback'})\n`,
  );
} finally {
  await client.end();
}
