import assert from 'node:assert/strict';
import { test } from 'node:test';
import { whatsappNumber } from '../src/lib/phone.ts';

test('Egyptian local WhatsApp numbers become international', () => {
  assert.equal(whatsappNumber('01012345678'), '201012345678');
  assert.equal(whatsappNumber('1012345678'), '201012345678');
  assert.equal(whatsappNumber('+20 101 234 5678'), '201012345678');
  assert.equal(whatsappNumber('00201012345678'), '201012345678');
  assert.equal(whatsappNumber('٠١٠١٢٣٤٥٦٧٨'), '201012345678');
  assert.equal(whatsappNumber('+44 20 7946 0958'), '442079460958');
});
