/**
 * Per-field resolution states for car specifications (0064 + the 0067 owner
 * dimensions criterion).
 *
 * A field is resolved by a verified value, a declared derivation, a
 * documented not-applicable, or a documented `not_published_by_source`
 * resolution after a specific official check. The last one completes spec
 * filling for that field exactly as a value does — the site must show it as
 * resolved-with-evidence, never as a missing value waiting to be invented —
 * while value coverage stays a separate count. An unpublished record whose
 * official check is not fully recorded (source, check date, evidence, kind
 * and scope) is unresolved, matching `car_spec_dimensions_resolution`.
 */

export interface FieldResolutionRecord {
  fieldCode: string;
  resolutionStatus: string;
  sourceUrl?: string | null;
  retrievedAt?: string | null;
  evidenceText?: string | null;
  officialCheckKind?: string | null;
  officialCheckScope?: string | null;
}

export type FieldResolutionClass =
  'value' | 'derived' | 'not_published_documented' | 'not_applicable' | 'unresolved';

const nonBlank = (value: string | null | undefined): boolean =>
  typeof value === 'string' && value.trim() !== '';

/** True only when the specific official check is fully recorded (0067). */
export function hasDocumentedOfficialCheck(record: FieldResolutionRecord): boolean {
  return (
    record.resolutionStatus === 'not_published_by_source' &&
    nonBlank(record.sourceUrl) &&
    nonBlank(record.retrievedAt) &&
    nonBlank(record.evidenceText) &&
    nonBlank(record.officialCheckKind) &&
    nonBlank(record.officialCheckScope)
  );
}

export function classifyFieldResolution(
  record: FieldResolutionRecord | undefined,
): FieldResolutionClass {
  if (!record) return 'unresolved';
  switch (record.resolutionStatus) {
    case 'value_verified':
      return 'value';
    case 'derived_value':
      return 'derived';
    case 'not_applicable':
      return 'not_applicable';
    case 'not_published_by_source':
      return hasDocumentedOfficialCheck(record) ? 'not_published_documented' : 'unresolved';
    default:
      // not_recorded, conflict_open and anything unknown block completeness.
      return 'unresolved';
  }
}

export const isResolvedField = (record: FieldResolutionRecord | undefined): boolean =>
  classifyFieldResolution(record) !== 'unresolved';

/** The eight dimension fields of the 0067 criterion (legacy width excluded). */
export const DIMENSION_FIELD_CODES = [
  'length_mm',
  'width_body_mm',
  'width_with_mirrors_mm',
  'height_mm',
  'wheelbase_mm',
  'front_track_mm',
  'rear_track_mm',
  'ground_clearance_mm',
] as const;

export interface DimensionsResolutionSummary {
  dimensionFields: number;
  valueFields: number;
  notPublishedFields: number;
  notApplicableFields: number;
  derivedFields: number;
  unresolvedFields: number;
  /** Every dimension field value-verified: the pool's first tier. */
  officiallyComplete: boolean;
  /** No unresolved dimension field under the 0067 criterion. */
  resolutionComplete: boolean;
}

export function summarizeDimensionsResolution(
  records: readonly FieldResolutionRecord[],
): DimensionsResolutionSummary {
  const byField = new Map<string, FieldResolutionClass>();
  for (const record of records) {
    if (!(DIMENSION_FIELD_CODES as readonly string[]).includes(record.fieldCode)) {
      continue;
    }
    const classification = classifyFieldResolution(record);
    const previous = byField.get(record.fieldCode);
    // A conflict/unresolved record beside a resolved one still blocks,
    // matching the database view; a resolved record never hides it.
    if (previous === undefined || classification === 'unresolved') {
      byField.set(record.fieldCode, classification);
    }
  }
  const classes = DIMENSION_FIELD_CODES.map((field) => byField.get(field) ?? 'unresolved');
  const count = (target: FieldResolutionClass) => classes.filter((c) => c === target).length;
  const unresolvedFields = count('unresolved');
  const valueFields = count('value');
  return {
    dimensionFields: DIMENSION_FIELD_CODES.length,
    valueFields,
    notPublishedFields: count('not_published_documented'),
    notApplicableFields: count('not_applicable'),
    derivedFields: count('derived'),
    unresolvedFields,
    officiallyComplete: valueFields === DIMENSION_FIELD_CODES.length,
    resolutionComplete: unresolvedFields === 0,
  };
}
