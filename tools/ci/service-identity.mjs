/* Which PostgreSQL a CI job is allowed to write to, and how that is established.
 *
 * The job's service is declared in the workflow, and the workflow passes that declaration
 * to the step. Nothing here is inferred from the image name alone, from DNS, from the
 * connection string, from a fixed IP, from a private range or from an allowlist.
 *
 * Two ways a connection is accepted, in this order:
 *   1. It reports a loopback address. Nothing outside that host is reachable that way.
 *   2. It reports exactly the address of the one container running the declared service
 *      image, on the one network that container is attached to - read from the runner's
 *      Docker state for the container the declared image and published port select.
 *
 * Missing metadata, more than one candidate container, more than one network address, or
 * an address that matches neither is a refusal. "Could not tell" is not "probably fine".
 */
import { execFileSync } from 'node:child_process';

const LOOPBACK = ['127.0.0.1', '::1'];

/** What the workflow declares for this job's database service. */
export const SERVICE = Object.freeze({
  name: 'postgres',
  image: 'postgres:16',
  port: '5432',
  database: 'gap_dev',
  role: 'gap',
});

/** Why the declared service metadata cannot be used, or null when it can. */
export function serviceMetadataRefusal(meta) {
  if (!meta || typeof meta !== 'object')
    return 'the service declaration was not passed to this step';
  if (!meta.name) return 'the service name was not passed to this step';
  if (!meta.image) return 'the service image was not passed to this step';
  if (!meta.port) return 'the service port was not passed to this step';
  if (meta.name !== SERVICE.name)
    return `the step declares service "${meta.name}", not "${SERVICE.name}"`;
  if (meta.image !== SERVICE.image)
    return `the step declares image "${meta.image}", not "${SERVICE.image}"`;
  if (meta.port !== SERVICE.port)
    return `the step declares port "${meta.port}", not "${SERVICE.port}"`;
  return null;
}

/** The workflow's declaration, as the step received it. */
export function declaredService(env = process.env) {
  return {
    name: env.CATALOGUE_SERVICE_NAME ?? '',
    image: env.CATALOGUE_SERVICE_IMAGE ?? '',
    port: env.CATALOGUE_SERVICE_PORT ?? '',
  };
}

/**
 * The address of the container the declared service selects, on the one network it is
 * attached to, or why it could not be established.
 */
export function readServiceContainerAddress(meta = declaredService()) {
  const problem = serviceMetadataRefusal(meta);
  if (problem !== null) return { ok: false, reason: 'service_metadata_invalid', detail: problem };
  try {
    const ids = execFileSync(
      'docker',
      [
        'ps',
        '--filter',
        `ancestor=${meta.image}`,
        '--filter',
        `publish=${meta.port}`,
        '--format',
        '{{.ID}}',
      ],
      { encoding: 'utf8', timeout: 20_000 },
    )
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (ids.length === 0) return { ok: false, reason: 'service_container_not_found' };
    if (ids.length > 1) return { ok: false, reason: 'service_container_not_unique' };

    const networks = execFileSync(
      'docker',
      [
        'inspect',
        '-f',
        '{{range $name, $net := .NetworkSettings.Networks}}{{$name}}={{$net.IPAddress}} {{end}}',
        ids[0],
      ],
      { encoding: 'utf8', timeout: 20_000 },
    )
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((pair) => pair.split('='))
      .filter(([, address]) => Boolean(address));

    if (networks.length === 0) return { ok: false, reason: 'service_container_has_no_address' };
    if (networks.length > 1) return { ok: false, reason: 'service_container_on_several_networks' };
    const [network, address] = networks[0];
    return { ok: true, address, network };
  } catch {
    return { ok: false, reason: 'service_container_not_readable' };
  }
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
