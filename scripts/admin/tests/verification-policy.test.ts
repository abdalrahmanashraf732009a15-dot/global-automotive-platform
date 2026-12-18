import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BOOTSTRAP_TABLES,
  SYSTEM_BOOTSTRAP_EMAIL,
  verificationAllowed,
} from '../verification-policy.js';

/**
 * Order 073 decisions 2 and 3: `verified` is a person's act, and ADR-0022's bootstrap
 * actor is bounded to `asset_licenses`. These are the four cases the gate is built on.
 */

const HUMAN = 'reviewer@vision.internal';

test('1. the bootstrap actor may not verify a catalogue model', () => {
  const verdict = verificationAllowed('vehicle_models', SYSTEM_BOOTSTRAP_EMAIL);
  assert.equal(verdict.allowed, false);
  assert.match(verdict.reason, /asset_licenses only/);
});

test('2. a person may verify a catalogue model', () => {
  const verdict = verificationAllowed('vehicle_models', HUMAN);
  assert.equal(verdict.allowed, true);
  assert.match(verdict.reason, /approved by a person/);
});

test('3. the bootstrap actor may verify an asset licence — the documented exception', () => {
  const verdict = verificationAllowed('asset_licenses', SYSTEM_BOOTSTRAP_EMAIL);
  assert.equal(verdict.allowed, true);
  assert.match(verdict.reason, /ADR-0022/);
});

test('4. the bootstrap actor may not verify anything outside its one table', () => {
  const refused = [
    'vehicle_configurations',
    'engine_configurations',
    'dimensions',
    'vehicle_specifications',
    'vehicle_slot_options',
    'compatibility_records',
    'products',
    'service_centers',
    'vehicle_models',
  ];
  for (const table of refused) {
    assert.equal(
      verificationAllowed(table, SYSTEM_BOOTSTRAP_EMAIL).allowed,
      false,
      `${table} must not accept a bootstrap approval`,
    );
  }
  assert.deepEqual([...BOOTSTRAP_TABLES], ['asset_licenses']);
});

test('a verified row with no reviewer is refused, whoever the table is', () => {
  for (const email of [null, undefined, '', '   ']) {
    assert.equal(verificationAllowed('asset_licenses', email).allowed, false);
    assert.equal(verificationAllowed('vehicle_models', email).allowed, false);
  }
});

test('the bootstrap address is matched case- and space-insensitively', () => {
  assert.equal(
    verificationAllowed('asset_licenses', ' System-Bootstrap@Vision.Internal ').allowed,
    true,
  );
  assert.equal(
    verificationAllowed('vehicle_models', 'SYSTEM-BOOTSTRAP@VISION.INTERNAL').allowed,
    false,
  );
});
