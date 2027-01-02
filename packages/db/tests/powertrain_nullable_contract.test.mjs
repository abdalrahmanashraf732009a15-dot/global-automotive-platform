import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { normalizeTransmission } from '../../../scripts/ingestion/normalize-transmission.ts';
import { mapDrivetrainCode } from '../scripts/lib/car-spec-schema.mjs';

/**
 * Contract checks for the candidate that carries 0047 and 0048, without a database.
 *
 * These tests read the tracked source and, for the importer, execute the real
 * function bodies out of the file with stubbed collaborators. They do not run SQL,
 * they do not connect to anything, and they say nothing about a live catalogue.
 * The limits are listed at the bottom of this file and repeated in the packet.
 */

const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

const sql0011 = read('../migrations/0011_search_functions.sql');
const sql0047 = read('../migrations/0047_nullable_powertrain_refs.sql');
const sql0048 = read('../migrations/0048_search_catalog_nullable_powertrain.sql');
const sql0055 = read('../migrations/0055_search_dash_normalize.sql');
const sql0056 = read('../migrations/0056_search_keeps_null_powertrain.sql');
const importer = read('../scripts/import-cars-pass.mjs');
const apiService = read('../../../apps/api/src/vehicles/vehicles.service.ts');

/** The `search_catalog` bodies a file defines, in order, with their line spans. */
function searchCatalogBodies(text) {
  const lines = text.split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].startsWith('CREATE OR REPLACE FUNCTION search_catalog(')) {
      let j = i;
      while (j < lines.length && !lines[j].trimEnd().endsWith('$$;')) j += 1;
      out.push({ from: i + 1, to: j + 1, body: lines.slice(i, j + 1) });
      i = j + 1;
    } else {
      i += 1;
    }
  }
  return out;
}

