import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeLookupRefusal } from './model-lookup.js';

/**
 * The refusal in the ingestion path's model upsert (import fix §6).
 *
 * `upsertModel` inserts `ON CONFLICT DO NOTHING` and then reads the brand's rows back.
 * If the insert conflicted and no row in that brand carries the name, the lookup is a
 * miss; if more than one row carries it, the lookup is ambiguous. Both are a refusal:
 * returning whichever row came back would attach a car to the wrong model. The
 * database half of this — insert, reuse, two brands one slug, miss and ambiguity on a
 * migrated schema — lives in packages/db/tests/model-brand-lookup.test.ts.
 *
 * Scope, stated so the coverage is not read as more than it is: this file tests the
 * sentences a refusal carries, in isolation.
 */

test('a miss throws and names the model and the brand', () => {
  assert.throws(
    () => {
      throw new Error(
        describeLookupRefusal({ kind: 'miss', brandId: 'brand-1', normalizedName: 'duster' }),
      );
    },
    /no row named "duster" under brand brand-1: refused, nothing created/,
  );
});

test('an ambiguity throws and names every candidate', () => {
  assert.throws(
    () => {
      throw new Error(
        describeLookupRefusal({
          kind: 'ambiguous',
          brandId: 'brand-1',
          normalizedName: 'duster',
          candidateIds: ['row-1', 'row-2'],
        }),
      );
    },
    /ambiguous under brand brand-1 \(row-1, row-2\): refused, nothing linked/,
  );
});
