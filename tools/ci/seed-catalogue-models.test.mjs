import assert from 'node:assert/strict';
import test from 'node:test';
import { assertLoopback } from './seed-catalogue-models.mjs';

/* The fixture may only write to an isolated CI database. The rule is the connection's own
   reported address, and it runs before the first write. */

test('a loopback address passes, and a unix socket (no address) passes', () => {
  assert.doesNotThrow(() => assertLoopback('127.0.0.1'));
  assert.doesNotThrow(() => assertLoopback('::1'));
  assert.doesNotThrow(() => assertLoopback(null));
});

test('any other address is refused before anything is written', () => {
  for (const addr of ['10.0.0.5', '172.20.97.219', '203.0.113.9']) {
    assert.throws(() => assertLoopback(addr), /is not loopback: refusing to write/);
  }
});
