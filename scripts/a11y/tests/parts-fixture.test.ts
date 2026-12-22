import assert from 'node:assert/strict';
import { test } from 'node:test';

import { A11Y_PART, refusal, seedA11yPart } from '../parts-fixture.js';

const NONCE = 'run4f2c9a1b';
const OPTED_IN = { A11Y_PARTS_FIXTURE: '1', A11Y_RUN_NONCE: NONCE } as NodeJS.ProcessEnv;
const NOTHING = {} as NodeJS.ProcessEnv;
const OWN_DB = `postgresql://u@127.0.0.1:5432/gap_a11y_${NONCE}`;

/** A database that answers the marker read and records every other statement. */
function recorder(marker: string | null) {
  const writes: string[] = [];
  return {
    writes,
    async query(sql: string) {
      if (/SELECT nonce FROM a11y_job_marker/i.test(sql)) {
        return { rows: marker === null ? [] : [{ nonce: marker }] };
      }
      writes.push(sql.trim().split('\n')[0]!.slice(0, 50));
      return { rows: [] };
    },
  };
}

test('a run that did not opt in is refused, and writes nothing', async () => {
  const db = recorder(NONCE);
  await assert.rejects(seedA11yPart(db, OWN_DB, NOTHING), /A11Y_PARTS_FIXTURE/);
  assert.deepEqual(db.writes, []);
});

test('a database that is not on this machine is refused, and writes nothing', async () => {
  const db = recorder(NONCE);
  await assert.rejects(
    seedA11yPart(db, `postgresql://u@db.example.com:5432/gap_a11y_${NONCE}`, OPTED_IN),
    /not a database this run created/,
  );
  assert.deepEqual(db.writes, []);
});

test('a gap_ database that this run did not create is refused, and writes nothing', async () => {
  const db = recorder(NONCE);
  await assert.rejects(
    seedA11yPart(db, 'postgresql://u@127.0.0.1:5432/gap_dev', OPTED_IN),
    /not this run's database/,
  );
  assert.deepEqual(db.writes, []);
});

test('a database named for another run is refused, and writes nothing', async () => {
  const db = recorder(NONCE);
  await assert.rejects(
    seedA11yPart(db, 'postgresql://u@127.0.0.1:5432/gap_a11y_someoneelse', OPTED_IN),
    /not this run's database/,
  );
  assert.deepEqual(db.writes, []);
});

test('the right name with no marker is refused, and writes nothing', async () => {
  const db = recorder(null);
  await assert.rejects(seedA11yPart(db, OWN_DB, OPTED_IN), /marker is "absent"/);
  assert.deepEqual(db.writes, []);
});

test('a marker from a different run is refused, and writes nothing', async () => {
  const db = recorder('anotherrun01');
  await assert.rejects(seedA11yPart(db, OWN_DB, OPTED_IN), /not this run's nonce/);
  assert.deepEqual(db.writes, []);
});

test('the guard reads only the environment it is given', () => {
  assert.equal(refusal(OWN_DB, OPTED_IN), null);
  assert.match(refusal(OWN_DB, NOTHING) ?? '', /A11Y_PARTS_FIXTURE/);
  assert.match(
    refusal(OWN_DB, { A11Y_PARTS_FIXTURE: '1' } as NodeJS.ProcessEnv) ?? '',
    /A11Y_RUN_NONCE/,
  );
});

test('the fixture says what it is in the two places a page shows', () => {
  assert.match(A11Y_PART.name, /test/i);
  assert.match(A11Y_PART.slug, /a11y-fixture/);
});
