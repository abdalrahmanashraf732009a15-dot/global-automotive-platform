import assert from 'node:assert/strict';
import { test } from 'node:test';

import { A11Y_PART, refusal, seedA11yPart } from '../parts-fixture.js';

const NONCE = 'run4f2c9a1b';
const OPTED_IN = { A11Y_PARTS_FIXTURE: '1', A11Y_RUN_NONCE: NONCE } as NodeJS.ProcessEnv;
const NOTHING = {} as NodeJS.ProcessEnv;

/** A database that records every statement it is asked to run. */
function recorder() {
  const queries: string[] = [];
  return {
    queries,
    async query(sql: string) {
      queries.push(sql);
      return [];
    },
  };
}

test('a run that did not opt in is refused, and writes nothing', async () => {
  const db = recorder();
  await assert.rejects(
    seedA11yPart(db, 'postgresql://u@localhost:5432/gap_dev', NOTHING),
    /A11Y_PARTS_FIXTURE/,
  );
  assert.deepEqual(db.queries, []);
});

test('a database that is not on this machine is refused, and writes nothing', async () => {
  const db = recorder();
  await assert.rejects(
    seedA11yPart(db, 'postgresql://u@db.example.com:5432/gap_dev', OPTED_IN),
    /not a database this run created/,
  );
  assert.deepEqual(db.queries, []);
});

test('a gap_ database on loopback that this run did not create is refused, and writes nothing', async () => {
  // The hole in the first version of this guard: a permanent local database named
  // gap_dev matches loopback and the gap_ prefix. Without the run's own nonce it is
  // not this run's database, and nothing is written.
  const db = recorder();
  await assert.rejects(
    seedA11yPart(db, 'postgresql://u@localhost:5432/gap_dev', OPTED_IN),
    /not this run's database/,
  );
  assert.deepEqual(db.queries, []);
});

test('a database named for a different run is refused, and writes nothing', async () => {
  const db = recorder();
  await assert.rejects(
    seedA11yPart(db, 'postgresql://u@localhost:5432/gap_a11y_someoneelse', OPTED_IN),
    /not this run's database/,
  );
  assert.deepEqual(db.queries, []);
});

test('a run with no nonce of its own is refused, and writes nothing', async () => {
  const db = recorder();
  await assert.rejects(
    seedA11yPart(db, 'postgresql://u@localhost:5432/gap_a11y_x', {
      A11Y_PARTS_FIXTURE: '1',
    } as NodeJS.ProcessEnv),
    /A11Y_RUN_NONCE/,
  );
  assert.deepEqual(db.queries, []);
});

test('the guard reads only the environment it is given', () => {
  assert.equal(refusal(`postgresql://u@127.0.0.1:5432/gap_a11y_${NONCE}`, OPTED_IN), null);
  assert.match(
    refusal(`postgresql://u@127.0.0.1:5432/gap_a11y_${NONCE}`, NOTHING) ?? '',
    /A11Y_PARTS_FIXTURE/,
  );
});

test('the fixture says what it is in the two places a page shows', () => {
  assert.match(A11Y_PART.name, /test/i);
  assert.match(A11Y_PART.slug, /a11y-fixture/);
});
