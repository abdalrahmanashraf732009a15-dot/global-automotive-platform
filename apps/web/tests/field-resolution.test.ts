/**
 * The 0067 dimensions criterion on the site side: a documented
 * not_published_by_source resolution completes a field, an undocumented one
 * does not, and officially-complete stays separate.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/field-resolution.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  classifyFieldResolution,
  DIMENSION_FIELD_CODES,
  summarizeDimensionsResolution,
  type FieldResolutionRecord,
} from '../src/lib/field-resolution.ts';

const documentedUnpublished = (fieldCode: string): FieldResolutionRecord => ({
  fieldCode,
  resolutionStatus: 'not_published_by_source',
  sourceUrl: 'https://example.test/official-spec',
  retrievedAt: '2026-12-31',
  evidenceText: 'dimensions table read; field absent',
  officialCheckKind: 'manufacturer_spec_sheet',
  officialCheckScope: 'EG 2024 official spec sheet, dimensions table',
});

test('documented unpublished is resolved, undocumented is not', () => {
  assert.equal(
    classifyFieldResolution(documentedUnpublished('width_with_mirrors_mm')),
    'not_published_documented',
  );
  for (const missing of [
    'sourceUrl',
    'retrievedAt',
    'evidenceText',
    'officialCheckKind',
    'officialCheckScope',
  ] as const) {
    const record = { ...documentedUnpublished('width_with_mirrors_mm') };
    record[missing] = null;
    assert.equal(classifyFieldResolution(record), 'unresolved', missing);
  }
  assert.equal(classifyFieldResolution(undefined), 'unresolved');
  assert.equal(
    classifyFieldResolution({
      fieldCode: 'length_mm',
      resolutionStatus: 'conflict_open',
    }),
    'unresolved',
  );
});

test('dimensions summary keeps officially-complete separate from resolved', () => {
  const records: FieldResolutionRecord[] = DIMENSION_FIELD_CODES.map((fieldCode) =>
    fieldCode === 'width_with_mirrors_mm'
      ? documentedUnpublished(fieldCode)
      : { fieldCode, resolutionStatus: 'value_verified' },
  );
  const summary = summarizeDimensionsResolution(records);
  assert.deepEqual(summary, {
    dimensionFields: 8,
    valueFields: 7,
    notPublishedFields: 1,
    notApplicableFields: 0,
    derivedFields: 0,
    unresolvedFields: 0,
    officiallyComplete: false,
    resolutionComplete: true,
  });

  const complete = summarizeDimensionsResolution(
    DIMENSION_FIELD_CODES.map((fieldCode) => ({
      fieldCode,
      resolutionStatus: 'value_verified',
    })),
  );
  assert.equal(complete.officiallyComplete, true);
  assert.equal(complete.resolutionComplete, true);

  // No records at all: eight unresolved, nothing invented.
  const empty = summarizeDimensionsResolution([]);
  assert.equal(empty.unresolvedFields, 8);
  assert.equal(empty.resolutionComplete, false);
});
