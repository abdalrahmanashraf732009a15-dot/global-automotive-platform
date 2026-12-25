import assert from 'node:assert/strict';
import test from 'node:test';
import { fixtureIdentityRefusal } from './seed-catalogue-models.mjs';

/* The fixture may only write to the one database, as the one role, over loopback. Each
   refusal below names its own reason, so a run that stops says which condition failed. */

const expected = { database: 'gap_dev', role: 'gap' };
const ok = { database: 'gap_dev', role: 'gap', address: '127.0.0.1' };

test('the declared target on loopback, or a unix socket, passes', () => {
  assert.equal(fixtureIdentityRefusal(ok, expected), null);
  assert.equal(fixtureIdentityRefusal({ ...ok, address: '::1' }, expected), null);
  assert.equal(fixtureIdentityRefusal({ ...ok, address: null }, expected), null);
});

test('an undeclared target is refused, not defaulted', () => {
  assert.match(
    fixtureIdentityRefusal(ok, { database: '', role: '' }),
    /no fixture identity was declared/,
  );
  assert.match(
    fixtureIdentityRefusal(ok, { database: 'gap_dev', role: '' }),
    /no fixture identity was declared/,
  );
});

test('a different database is refused and names both', () => {
  assert.match(
    fixtureIdentityRefusal({ ...ok, database: 'production' }, expected),
    /database "production", not the fixture database "gap_dev"/,
  );
});

test('a different role is refused and names both', () => {
  assert.match(
    fixtureIdentityRefusal({ ...ok, role: 'postgres' }, expected),
    /role "postgres", not the fixture role "gap"/,
  );
});

test('a non-loopback address is refused and names it', () => {
  for (const address of ['10.0.0.5', '172.20.97.219', '203.0.113.9']) {
    assert.match(
      fixtureIdentityRefusal({ ...ok, address }, expected),
      new RegExp(`server ${address.replace(/\./g, '\\.')}, which is not loopback`),
    );
  }
});
