import pg from 'pg';

/**
 * The database half of the image licence audit (order 018, 2026-12-14).
 *
 * It lives beside the database package so it can use the same `pg` client the
 * migrations and tests use; `scripts/images/audit-licenses.ts` is the CLI that
 * prints and files the result.
 *
 * The query tolerates a schema before migration 0019: `display_status` and its
 * three evidence columns are reported as NULL rather than crashing, so the audit
 * can show the "before" as well as the "after".
 */

export type DbAsset = {
  id: string;
  storage_key: string;
  mime_type: string;
  status: string;
  license_type: string | null;
  has_license_id: boolean;
  display_status: string | null;
  display_reason: string | null;
  display_verified_by: string | null;
  display_verified_at: string | null;
};

export type DbInventory = {
  available: boolean;
  reason?: string;
  schema: string;
  assets: DbAsset[];
};

/** The seven licence families a picture may be displayed under, or NULL. */
export function licenceFamily(type: string | null | undefined): string | null {
  if (!type) return null;
  /* The database writes licence types in snake_case (`owner_generated`,
     `project_generated`); the registry writes them in capitals. One family. */
  const t = type.trim().toLowerCase().replace(/_/g, '-');
  if (/^cc0([-. ]?\d+(\.\d+)?)?$/.test(t)) return 'CC0';
  if (/^cc-by([-. ]?\d+(\.\d+)?)?$/.test(t)) return 'CC-BY';
  if (['pexels license', 'pexels licence', 'pexels'].includes(t)) return 'Pexels License';
  if (['unsplash license', 'unsplash licence', 'unsplash'].includes(t)) return 'Unsplash License';
  if (['owner-generated', 'owner generated'].includes(t)) return 'OWNER-GENERATED';
  if (['project-generated', 'project generated'].includes(t)) return 'PROJECT-GENERATED';
  if (['public-domain', 'public domain', 'public-domain-us-government'].includes(t))
    return 'PUBLIC-DOMAIN';
  return null;
}

export async function databaseInventory(url: string | undefined): Promise<DbInventory> {
  if (!url)
    return { available: false, reason: 'DATABASE_URL is not set', schema: 'unknown', assets: [] };
  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
  } catch (error) {
    return { available: false, reason: (error as Error).message, schema: 'unknown', assets: [] };
  }
  try {
    const column = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'media_assets' AND column_name = 'display_status'`,
    );
    const hasDisplay = (column.rows[0]?.n ?? 0) > 0;
    const { rows } = await client.query<DbAsset>(
      `SELECT m.id::text, m.storage_key, m.mime_type, m.status::text,
              l.license_type,
              (m.license_id IS NOT NULL) AS has_license_id,
              ${hasDisplay ? 'm.display_status' : 'NULL::text'} AS display_status,
              ${hasDisplay ? 'm.display_reason' : 'NULL::text'} AS display_reason,
              ${hasDisplay ? 'm.display_verified_by::text' : 'NULL::text'} AS display_verified_by,
              ${hasDisplay ? 'm.display_verified_at::text' : 'NULL::text'} AS display_verified_at
       FROM media_assets m
       LEFT JOIN asset_licenses l ON l.id = m.license_id
       ORDER BY m.storage_key`,
    );
    return { available: true, schema: hasDisplay ? '0019' : 'pre-0019', assets: rows };
  } finally {
    await client.end();
  }
}
