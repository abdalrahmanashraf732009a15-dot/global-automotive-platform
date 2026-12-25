/* Which PostgreSQL a CI job is allowed to write to, and how that is established.
 *
 * The job's service is declared in the workflow, and the runner assigns it a container and
 * a network. The workflow passes those two values from the job context
 * (job.services.<service_id>.id and .network); nothing here is inferred from an image name,
 * from DNS, from the connection string, from a fixed IP, from a private range or from an
 * allowlist.
 *
 * Two ways a connection is accepted, in this order:
 *   1. It reports a loopback address. Nothing outside that host is reachable that way.
 *   2. It reports the address of that one container, on the network the job context named -
 *      matched by the network's own identity (.NetworkID), never by a network's name.
 *
 * A missing or invalid identity, a container whose .Id is not the one named, a network that
 * container is not attached to, more than one attachment on that network, a missing address
 * or an address that is not an address: each is its own refusal. "Could not tell" is never
 * "probably fine", and there is no fallback to a first candidate.
 */
import { execFileSync } from 'node:child_process';
import { isIP } from 'node:net';

const LOOPBACK = ['127.0.0.1', '::1'];

/**
 * What this job's database is, for the parts the workflow's service definition fixes rather
 * than the runner. The container and network are not here: the runner assigns those.
 */
export const SERVICE = Object.freeze({
  name: 'postgres',
  database: 'gap_dev',
  role: 'gap',
});

/** Why the runner's service identity cannot be used, or null when it can. */
export function serviceMetadataRefusal(meta) {
  if (!meta || typeof meta !== 'object') return 'the service identity was not passed to this step';
  if (!meta.containerId) return 'the service container id was not passed to this step';
  if (!meta.network) return 'the service network was not passed to this step';
  return null;
}

/** The runner-assigned identity, as the step received it. */
export function declaredService(env = process.env) {
  return {
    containerId: env.CATALOGUE_SERVICE_CONTAINER_ID ?? '',
    network: env.CATALOGUE_SERVICE_NETWORK ?? '',
  };
}

/**
 * One `docker inspect`, as JSON, for a reference docker knows.
 *
 * The answer must be exactly one object: `docker inspect` returns an array with one entry
 * per reference, and anything else - an empty array, several entries, a bare scalar - is not
 * an answer this check can use. Refusing here keeps a malformed reply from being read as a
 * container.
 */
function inspectOne(run, reference) {
  const raw = run('docker', ['inspect', reference], { encoding: 'utf8', timeout: 20_000 });
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length !== 1) {
    throw new Error('docker inspect did not return exactly one object');
  }
  const [entry] = parsed;
  if (entry === null || typeof entry !== 'object') {
    throw new Error('docker inspect returned something that is not an object');
  }
  return entry;
}

/**
 * The address of the container the job context named, on the network the job context named,
 * or why it could not be established. `run` is injectable so the rule is tested against
 * representative inspect output rather than against a live daemon.
 */
export function readServiceContainerAddress(meta = declaredService(), run = execFileSync) {
  const problem = serviceMetadataRefusal(meta);
  if (problem !== null) return { ok: false, reason: 'service_metadata_invalid', detail: problem };

  /* The container the runner named, and only that one. */
  let container;
  try {
    container = inspectOne(run, meta.containerId);
  } catch {
    return { ok: false, reason: 'service_container_not_readable' };
  }
  if (container.Id !== meta.containerId) {
    return { ok: false, reason: 'service_container_id_mismatch' };
  }

  /* The network's own identity. The job context may carry the network's name or its id;
     asking docker resolves either to the one id the network actually has. */
  let networkId;
  try {
    networkId = inspectOne(run, meta.network)?.Id;
  } catch {
    return { ok: false, reason: 'service_network_not_readable' };
  }
  if (!networkId) return { ok: false, reason: 'service_network_not_readable' };

  const networks = Object.values(container.NetworkSettings?.Networks ?? {});
  const attached = networks.filter((entry) => entry?.NetworkID === networkId);
  if (attached.length === 0) return { ok: false, reason: 'service_network_not_attached' };
  if (attached.length > 1) return { ok: false, reason: 'service_network_ambiguous' };

  const address = attached[0]?.IPAddress;
  if (!address) return { ok: false, reason: 'service_container_has_no_address' };
  if (isIP(address) === 0) return { ok: false, reason: 'service_address_invalid' };
  return { ok: true, address, networkId };
}

/** Loopback, or the address of this job's declared service container. Nothing else. */
export function addressRefusal(observed, container) {
  if (observed !== null && LOOPBACK.includes(observed)) return null;
  if (!container?.ok) {
    return `the declared service container could not be identified (${container?.reason ?? 'unknown'})`;
  }
  if (observed === container.address) return null;
  return `the connection reports ${observed ?? 'no address'}, which is neither loopback nor the address of this job's declared service container`;
}

/** One annotation line for a refusal, so a failure is readable without the job log. */
export function annotate(stage, code) {
  console.error(`::error title=${stage}::${code}`);
}