/** The source text of one function, matched by braces, from the tracked file. */
function functionSource(text, header) {
  const start = text.indexOf(header);
  assert.notEqual(start, -1, `missing ${header}`);
  let depth = 0;
  let i = text.indexOf('{', start);
  for (; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  throw new Error(`unbalanced braces for ${header}`);
}

function sandbox(source, stubs) {
  const names = Object.keys(stubs);
  return new Function(...names, `${source}\nreturn { transmission, drivetrain, statesEngine };`)(
    ...names.map((n) => stubs[n]),
  );
}

// ---------------------------------------------------------------- 0048

test('0048 up: the search function is 0011 with exactly the two joins made LEFT', () => {
  const base = searchCatalogBodies(sql0011);
  const candidate = searchCatalogBodies(sql0048);
  assert.equal(base.length, 1, '0011 defines search_catalog once');
  assert.equal(candidate.length, 2, '0048 defines it in both directions');
  assert.equal(candidate[0].body.length, base[0].body.length);

  const normalised = candidate[0].body.map((line) =>
    line
      .replace('LEFT JOIN transmissions', 'JOIN transmissions')
      .replace('LEFT JOIN drivetrains', 'JOIN drivetrains'),
  );
  assert.deepEqual(
    normalised,
    base[0].body,
    'every other line is character for character the 0011 text',
  );
  assert.equal(
    candidate[0].body.filter((l) => l.startsWith('    LEFT JOIN transmissions tx')).length,
    1,
  );
  assert.equal(
    candidate[0].body.filter((l) => l.startsWith('    LEFT JOIN drivetrains dv')).length,
    1,
  );
});

test('0048 down: the reversal is the original 0011 body, byte for byte', () => {
  const base = searchCatalogBodies(sql0011)[0];
  const down = searchCatalogBodies(sql0048)[1];
  assert.deepEqual(down.body, base.body);
});

// ---------------------------------------------------------------- 0056

test('0056 up: the powertrain joins are LEFT and every powertrain column is coalesced', () => {
  const candidate = searchCatalogBodies(sql0056);
  assert.equal(candidate.length, 2, '0056 defines it in both directions');
  const up = candidate[0].body;
  assert.equal(
    up.filter((l) => l.startsWith('    LEFT JOIN transmissions tx')).length,
    1,
    'transmissions is read with a LEFT JOIN',
  );
  assert.equal(
    up.filter((l) => l.startsWith('    LEFT JOIN drivetrains dv')).length,
    1,
    'drivetrains is read with a LEFT JOIN',
  );

  /* The join alone is not the fix, and this is the assertion that says so. With the
     joins made LEFT, `tx.type` is NULL for a record that states no transmission, and a
     concatenation with a NULL operand is NULL: the powertrain text then matches nothing,
     which is the 0054 defect wearing a LEFT JOIN. 0056 has to coalesce every operand, in
     all three places the string is built: the score in `vehicle_matches` and the two
     predicates under it. 0055 coalesced `tx.name` only, so counting the columns is what
     separates the two shapes. */
  const text = up.join('\n');
  for (const operand of ['coalesce(tx.name', 'coalesce(tx.type', 'coalesce(dv.name']) {
    assert.equal(text.split(operand).length - 1, 3, `${operand} appears in all three places`);
  }
  assert.equal(
    text.split("coalesce(tx.name, '') || ' ' || coalesce(tx.type, '') || ' ' || coalesce(dv.name)")
      .length - 1,
    3,
    'the powertrain match string is built three times, coalesced every time',
  );
  assert.equal(
    text.includes('|| tx.type'),
    false,
    'a powertrain column is concatenated uncoalesced',
  );
  assert.equal(
    text.includes('|| dv.name'),
    false,
    'a powertrain column is concatenated uncoalesced',
  );
});

test("0056 down: the reversal is 0055's body, byte for byte", () => {
  const up = searchCatalogBodies(sql0055)[0];
  const down = searchCatalogBodies(sql0056)[1];
  assert.deepEqual(down.body, up.body);
});

// ---------------------------------------------------------------- 0047

test('0047 drops NOT NULL on the three powertrain references and rewrites no data', () => {
  for (const column of ['engine_configuration_id', 'transmission_id', 'drivetrain_id']) {
    const pattern = new RegExp(`ALTER COLUMN ${column} DROP NOT NULL`);
    assert.equal(pattern.test(sql0047), true, `${column} keeps NOT NULL`);
  }
  const up = sql0047.slice(0, sql0047.indexOf('-- Down Migration'));
  assert.equal(/\b(UPDATE|DELETE FROM|INSERT INTO)\b/.test(up), false, '0047 is schema only');
});

test('0047 down refuses while NULLs remain, and restores NOT NULL', () => {
  const down = sql0047.slice(sql0047.indexOf('-- Down Migration'));
  assert.equal(/RAISE EXCEPTION/.test(down), true);
  assert.equal(/SET NOT NULL/.test(down), true);
});

// ---------------------------------------------------------------- API reads

test('the API list and filter joins are LEFT, so a configuration with no powertrain row survives', () => {
  const summary = apiService.slice(
    apiService.indexOf('const SUMMARY_JOINS'),
    apiService.indexOf('const FILTER_JOINS'),
  );
  const filter = apiService.slice(
    apiService.indexOf('const FILTER_JOINS'),
    apiService.indexOf('const FILTER_JOINS') + 600,
  );
  for (const block of [summary, filter]) {
    assert.equal(/^JOIN /m.test(block), false, 'a bare inner JOIN is left in the join block');
    assert.equal(/^LEFT JOIN engine_configurations/m.test(block), true);
    assert.equal(/^LEFT JOIN transmissions/m.test(block), true);
  }
});

// ---------------------------------------------------------------- importer

const stubs = () => {
  const calls = [];
  return {
    calls,
    client: {
      query: async (sql, params) => {
        calls.push({ sql, params });
        return { rows: [] };
      },
    },
    id: async (sql, params) => {
      calls.push({ sql, params });
      return 'new-id';
    },
    shortCode: (text, max = 40) => `code:${String(text).slice(0, max)}`,
    trunc: (v) => v,
  };
};

const importerSandbox = () => {
  const s = stubs();
  const source = [
    functionSource(importer, 'function statesEngine(r)'),
    functionSource(importer, 'async function transmission(r)'),
    functionSource(importer, 'async function drivetrain(r)'),
  ].join('\n');
  const api = sandbox(source, {
    client: s.client,
    id: s.id,
    shortCode: s.shortCode,
    trunc: s.trunc,
    normalizeTransmission,
    mapDrivetrainCode,
  });
  return { api, calls: s.calls };
};

test('the importer writes no transmission row when the record states none', async () => {
  const { api, calls } = importerSandbox();
  assert.equal(await api.transmission({}), null);
  assert.equal(await api.transmission({ transmission: '' }), null);
  assert.equal(await api.transmission({ transmission: '   ' }), null);
  assert.equal(calls.length, 0, 'no SQL was issued for an unstated transmission');
});

test('the importer writes the governed type and keeps the raw value as the name', async () => {
  const { api, calls } = importerSandbox();
  await api.transmission({ transmission: '6-speed automatic' });
  const insert = calls.filter((c) => c.sql.startsWith('INSERT INTO transmissions'));
  assert.equal(insert.length, 1, 'one insert for a stated transmission');
  assert.equal(insert[0].params[1], 'automatic', 'type is the governed value, not the text');
  assert.equal(insert[0].params[2], '6-speed automatic', 'name keeps the value as stated');
});

test('an unrecognised value writes the documented unknown, and still keeps its text', async () => {
  const { api, calls } = importerSandbox();
  await api.transmission({ transmission: 'made up words' });
  const insert = calls.filter((c) => c.sql.startsWith('INSERT INTO transmissions'));
  assert.equal(insert.length, 1);
  assert.equal(
    insert[0].params[1],
    'unknown',
    'the column is NOT NULL, so the fallback is the documented value, never null or empty',
  );
  assert.equal(insert[0].params[2], 'made up words');
});

test('the importer writes no drivetrain row when the record states none', async () => {
  const { api, calls } = importerSandbox();
  assert.equal(await api.drivetrain({}), null);
  assert.equal(await api.drivetrain({ drivetrain: '  ' }), null);
  assert.equal(calls.length, 0);
  const second = importerSandbox();
  await second.api.drivetrain({ drivetrain: 'AWD' });
  const insert = second.calls.filter((c) => c.sql.startsWith('INSERT INTO drivetrains'));
  assert.equal(insert.length, 1);
  assert.equal(insert[0].params[1], 'AWD');
  assert.equal(
    insert[0].params[2],
    'awd',
    'the governed drivetrain code is stored beside the stated name',
  );
  assert.equal(insert[0].params.includes('Unknown'), false);
});

test('statesEngine distinguishes a stated engine from a silent one', async () => {
  const { api } = importerSandbox();
  assert.equal(api.statesEngine({}), false);
  assert.equal(api.statesEngine({ engine: {} }), false);
  assert.equal(api.statesEngine({ engine: { name: '1.6 THP' } }), true);
  assert.equal(api.statesEngine({ engine: { cylinders: 4 } }), true);
  assert.equal(api.statesEngine({ power_hp: 120 }), true);
  assert.equal(api.statesEngine({ fuel_type_canonical: 'petrol' }), true);
});

// ---------------------------------------------------------------- limits

test('LIMITS: what this file does not prove', () => {
  // Recorded as an assertion so the list travels with the tests.
  const limits = [
    'no SQL is executed: the migrations are read as text, not run',
    'the API behaviour (list totals, counts, filter exclusion of NULLs) is not exercised; only the join text is asserted',
    'the importer is exercised with stubbed client/id: no database, no transaction, no constraint',
    '0047 and 0048 have never run against a database',
  ];
  assert.equal(limits.length, 4);
});
