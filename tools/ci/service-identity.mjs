/* Which PostgreSQL a CI job is allowed to write to.
 *
 * Two ways, in this order:
 *   1. The connection reports a loopback address. Nothing else is reachable that way.
 *   2. The connection reports exactly the address of the one postgres:16 service container
 *      this job registered, read from the runner's own Docker state - not from DNS, not
 *      from the connection string, not from a fixed IP, not from a private range, and
 *      with no allowlist.
 *
 * Anything else is a refusal. A job that cannot resolve its own service container is also
 * a refusal: "could not tell" is not "probably fine".
 */
import { execFileSync } from 'node:child_process';

const LOOPBACK = ['127.0.0.1', '::1'];

/**
 * The address of the single postgres:16 service container in this job, or why it could not
 * be established. Reads `docker ps` / `docker inspect`, which describe the runner's own
 * containers; nothing here comes from the caller.
 */
export function readServiceContainerAddress() {
  try {
    const ids = execFileSync(
      'docker',
      ['ps', '--filter', 'ancestor=postgres:16', '--format', '{{.ID}}'],
      {
        encoding: 'utf8',
        timeout: 20_000,
      },
    )
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (ids.length === 0) return { ok: false, reason: 'service_container_not_found' };
    if (ids.length > 1) return { ok: false, reason: 'service_container_not_unique' };
    const address = execFileSync(
      'docker',
      ['inspect', '-f', '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}', ids[0]],
      { encoding: 'utf8', timeout: 20_000 },
    )
      .trim()
      .split(/\s+/)
      .filter(Boolean)[0];
    if (!address) return { ok: false, reason: 'service_container_has_no_address' };
    return { ok: true, address };
  } catch {
    return { ok: false, reason: 'service_container_not_readable' };
  }
}

/** Loopback, or the address of this job's own service container. Nothing else. */
export function addressRefusal(observed, container) {
  if (observed !== null && LOOPBACK.includes(observed)) return null;
  if (!container.ok) return `the service container could not be identified (${container.reason})`;
  if (observed === container.address) return null;
  return `the connection reports ${observed ?? 'no address'}, which is neither loopback nor this job's service container`;
}
