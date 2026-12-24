/**
 * The address the contact form's proxy forwards to the API.
 *
 * The API rate limits POST /contact per client. The proxy runs on the server, so
 * without this header every visitor would reach the API from the web server's address
 * and share one bucket: one person's messages would spend another person's allowance.
 *
 * `x-forwarded-for` is a header a client can write to as well, so it is not trusted as a
 * whole: only the leftmost entry (the original client, by convention) is forwarded, and
 * only when it parses as an address. `x-real-ip` wins when the platform sets it.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientAddress, isAddress } from '../src/lib/client-ip.ts';

const headers = (map) => ({ get: (name) => map[name.toLowerCase()] ?? null });

test('the leftmost forwarded address is the one forwarded', () => {
  assert.equal(
    clientAddress(headers({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' })),
    '203.0.113.9',
  );
  assert.equal(clientAddress(headers({ 'x-forwarded-for': ' 203.0.113.9 ' })), '203.0.113.9');
});

test('x-real-ip wins over x-forwarded-for', () => {
  assert.equal(
    clientAddress(headers({ 'x-real-ip': '198.51.100.4', 'x-forwarded-for': '203.0.113.9' })),
    '198.51.100.4',
  );
});

test('nothing trustworthy means no header, so the API falls back to the socket', () => {
  assert.equal(clientAddress(headers({})), null);
  assert.equal(clientAddress(headers({ 'x-forwarded-for': '' })), null);
  assert.equal(clientAddress(headers({ 'x-forwarded-for': 'not-an-address' })), null);
  assert.equal(clientAddress(headers({ 'x-real-ip': 'unknown' })), null);
  // A chain whose first entry is junk skips to the first entry that is an address.
  assert.equal(clientAddress(headers({ 'x-forwarded-for': 'junk, 203.0.113.9' })), '203.0.113.9');
});

test('an address is validated, not pattern-matched loosely', () => {
  assert.equal(isAddress('203.0.113.9'), true);
  assert.equal(isAddress('999.0.0.1'), false);
  assert.equal(isAddress('::1'), true);
  assert.equal(isAddress('2001:db8::1'), true);
  assert.equal(isAddress('example.com'), false);
  assert.equal(isAddress('203.0.113.9/24'), false);
});
