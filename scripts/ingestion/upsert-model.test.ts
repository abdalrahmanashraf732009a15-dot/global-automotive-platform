import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickExistingModel } from './ingest-nhtsa.js';

/**
 * The refusal in the ingestion path's model upsert (import fix §6).
 *
 * `upsertModel` inserts `ON CONFLICT DO NOTHING` and then reads the row back inside the
 * brand. If the read comes back empty the insert conflicted on something the read does
 * not cover — `uq_model_name` with a different slug is the realistic one — and returning
 * undefined there would crash on `.id` or, worse, attach a car to another brand's model.
 * The database half of this change (insert, reuse, two brands one slug) needs PostgreSQL
 * and lives in packages/db/tests/ingest-model-identity.test.mjs.
 *
 * Scope, stated so the coverage is not read as more than it is: this file tests the
 * helper's refusal in isolation. It is NOT an end-to-end collision test — it does not
 * make two writers race for the same row on a database, and the branch has no such test
 * for the ingestion path.
 */

test('an empty read-back throws and names the model and the brand', () => {
  assert.throws(
    () => pickExistingModel([], 'duster', 'brand-1'),
    /vehicle_models: conflict for duster under brand brand-1 with no matching row/,
  );
});

test('a row that was read back is returned as its id', () => {
  assert.equal(pickExistingModel([{ id: 'row-1' }], 'duster', 'brand-1'), 'row-1');
});
