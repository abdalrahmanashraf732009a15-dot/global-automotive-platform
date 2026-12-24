import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, URL } from 'node:url';
import process from 'node:process';

/**
 * The API read contract for 0047, exercised as real code with no database.
 *
 * `vehicles.service.ts` is transpiled in memory with the repository's own
 * TypeScript, its imports are stubbed, and `VehiclesService` is instantiated with
 * a recording `Db` and a `MediaService` that returns no pictures. The methods run
 * for real: the SQL they build, the parameters they bind, the rows they map and
 * the error they raise are all the service's own behaviour.
 *
 * What this proves: query wiring (which joins and which clause each path uses),
 * the mapping of a NULL specification through to the response, the total on an
 * empty page, and the not-found path.
 *
 * What this does not prove: PostgreSQL behaviour. No engine evaluates these
 * statements, so "a filter excludes a NULL row" is proved at the level of the
 * clause the service emits, not by the database's NULL semantics.
 */

const require_ = createRequire(import.meta.url);
function loadTypeScript() {
  const candidates = ['typescript', process.env.TS_MODULE].filter(Boolean);
  for (const id of candidates) {
    try {
      return require_(id);
    } catch {
      /* try the next candidate */
    }
  }
  throw new Error('typescript is not resolvable; set TS_MODULE to its path');
}

const ts = loadTypeScript();
const SOURCE = fileURLToPath(new URL('../src/vehicles/vehicles.service.ts', import.meta.url));
const source = readFileSync(SOURCE, 'utf8');

const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    experimentalDecorators: true,
    emitDecoratorMetadata: false,
    esModuleInterop: true,
  },
  fileName: 'vehicles.service.ts',
});

class NotFoundException extends Error {
  constructor(payload) {
    super(typeof payload === 'string' ? payload : payload && payload.message);
    this.payload = payload;
  }
}

const stubs = {
  '@nestjs/common': { Injectable: () => (target) => target, NotFoundException },
  '../db/db.module': { Db: class {} },
  '../media/media.service': { MediaService: class {} },
  '../search/arabic-normalizer': {
    ArabicNormalizer: {
      normalize: (s) => s,
      expandSynonyms: (s) => ({ terms: [s], concepts: [] }),
    },
  },
  './list-vehicles.dto': { ListVehiclesDto: class {} },
  './vehicle.types': {},
  '@gap/db': {},
};

const load = () => {
  const mod = { exports: {} };
  const req = (id) => {
    if (stubs[id]) return stubs[id];
    throw new Error(`unstubbed import: ${id}`);
  };
  new Function('require', 'module', 'exports', compiled.outputText)(req, mod, mod.exports);
  return mod.exports.VehiclesService;
};

const VehiclesService = load();

const row = (over = {}) => ({
  id: 'cfg-1',
  make: 'Renault',
  make_slug: 'renault',
  model: 'Megane',
  model_slug: 'megane',
  year: 2020,
  trim: 'ND',
  body_style: 'hatchback',
  segment: 'C',
  stored_level: 1,
  effective_level: 1,
  verification_status: 'verified',
  engine_name: null,
  displacement_cc: null,
  fuel_type: null,
  cylinders: null,
  power_hp: null,
  power_kw: null,
  torque_nm: null,
  trans_type: null,
  gears: null,
  drive_name: null,
  acceleration_0_100_s: null,
  seats: null,
  doors: null,
  top_speed_kmh: null,
  image_key: null,
  image_alt: null,
  image_license_type: null,
  total_count: '1',
  ...over,
});

function service(rows) {
  const calls = [];
  const db = {
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (/^\s*SELECT count\(\*\)/.test(sql)) return [{ n: rows.length }];
      return rows;
    },
  };
  const media = { imagesForTrim: async () => [] };
  return { svc: new VehiclesService(db, media), calls };
}

test('a configuration with no powertrain rows is returned by the list, with nulls, not dropped', async () => {
  const { svc, calls } = service([row()]);
  const page = await svc.list({ take: 20, skip: 0 });
  assert.equal(page.items.length, 1);
  assert.equal(page.total, 1);
  assert.equal(page.items[0].transmissionType, null);
  assert.equal(page.items[0].drivetrainName, null);
  assert.equal(page.items[0].engineName, null);
  assert.equal(calls.length, 1, 'the page and its total ride in one statement');
  assert.match(calls[0].sql, /LEFT JOIN transmissions tr ON tr\.id = vc\.transmission_id/);
  assert.match(calls[0].sql, /LEFT JOIN drivetrains dt ON dt\.id = vc\.drivetrain_id/);
  assert.match(calls[0].sql, /count\(\*\) OVER \(\)/);
});

test('an empty filter binds no parameter and emits no filter predicate', async () => {
  const { svc, calls } = service([row()]);
  await svc.list({ take: 20, skip: 0 });
  assert.deepEqual(calls[0].params.slice(0, -2), [], 'only the limit and offset are bound');
  assert.equal(/lower\(tr\.type\) =/.test(calls[0].sql), false);
  assert.equal(/lower\(e\.fuel_type\) =/.test(calls[0].sql), false);
});

test('an explicit transmission filter binds the folded value and reads the nullable column', async () => {
  const { svc, calls } = service([row()]);
  await svc.list({ take: 20, skip: 0, transmission: 'Automatic' });
  assert.equal(calls[0].params[0], 'automatic');
  assert.match(calls[0].sql, /lower\(tr\.type\) = \$1/);
});

test('an explicit fuel filter binds the folded value', async () => {
  const { svc, calls } = service([row()]);
  await svc.list({ take: 20, skip: 0, fuel: 'Petrol' });
  assert.equal(calls[0].params[0], 'petrol');
  assert.match(calls[0].sql, /lower\(e\.fuel_type\) = \$1/);
});

test('a page past the end reads the total on its own and reports zero', async () => {
  const { svc, calls } = service([]);
  const page = await svc.list({ take: 20, skip: 200 });
  assert.equal(page.items.length, 0);
  assert.equal(page.total, 0);
  assert.equal(calls.length, 2);
  assert.match(calls[1].sql, /^SELECT count\(\*\)::int AS n/);
});

test('the detail path returns the row with a null-filled drivetrain object, not a 404', async () => {
  const { svc } = service([
    row({ trans_code: null, trans_type: null, trans_name: null, drive_code: null }),
  ]);
  const detail = await svc.one('cfg-1');
  assert.equal(detail.id, 'cfg-1');
  assert.deepEqual(detail.drivetrain, { code: null, name: null });
  assert.deepEqual(detail.transmission, { code: null, type: null, gears: null, name: null });
});

test('the detail path raises not-found only when no row comes back', async () => {
  const { svc } = service([]);
  await assert.rejects(() => svc.one('missing'), /Vehicle not found/);
});

test('LIMITS: what this file does not prove', () => {
  const limits = [
    'no PostgreSQL: the statements are built and inspected, not executed',
    'NULL filter semantics are asserted on the emitted clause, not by the engine',
    'the free-text path is stubbed (ArabicNormalizer), so search_catalog is not exercised',
    'media is stubbed to return no pictures, so the image join is not exercised',
  ];
  assert.equal(limits.length, 4);
});
