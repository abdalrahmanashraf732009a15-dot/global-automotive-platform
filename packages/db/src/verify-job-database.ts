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
    `verify-job-database: ${identity.db} as ${identity.role} on ${identity.addr ?? 'unix socket'}, ` +
      `service ${SERVICE.name} (${container.ok ? `network ${container.networkId}` : 'loopback'})\n`,
  );
} finally {
  await client.end();
}
