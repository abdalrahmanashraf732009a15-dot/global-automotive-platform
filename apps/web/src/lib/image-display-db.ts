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
 * about a picture share one read.
 *
 * It fails closed. With no database URL this process may use, or a database that
 * cannot be reached, the state is empty and every page draws its placeholder: a
 * page that cannot read the record does not show the picture anyway. Which name it
 * reads is decided in image-display-db-url.ts, so a preview reads its own database
 * and a process carrying both names reads neither. The reason is logged once so a
 * build that lost its database says so instead of quietly showing nothing.
 */
export const displayState = cache(async (): Promise<DisplayState> => {
  const decision = resolveDisplayDbUrl(process.env);
  if (!decision.ok) {
    console.warn(`image display: ${decision.reason}, so no picture is displayed`);
    return {};
  }
  const url = decision.url;
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
    const { rows } = await client.query<{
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
  } catch (error) {
    console.warn(`image display: cannot read the display state (${(error as Error).message})`);
    return {};
  } finally {
    await client.end().catch(() => undefined);
  }
});
