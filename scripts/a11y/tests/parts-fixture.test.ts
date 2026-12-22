import assert from 'node:assert/strict';
import { test } from 'node:test';

import { A11Y_PART, refusal, seedA11yPart } from '../parts-fixture.js';

const OPTED_IN = { A11Y_PARTS_FIXTURE: '1' } as NodeJS.ProcessEnv;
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
    /not a local scratch database/,
  );
  assert.deepEqual(db.queries, []);
});

test('a database that is not a gap_ scratch database is refused, and writes nothing', async () => {
  const db = recorder();
  await assert.rejects(
    seedA11yPart(db, 'postgresql://u@localhost:5432/global_automotive', OPTED_IN),
    /not a gap_ scratch database/,
  );
  assert.deepEqual(db.queries, []);
});

test('the guard reads only the environment it is given', () => {
  assert.equal(refusal('postgresql://u@127.0.0.1:5432/gap_a11y', OPTED_IN), null);
  assert.match(
    refusal('postgresql://u@127.0.0.1:5432/gap_a11y', NOTHING) ?? '',
    /A11Y_PARTS_FIXTURE/,
  );
});

test('the fixture says what it is in the two places a page shows', () => {
  assert.match(A11Y_PART.name, /test/i);
  assert.match(A11Y_PART.slug, /a11y-fixture/);
});
