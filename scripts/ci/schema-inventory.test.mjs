import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// The migration register (docs/migrations-numbering.md) is the index of the
// schema chain. These tests keep the register, the files on disk, and the
// up/down contract in agreement, so a schema change cannot land with the
// register silently describing a different chain. They read files only:
// applying the chain is the database gate's job, not this one's.

const migrationsDir = new URL('../../packages/db/migrations/', import.meta.url);
const register = readFileSync(
  new URL('../../docs/migrations-numbering.md', import.meta.url),
  'utf8',
);
const files = readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const registerRows = new Map(
  [...register.matchAll(/^\| (\d{4})\s+\|[^|]*\|[^|]*\|([^|]*)\|/gm)].map((m) => [
    m[1],
    m[2].trim(),
  ]),
);

test('every migration file has a register row, and no number is reused', () => {
  const byNumber = new Map();
  for (const file of files) {
    const number = file.slice(0, 4);
    assert.match(file, /^\d{4}_[a-z0-9_.]+\.sql$/, `unexpected migration filename: ${file}`);
    assert.ok(registerRows.has(number), `${file} has no row in docs/migrations-numbering.md`);
    byNumber.set(number, [...(byNumber.get(number) ?? []), file]);
  }
  // 0009 is the one documented historical duplicate; a second one is drift.
  for (const [number, group] of byNumber) {
    if (number === '0009') assert.equal(group.length, 2, 'the 0009 exception is exactly two files');
    else assert.equal(group.length, 1, `migration number ${number} is used by ${group.join(', ')}`);
  }
});

test('a register row that names a file names a file that exists, and vice versa', () => {
  for (const [number, state] of registerRows) {
    const named = [...state.matchAll(/`(\d{4}_[a-z0-9_.]+\.sql)`/g)].map((m) => m[1]);
    for (const file of named) {
      assert.ok(file.startsWith(number), `register row ${number} names ${file}`);
      // A held number may name the file that exists on other work (0043);
      // anything else naming a missing file is a stale register.
      if (!files.includes(file)) {
        assert.match(
          state,
          /held|not on `main`|not on this branch/,
          `register row ${number} names missing file ${file} without saying it is held elsewhere: ${state}`,
        );
      }
    }
    const onDisk = files.filter((f) => f.startsWith(number));
    if (onDisk.length > 0) {
      assert.match(
        state,
        /in use/,
        `register row ${number} has file(s) ${onDisk.join(', ')} but does not say "in use": ${state}`,
      );
    }
  }
});

test('every missing number in the chain is a documented reservation, not a hole', () => {
  const present = new Set(files.map((f) => f.slice(0, 4)));
  const highest = Math.max(...[...present].map(Number));
  for (let n = 1; n <= highest; n += 1) {
    const number = String(n).padStart(4, '0');
    if (present.has(number)) continue;
    assert.ok(
      registerRows.has(number),
      `migration ${number} has no file and no register row explaining the gap`,
    );
    assert.match(
      registerRows.get(number),
      /reserved|held|dropped|released/,
      `migration ${number} is missing but its register state does not explain why: ${registerRows.get(number)}`,
    );
  }
});

test('every migration carries exactly one up and one down section, up first', () => {
  for (const file of files) {
    const sql = readFileSync(new URL(file, migrationsDir), 'utf8');
    const ups = [...sql.matchAll(/^-- Up Migration$/gm)];
    const downs = [...sql.matchAll(/^-- Down Migration$/gm)];
    assert.equal(ups.length, 1, `${file}: expected one "-- Up Migration", found ${ups.length}`);
    assert.equal(
      downs.length,
      1,
      `${file}: expected one "-- Down Migration", found ${downs.length}`,
    );
    assert.ok(ups[0].index < downs[0].index, `${file}: down section precedes up section`);
  }
});
