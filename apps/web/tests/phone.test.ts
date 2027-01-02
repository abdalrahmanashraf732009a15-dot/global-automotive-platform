import assert from 'node:assert/strict';
import { test } from 'node:test';
import { telHref, whatsappHref, whatsappNumber } from '../src/lib/phone.ts';

test('Egyptian local WhatsApp numbers become international', () => {
  assert.equal(whatsappNumber('01012345678'), '201012345678');
  assert.equal(whatsappNumber('1012345678'), '201012345678');
  assert.equal(whatsappNumber('+20 101 234 5678'), '201012345678');
  assert.equal(whatsappNumber('00201012345678'), '201012345678');
  assert.equal(whatsappNumber('٠١٠١٢٣٤٥٦٧٨'), '201012345678');
  assert.equal(whatsappNumber('+44 20 7946 0958'), '442079460958');
});

test('only a diallable shape becomes a tel: href', () => {
  assert.equal(telHref('01012345678'), 'tel:+201012345678');
  assert.equal(telHref('0101 234 5678'), 'tel:+201012345678');
  assert.equal(telHref('+20 101 234 5678'), 'tel:+201012345678');
  assert.equal(telHref('00201012345678'), 'tel:+201012345678');
  assert.equal(telHref('٠١٠١٢٣٤٥٦٧٨'), 'tel:+201012345678');
  /* Egyptian landline, local and international. */
  assert.equal(telHref('0223838204'), 'tel:+20223838204');
  assert.equal(telHref('+20233838204'), 'tel:+20233838204');
  assert.equal(telHref('+44 20 7946 0958'), 'tel:+442079460958');
  /* No shape, no link: the page shows these as plain text. */
  for (const junk of [
    'اتصل بنا',
    '0100 123',
    '12345',
    '+2020235393061',
    '01012345678 داخلي 5',
    'call 01012345678',
    '',
    null,
    undefined,
  ]) {
    assert.equal(telHref(junk), null, String(junk));
  }
});

test('only a reachable mobile becomes a wa.me href; the rest is hidden', () => {
  assert.equal(whatsappHref('01012345678'), 'https://wa.me/201012345678');
  assert.equal(whatsappHref('+20 101 234 5678'), 'https://wa.me/201012345678');
  assert.equal(
    whatsappHref('01012345678', 'بوجيهات NGK'),
    `https://wa.me/201012345678?text=${encodeURIComponent('بوجيهات NGK')}`,
  );
  assert.equal(whatsappHref('+44 20 7946 0958'), 'https://wa.me/442079460958');
  for (const junk of [
    'اتصل واتساب',
    '0100',
    /* A landline has no WhatsApp. */
    '0223838204',
    '+20233838204',
    '+2020235393061',
    '',
    null,
    undefined,
  ]) {
    assert.equal(whatsappHref(junk), null, String(junk));
  }
});
