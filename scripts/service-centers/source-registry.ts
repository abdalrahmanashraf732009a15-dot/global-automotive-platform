import { CENTER_SOURCES, LEGACY_SOURCES } from './centers.js';
import { ensureSource, type DbClient } from '../parts/provenance.js';

/** Extend service-only source registration without changing the shared parts source list. */
export async function ensureCenterSource(
  client: DbClient,
  key: string,
  fetchedAt: string,
): Promise<string> {
  const source = CENTER_SOURCES[key];
  if (!source) throw new Error(`unknown service-center source ${key}`);
  if (LEGACY_SOURCES[key]) return ensureSource(client, key);

  const existing = await client.query<{ id: string }>(
    'SELECT id FROM data_sources WHERE url = $1',
    [source.url],
  );
  if (existing.rows[0]) return existing.rows[0].id;

  // Record factual citations, not a claim of permission to reuse images, logos or page content.
  const licence = await client.query<{ id: string }>(
    `INSERT INTO asset_licenses
       (license_type, source_url, source_name, commercial_use_allowed, modification_allowed,
        attribution_required, attribution_text, redistribution_allowed, notes)
     VALUES ('proprietary-source', $1, $2, false, false, true, $3, false, $4)
     RETURNING id`,
    [
      source.url,
      source.title,
      `Source: ${source.title}`,
      'Factual contact/location citation only; no redistribution permission asserted.',
    ],
  );
  const licenceId = licence.rows[0]?.id;
  if (!licenceId) throw new Error(`could not register service-center source licence ${key}`);
  const registered = await client.query<{ id: string }>(
    `INSERT INTO data_sources (name, url, license_id, retrieved_at, notes)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (url) DO UPDATE SET notes = EXCLUDED.notes
     RETURNING id`,
    [
      source.title,
      source.url,
      licenceId,
      fetchedAt,
      `Service-center contact/location citation (${source.type}).`,
    ],
  );
  const id = registered.rows[0]?.id;
  if (!id) throw new Error(`could not register service-center source ${key}`);
  return id;
}
