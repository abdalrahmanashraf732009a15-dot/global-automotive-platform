import pg from 'pg';
import { cache } from 'react';
import type { DisplayState } from './image-display';
import { resolveDisplayDbUrl } from './image-display-db-url';

/**
 * The display state of every picture, read from the database (order 027).
 *
 * The database is the source of truth for what a page may show: `media_assets`
 * carries `display_status`, the licence behind it, who verified it and when, and
 * why. `apps/web/src/data/image-display.json` is the configuration the seed
 * writes those rows from, and `pnpm validate:image-registry` fails when the two
 * disagree — the page never reads the JSON.
 *
 * `cache()` keeps it to one query per request, so the eight places that ask
 * about a picture share one read. Across requests the read goes through one
 * shared pool with short connect/query deadlines, and a successful answer is
 * reused for a few seconds: a slow or unreachable database must answer `{}`
 * quickly (fail closed, placeholders drawn) instead of holding every page
 * open on a fresh connection. A failure is reused only very briefly, so a
 * database that comes back is picked up again almost immediately.
 *
 * It fails closed. With no database URL this process may use, or a database that
 * cannot be reached, the state is empty and every page draws its placeholder: a
 * page that cannot read the record does not show the picture anyway. Which name it
 * reads is decided in image-display-db-url.ts, so a preview reads its own database
 * and a process carrying both names reads neither. The reason is logged once so a
 * build that lost its database says so instead of quietly showing nothing.
 */

const CONNECT_TIMEOUT_MS = 1_500;
const QUERY_TIMEOUT_MS = 2_000;
/** Hard ceiling for the whole read, whatever the driver is waiting on. */
const READ_TIMEOUT_MS = 2_500;
const CACHE_TTL_MS = 15_000;
const FAILURE_TTL_MS = 5_000;

interface Shared {
  pool: pg.Pool | null;
  poolUrl: string | null;
  cached: { url: string; at: number; state: DisplayState; ok: boolean } | null;
  inFlight: { url: string; promise: Promise<DisplayState> } | null;
  warned: string | null;
}

/* On globalThis so a dev-server module reload reuses the same pool instead
   of leaking a new one per reload. */
const shared: Shared = ((
  globalThis as { __visionImageDisplayDb?: Shared }
).__visionImageDisplayDb ??= {
  pool: null,
  poolUrl: null,
  cached: null,
  inFlight: null,
  warned: null,
});

function warnOnce(reason: string): void {
  if (shared.warned === reason) return;
  shared.warned = reason;
  console.warn(`image display: ${reason}, so no picture is displayed`);
}

function poolFor(url: string): pg.Pool {
  if (shared.pool && shared.poolUrl === url) return shared.pool;
  if (shared.pool) void shared.pool.end().catch(() => undefined);
  const pool = new pg.Pool({
    connectionString: url,
    max: 2,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    query_timeout: QUERY_TIMEOUT_MS,
    statement_timeout: QUERY_TIMEOUT_MS,
    idleTimeoutMillis: 30_000,
    allowExitOnIdle: true,
  });
  /* An idle client's error must not take the process down; the next read
     simply fails closed and retries after the failure TTL. */
  pool.on('error', (error) => warnOnce(`cannot read the display state (${error.message})`));
  shared.pool = pool;
  shared.poolUrl = url;
  return pool;
}

async function readState(url: string): Promise<DisplayState> {
  const query = poolFor(url).query<{
    id: string;
    display_status: string;
    licence: string | null;
    reason: string | null;
    verified_by: string | null;
    verified_at: string | null;
  }>(
    `SELECT m.storage_key AS id,
            m.display_status,
            l.license_type AS licence,
            m.display_reason AS reason,
            m.display_verified_by::text AS verified_by,
            m.display_verified_at::text AS verified_at
       FROM media_assets m
       LEFT JOIN asset_licenses l ON l.id = m.license_id`,
  );
  /* The race is the page's deadline; the driver's own timeouts above are
     what actually release the client afterwards. The losing query keeps a
     catch attached so its late failure is never unhandled. */
  query.catch(() => undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`timed out after ${READ_TIMEOUT_MS}ms`)),
      READ_TIMEOUT_MS,
    );
  });
  try {
    const { rows } = await Promise.race([query, deadline]);
    const state: DisplayState = {};
    for (const row of rows) {
      state[row.id] = {
        display_status: row.display_status,
        licence: row.licence,
        reason: row.reason,
        verified_by: row.verified_by,
        verified_at: row.verified_at,
      };
    }
    return state;
  } finally {
    clearTimeout(timer);
  }
}

export const displayState = cache(async (): Promise<DisplayState> => {
  const decision = resolveDisplayDbUrl(process.env);
  if (!decision.ok) {
    warnOnce(decision.reason);
    return {};
  }
  const url = decision.url;
  const now = Date.now();
  const cached = shared.cached;
  if (cached && cached.url === url && now - cached.at < (cached.ok ? CACHE_TTL_MS : FAILURE_TTL_MS))
    return cached.state;
  if (shared.inFlight && shared.inFlight.url === url) return shared.inFlight.promise;

  const promise = (async (): Promise<DisplayState> => {
    try {
      const state = await readState(url);
      shared.cached = { url, at: Date.now(), state, ok: true };
      shared.warned = null;
      return state;
    } catch (error) {
      warnOnce(`cannot read the display state (${(error as Error).message})`);
      const state: DisplayState = {};
      shared.cached = { url, at: Date.now(), state, ok: false };
      return state;
    }
  })();
  shared.inFlight = { url, promise };
  void promise.finally(() => {
    if (shared.inFlight?.promise === promise) shared.inFlight = null;
  });
  return promise;
});
