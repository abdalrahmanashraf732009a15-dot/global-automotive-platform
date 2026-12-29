import pg from 'pg';
import type { CarsGateFacts, CarsImageRow } from './cars-gate';
import { resolveDisplayDbUrl } from './image-display-db-url';

/**
 * What the database says about one catalogue picture, for the `/cars/*` gate.
 *
 * One connection, one statement: the picture's own display record and every
 * `vehicle_images` row that places the file on a car. Both are read together because
 * either can refuse the file, and reading them in one round trip keeps a picture
 * request to a single query.
 *
 * The file is looked up by the two keys the schema holds for it. The import wrote the
 * per-file asset row as `/cars/<file>` (`import-cars-pass.mjs`: the storage key is the
 * public path), and the row that answers for display is keyed by the record id the map
 * gives the file (`cars-pass-images`, `cars-pass-images-project-renders`, …). A file
 * with neither is unrecorded, which the gate refuses.
 *
 * Which database it reads is `image-display-db-url.ts`'s decision, the same one the
 * pages use, so a preview reads its own database and a process carrying both names
 * reads neither. A read that fails returns `imageRows: null`, which the gate treats as
 * a no: a file whose record cannot be checked is not served.
 */
export async function readCarsGateFacts(
  recordId: string | null,
  file: string,
): Promise<CarsGateFacts> {
  const decision = resolveDisplayDbUrl(process.env);
  if (!decision.ok) {
    console.warn(`cars gate: ${decision.reason}, so no picture is served`);
    return { recordId, record: null, imageRows: null };
  }
  const client = new pg.Client({ connectionString: decision.url });
  try {
    await client.connect();
    const { rows } = await client.query<{
      record: {
        display_status: string;
        licence: string | null;
        reason: string | null;
        verified_by: string | null;
        verified_at: string | null;
      } | null;
      image_rows: CarsImageRow[];
    }>(
      `SELECT
         (SELECT json_build_object(
                   'display_status', m.display_status,
                   'licence', l.license_type,
                   'reason', m.display_reason,
                   'verified_by', m.display_verified_by::text,
                   'verified_at', m.display_verified_at::text)
            FROM media_assets m
            LEFT JOIN asset_licenses l ON l.id = m.license_id
           WHERE m.storage_key = $1
           LIMIT 1) AS record,
         COALESCE((
           SELECT json_agg(json_build_object('status', i.status,
                                             'display_status', i.display_status))
             FROM vehicle_images i
             JOIN media_assets m ON m.id = i.media_asset_id
            WHERE m.storage_key = ANY($2::text[])
         ), '[]'::json) AS image_rows`,
      [recordId ?? '', [`/cars/${file}`, file]],
    );
    return {
      recordId,
      record: rows[0]?.record ?? null,
      imageRows: rows[0]?.image_rows ?? [],
    };
  } catch (error) {
    console.warn(`cars gate: cannot read the picture's record (${(error as Error).message})`);
    return { recordId, record: null, imageRows: null };
  } finally {
    await client.end().catch(() => undefined);
  }
}
