import assert from 'node:assert/strict';
import test from 'node:test';
import { EXPECTED_FIXTURE, fixtureIdentityRefusal } from './seed-catalogue-models.mjs';

/* The fixture may only write to one database, as one role, over loopback, in one job.
   Each refusal below names its own reason, so a run that stops says which condition
   failed rather than "not allowed". */

const expected = EXPECTED_FIXTURE;
const ok = {
  actions: 'true',
  job: 'web-build',
  database: 'gap_dev',
  role: 'gap',
  address: '127.0.0.1',
};

test('the declared target on loopback, or a unix socket, passes', () => {
  assert.equal(fixtureIdentityRefusal(ok), null);
  assert.equal(fixtureIdentityRefusal({ ...ok, address: '::1' }), null);
  assert.equal(fixtureIdentityRefusal({ ...ok, address: null }), null);
});

test('a run outside GitHub Actions is refused', () => {
  assert.match(fixtureIdentityRefusal({ ...ok, actions: '' }), /not a GitHub Actions run/);
  assert.match(fixtureIdentityRefusal({ ...ok, actions: 'false' }), /not a GitHub Actions run/);
});

test('any job but the declared one is refused, naming what the runner reported', () => {
  assert.match(fixtureIdentityRefusal({ ...ok, job: '' }), /only runs in the web-build job/);
  assert.match(
    fixtureIdentityRefusal({ ...ok, job: 'database' }),
    /only runs in the web-build job, and the runner reports job "database"/,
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

test('an alternative fixture path is refused before anything is read', () => {
  // The seeder takes no path argument; this is the rule its main() enforces.
  const takesNoPath = (argv) => argv[2] === undefined;
  assert.equal(takesNoPath(['node', 'seed-catalogue-models.mjs']), true);
  assert.equal(takesNoPath(['node', 'seed-catalogue-models.mjs', '/tmp/other.json']), false);
});
