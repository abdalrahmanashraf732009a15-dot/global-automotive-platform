/**
 * The eleven tables the admin review console acts on (WP12, order 042), and the
 * rule that applies to each one.
 *
 * Two kinds of row are reviewable here:
 *  - verification rows carry verification_status. They are approved only through
 *    fn_approve_verified(), because the trigger vdv_require_approval refuses any
 *    other route to 'verified' (migration 0012);
 *  - display rows (media_assets) and publish rows (vehicle_images,
 *    vehicle_3d_models, assets_3d) carry a status a reviewer moves, and each is
 *    guarded in the database (media_display_guard in 0019, license_guard in the
 *    baseline): a picture is displayed only under one of the seven licence
 *    families, and published content only under an approved licence.
 *
 * Every label expression below is a static string written in this file. A query
 * interpolates a table and column name only from this module, never from a
 * request, so the table list is the whole of the dynamic SQL surface.
 */
export const REVIEW_TABLES = [
  'asset_licenses',
  'engine_configurations',
  'vehicle_configurations',
  'dimensions',
  'vehicle_specifications',
  'vehicle_slot_options',
  'compatibility_records',
  'media_assets',
  'vehicle_images',
  'vehicle_3d_models',
  'assets_3d',
] as const;

export type ReviewTable = (typeof REVIEW_TABLES)[number];
export type ReviewKind = 'verification' | 'display' | 'publish';
export type ReviewStatusColumn = 'verification_status' | 'display_status' | 'status';

export interface ReviewTableSpec {
  table: ReviewTable;
  kind: ReviewKind;
  statusColumn: ReviewStatusColumn;
  statuses: readonly string[];
  /**
   * The status an approval sets, or null when the approval has to go through
   * fn_approve_verified() instead of a status write.
   */
  approveStatus: string | null;
  /** The status a rejection sets. */
  rejectStatus: string;
  /** The statuses that still need a reviewer: what the dashboard counts. */
  pendingStatuses: readonly string[];
  /** Human label for a queue row, a static SQL expression on the alias t. */
  labelSql: string;
  /** Column holding the licence this row needs, when it has one. */
  licenceColumn: 'license_id' | null;
}

export const VERIFICATION_STATUSES = [
  'unverified',
  'in_review',
  'verified',
  'rejected',
  'deprecated',
] as const;
export const DISPLAY_STATUSES = ['displayed', 'not_displayed'] as const;
export const PUBLISH_STATUSES = ['draft', 'in_review', 'published', 'archived'] as const;

const CONFIGURATION_LABEL = `(SELECT b.name || ' ' || m.name || ' (' || py.model_year::text || ')'
   FROM vehicle_configurations vc
   JOIN trims tr ON tr.id = vc.trim_id
   JOIN production_years py ON py.id = tr.production_year_id
   /* 0054: a production year may stand without a generation (0053), so the label is
      built from the generation when there is one and from the row's own model
      otherwise — an inner join here left the label empty, not the row missing. */
   LEFT JOIN generations g ON g.id = py.generation_id
   JOIN vehicle_models m ON m.id = COALESCE(g.model_id, py.model_id)
   JOIN brands b ON b.id = m.brand_id
  WHERE vc.id = t.vehicle_configuration_id)`;

const verification = (table: ReviewTable, labelSql: string): ReviewTableSpec => ({
  table,
  kind: 'verification',
  statusColumn: 'verification_status',
  statuses: VERIFICATION_STATUSES,
  approveStatus: null,
  rejectStatus: 'rejected',
  pendingStatuses: ['unverified', 'in_review'],
  labelSql,
  licenceColumn: null,
});

const publish = (table: ReviewTable, labelSql: string): ReviewTableSpec => ({
  table,
  kind: 'publish',
  statusColumn: 'status',
  statuses: PUBLISH_STATUSES,
  approveStatus: 'published',
  rejectStatus: 'archived',
  pendingStatuses: ['draft', 'in_review'],
  labelSql,
  licenceColumn: 'license_id',
});

export const REVIEW_TABLE_SPECS: readonly ReviewTableSpec[] = [
  verification('asset_licenses', `(t.source_name || ' · ' || t.license_type)`),
  verification('engine_configurations', `coalesce(t.name, 'engine configuration')`),
  verification('vehicle_configurations', CONFIGURATION_LABEL),
  verification('dimensions', CONFIGURATION_LABEL),
  verification(
    'vehicle_specifications',
    `(SELECT d.code FROM specification_definitions d WHERE d.id = t.definition_id)
     || ' = ' || coalesce(t.value_text, t.value_number::text)`,
  ),
  verification(
    'vehicle_slot_options',
    `(SELECT s.node_name FROM vehicle_customization_slots s WHERE s.id = t.slot_id)
     || ' · ' || (SELECT o.name FROM customization_options o WHERE o.id = t.option_id)`,
  ),
  verification(
    'compatibility_records',
    `(SELECT p.name FROM products p WHERE p.id = t.product_id)
     || ' · scope:' || CASE
          WHEN t.generation_id IS NOT NULL THEN 'generation/' || t.generation_id::text
          WHEN t.production_year_id IS NOT NULL THEN 'year/' || t.production_year_id::text
          WHEN t.trim_id IS NOT NULL THEN 'trim/' || t.trim_id::text
          WHEN t.vehicle_configuration_id IS NOT NULL
            THEN 'configuration/' || t.vehicle_configuration_id::text
          ELSE 'missing'
        END
     || ' · source:' || coalesce(t.source_url, t.source_id::text, 'none')
     || CASE WHEN t.is_reference_only THEN ' · REFERENCE-ONLY UNREVIEWED' ELSE '' END`,
  ),
  {
    table: 'media_assets',
    kind: 'display',
    statusColumn: 'display_status',
    statuses: DISPLAY_STATUSES,
    approveStatus: 'displayed',
    rejectStatus: 'not_displayed',
    pendingStatuses: ['not_displayed'],
    labelSql: `coalesce(t.alt_text, t.storage_key)`,
    licenceColumn: 'license_id',
  },
  publish(
    'vehicle_images',
    `(SELECT b.name || ' ' || m.name
        FROM production_years py
        LEFT JOIN generations g ON g.id = py.generation_id
        JOIN vehicle_models m ON m.id = COALESCE(g.model_id, py.model_id)
        JOIN brands b ON b.id = m.brand_id
       WHERE py.id = t.production_year_id) || ' · ' || t.view_type::text`,
  ),
  publish('vehicle_3d_models', `t.name || ' · v' || t.version::text`),
  publish(
    'assets_3d',
    `(SELECT m.name FROM vehicle_3d_models m WHERE m.id = t.vehicle_3d_model_id)
     || ' · ' || t.kind::text || ' LOD' || t.lod::text`,
  ),
];

const BY_TABLE = new Map<string, ReviewTableSpec>(
  REVIEW_TABLE_SPECS.map((spec) => [spec.table, spec]),
);

export function isReviewTable(value: string): value is ReviewTable {
  return BY_TABLE.has(value);
}

/** The spec for a table already validated with isReviewTable(). */
export function reviewTableSpec(table: ReviewTable): ReviewTableSpec {
  const spec = BY_TABLE.get(table);
  if (!spec) throw new Error(`no review spec for ${table}`);
  return spec;
}

/** The seven tables fn_approve_verified() accepts, in the order the queue lists them. */
export const VERIFICATION_TABLES: readonly ReviewTable[] = REVIEW_TABLE_SPECS.filter(
  (spec) => spec.kind === 'verification',
).map((spec) => spec.table);
