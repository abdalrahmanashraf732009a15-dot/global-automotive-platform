import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attemptFor,
  contentFingerprint,
  isClientId,
  newClientId,
} from '../src/lib/client-attempt.ts';

const ID_A = '11111111-1111-4111-8111-111111111111';
const ID_B = '22222222-2222-4222-8222-222222222222';

test('a retry of the same content reuses the clientId', () => {
  const fp = contentFingerprint(['بوست', null, null]);
  const first = attemptFor(null, fp, () => ID_A);
  const retry = attemptFor(first, fp, () => ID_B);
  assert.equal(first.clientId, ID_A);
  assert.equal(retry.clientId, ID_A);
});

test('editing the content renews the clientId', () => {
  const first = attemptFor(null, contentFingerprint(['بوست', null, null]), () => ID_A);
  const edited = attemptFor(first, contentFingerprint(['بوست معدّل', null, null]), () => ID_B);
  assert.equal(edited.clientId, ID_B);
});

test('a cleared attempt (after success) mints fresh for the same content', () => {
  const fp = contentFingerprint(['c1', null, null, null, false]);
  assert.equal(attemptFor(null, fp, () => ID_B).clientId, ID_B);
});

test('a malformed stored clientId is never reused', () => {
  const fp = contentFingerprint(['بوست']);
  const attempt = attemptFor({ clientId: 'not-a-uuid', fingerprint: fp }, fp, () => ID_A);
  assert.equal(attempt.clientId, ID_A);
});

test('newClientId mints UUIDs and isClientId recognises them', () => {
  const id = newClientId();
  assert.equal(isClientId(id), true);
  assert.equal(isClientId('nope'), false);
  assert.equal(isClientId(undefined), false);
});
