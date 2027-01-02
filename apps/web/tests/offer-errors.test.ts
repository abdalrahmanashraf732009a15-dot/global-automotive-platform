import assert from 'node:assert/strict';
import test from 'node:test';
import { offerErrorKey, offerRefusalDetails } from '../src/lib/offer-errors.ts';

test('a plain refusal carries its reason in code/message, not details', () => {
  const refusal = offerRefusalDetails({
    statusCode: 400,
    code: 'BAD_REQUEST',
    message: 'fitment year range is reversed',
  });
  assert.equal(refusal.incomplete, false);
  assert.equal(offerErrorKey(refusal.reasons[0]), 'yearRange');
});

test('incomplete-offer details stay marked incomplete', () => {
  const refusal = offerRefusalDetails({
    statusCode: 400,
    code: 'INCOMPLETE_OFFER',
    message: 'Bad Request Exception',
    details: ['at least 3 photos are required'],
  });
  assert.equal(refusal.incomplete, true);
  assert.deepEqual(refusal.reasons, ['at least 3 photos are required']);
});

test('a 401 keeps the sign-in message instead of a data complaint', () => {
  assert.deepEqual(
    offerRefusalDetails({ statusCode: 401, code: 'UNAUTHORIZED', message: 'Unauthorized' }),
    { reasons: [], incomplete: false },
  );
});

test('penalised and unapproved dealers get their own reason', () => {
  assert.equal(offerErrorKey('SELLER_PENALIZED'), 'sellerPenalized');
  assert.equal(offerErrorKey('dealer is not approved'), 'dealerNotApproved');
});
