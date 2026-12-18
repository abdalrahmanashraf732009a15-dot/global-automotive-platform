import pg from 'pg';
import { assetFacts, licenceFamily, type AssetFacts } from './image-registry.js';

/**
 * The database half of the image display registry (order 027, 2026-12-15).
 *
 * The seed writes one `media_assets` row per asset record in
 * `apps/web/src/data/image-display.json`; this module reads those rows back and
 * compares them with the registry, field by field. The test in
 * `src/test-image-registry.ts` and the CLI in `scripts/validate-image-registry.ts`
 * both call `compareImageRegistry`, so a mismatch fails a check and a command
 * with the same words.
 *
 * The count rule is the order's: `SELECT count(*) FROM media_assets` must equal
 * `registry.assets.length`. A catalogue import that writes file-level rows the
 * display registry does not record makes the two disagree, and that is reported
 * by name rather than hidden: the registry is the configuration, and a picture
 * nobody recorded there is a picture nobody decided about.
 */

export type RegistryRow = {
  id: string;
  byte_size: string;
  checksum: string;
  display_status: string;
  licence: string | null;
  licence_approved: boolean;
  reason: string | null;
  verified_by: string | null;
  verified_at: string | null;
};

export type ImageRegistryComparison = {
  ok: boolean;
  problems: string[];
  counts: {
    registry: number;
    database: number;
    displayed_registry: number;
    displayed_database: number;
  };
  assets: { id: string; registry: string; database: string | null }[];
};

const QUERY = `
  SELECT m.storage_key AS id,
         m.byte_size::text AS byte_size,
         m.checksum_sha256 AS checksum,
         m.display_status,
         l.license_type AS licence,
         CASE WHEN m.license_id IS NULL THEN false
              ELSE public.license_is_approved(m.license_id) END AS licence_approved,
         m.display_reason AS reason,
         m.display_verified_by::text AS verified_by,
         m.display_verified_at::text AS verified_at
  FROM media_assets m
  LEFT JOIN asset_licenses l ON l.id = m.license_id
`;

/** Compare one registry asset with its row, returning every disagreement. */
export function compareAsset(asset: AssetFacts, row: RegistryRow | undefined): string[] {
  const problems: string[] = [];
  if (!row) return [`${asset.id}: no media_assets row (the seed did not write it)`];

  if (row.display_status !== asset.display_status)
    problems.push(
      `${asset.id}: display_status is ${row.display_status} in the database and ${asset.display_status} in the registry`,
    );

  const registryFamily = asset.licence_family;
  const databaseFamily = licenceFamily(row.licence);
  if (registryFamily !== databaseFamily)
    problems.push(
      `${asset.id}: licence is ${row.licence ?? 'none'} (${databaseFamily ?? 'no family'}) in the database and ${asset.licence ?? 'none'} (${registryFamily ?? 'no family'}) in the registry`,
    );

  /* The row answers for the record's files: a file that changed, or a seed that
     measured nothing, shows up here rather than in a screenshot. */
  if (Number(row.byte_size) !== asset.byte_size)
    problems.push(
      `${asset.id}: byte_size is ${row.byte_size} in the database and ${asset.byte_size} from the files`,
    );
  if (row.checksum !== asset.checksum)
    problems.push(`${asset.id}: checksum_sha256 does not match the record's files`);

  if (asset.display_status === 'displayed') {
    if (!row.licence_approved)
      problems.push(`${asset.id}: displayed but its licence is not approved in the database`);
    if (!row.verified_by || !row.verified_at)
      problems.push(`${asset.id}: displayed with no display_verified_by or display_verified_at`);
    if (!row.reason) problems.push(`${asset.id}: displayed with no display_reason`);
    else if (registryFamily && !row.reason.toLowerCase().includes(registryFamily.toLowerCase()))
      problems.push(`${asset.id}: display_reason does not name ${registryFamily}`);
  }
  return problems;
}

export async function compareImageRegistry(
  url: string | undefined,
): Promise<ImageRegistryComparison> {
  const assets = assetFacts();
  const empty: ImageRegistryComparison = {
    ok: false,
    problems: [],
    counts: {
      registry: assets.length,
      database: 0,
      displayed_registry: assets.filter((a) => a.display_status === 'displayed').length,
      displayed_database: 0,
    },
    assets: assets.map((a) => ({ id: a.id, registry: a.display_status, database: null })),
  };
  if (!url) return { ...empty, problems: ['DATABASE_URL is not set'] };

  const client = new pg.Client({ connectionString: url });
  try {
    await client.connect();
  } catch (error) {
    return { ...empty, problems: [`cannot connect: ${(error as Error).message}`] };
  }
  try {
    const { rows } = await client.query<RegistryRow>(QUERY);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const problems: string[] = [];

    const total = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM media_assets');
    const database = total.rows[0]?.n ?? 0;
    if (database !== assets.length)
      problems.push(
        `count(*) FROM media_assets is ${database}; the registry records ${assets.length} asset(s)`,
      );

    const registryIds = new Set(assets.map((a) => a.id));
    for (const asset of assets) problems.push(...compareAsset(asset, byId.get(asset.id)));
    for (const row of rows) {
      if (!registryIds.has(row.id))
        problems.push(
          `${row.id}: a media_assets row the display registry does not record (counted in count(*))`,
        );
    }

    return {
      ok: problems.length === 0,
      problems,
      counts: {
        registry: assets.length,
        database,
        displayed_registry: assets.filter((a) => a.display_status === 'displayed').length,
        displayed_database: rows.filter((r) => r.display_status === 'displayed').length,
      },
      assets: assets.map((a) => ({
        id: a.id,
        registry: a.display_status,
        database: byId.get(a.id)?.display_status ?? null,
      })),
    };
  } finally {
    await client.end();
  }
}
