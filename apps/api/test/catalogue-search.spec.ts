import { INestApplication } from '@nestjs/common';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import request from 'supertest';
import { applyBmwFixture, type BmwFixture } from './fixtures/bmw-catalogue';
import { createApp, v1 } from './helpers';

/**
 * The catalogue's server-side filters, on a fixture that carries a BMW.
 *
 * What this proves: a body style matches exactly through `body` and partially
 * through `bodyLike`; the catalogue order is the order the response itself
 * describes; the stable order makes a page boundary deterministic without moving
 * any other caller's sequence; and `/search` answers the same thing twice on the
 * same fixture.
 *
 * What it does not prove: any latency, any plan, or the behaviour of a catalogue
 * larger than the one this run builds. It is not a production measurement.
 *
 * The fixture renames a brand, so it gets a database of its own: this suite
 * creates its own scratch database, migrates and seeds it, and drops it when it
 * ends. Nothing here can be seen by another suite, and no other suite's data can be
 * seen here.
 */
describe('Catalogue filters and order, on the BMW fixture', () => {
  let app: INestApplication;
  let db: Pool;
  let fixture: BmwFixture;
  let scratch: { name: string; url: string };

  const dbDir = resolve(__dirname, '../../../packages/db');
  const scratchCommand = (command: 'create' | 'drop', name: string) =>
    execFileSync('pnpm', ['exec', 'tsx', 'src/cli-scratch.ts', command, name], {
      cwd: dbDir,
      encoding: 'utf8',
    });

  beforeAll(async () => {
    const line = scratchCommand('create', 'gap_catalogue_search')
      .trim()
      .split('\n')
      .filter((row) => row.startsWith('{'))
      .pop();
    if (!line) throw new Error('could not create the scratch database for this suite');
    scratch = JSON.parse(line) as { name: string; url: string };
    app = await createApp({ databaseUrl: scratch.url });
    db = new Pool({ connectionString: scratch.url });
    fixture = await applyBmwFixture(db);
  }, 120_000);

  afterAll(async () => {
    await fixture.restore();
    await db.end();
    await app.close();
    scratchCommand('drop', scratch.name);
  }, 60_000);

  const get = (query = '') => request(app.getHttpServer()).get(v1(`/vehicles${query}`));
  const ids = async (query: string): Promise<string[]> => {
    const body = (await get(query).expect(200)).body;
    return body.items.map((item: { id: string }) => item.id);
  };

  it('a renamed brand is reachable by its slug', async () => {
    const body = (await get('?make=bmw&take=100').expect(200)).body;
    expect(body.items.length).toBeGreaterThan(0);
    for (const item of body.items) expect(item.makeSlug).toBe('bmw');
    expect(body.total).toBe(body.items.length);
  });

  it('body is exact and bodyLike is partial, over the same rows', async () => {
    const all = (await get('?take=100').expect(200)).body.items as {
      id: string;
      bodyStyle: string | null;
    }[];
    const style = all.map((item) => item.bodyStyle).find((value): value is string => !!value);
    expect(style).toBeTruthy();
    const exact = await ids(`?body=${encodeURIComponent(style as string)}&take=100`);
    const partial = await ids(`?bodyLike=${encodeURIComponent(style as string)}&take=100`);
    expect(exact.length).toBeGreaterThan(0);
    for (const id of exact) expect(partial).toContain(id);
    /* The exact list is the subset: every row it holds carries that style. */
    for (const id of exact) {
      const row = all.find((item) => item.id === id);
      expect(row?.bodyStyle?.toLowerCase()).toBe((style as string).toLowerCase());
    }
  });

  it('a request that carries both keys is refused, not guessed at', async () => {
    await get('?body=suv&bodyLike=suv').expect(400);
    await get('?fuel=petrol&fuelAny=petrol').expect(400);
    await get('?transmission=manual&transmissionAny=manual').expect(400);
  });

  it('the catalogue order is the order the API answers, row by row', async () => {
    const items = (await get('?sort=make&take=100').expect(200)).body.items as {
      make: string;
      model: string;
      year: number | null;
      trim: string | null;
    }[];
    const key = (row: { make: string; model: string; year: number | null; trim: string | null }) =>
      [row.make, row.model, row.year ?? -Infinity, row.trim ?? ''].join('\u0000');
    /* The five rows the fixture holds, in the order the API answered this exact query
       on 685f9365, read from that run's log rather than recomputed here: the catalogue
       order is the database's, and a comparator written in this file would be a second,
       different order. 'Civic Type R' precedes 'CR-V' in that answer. This states the
       sequence and nothing about why the database produced it. */
    const expected = [
      'BMW\u0000BMW 3 Series\u00002024\u0000GT',
      'Honda\u0000Civic Type R\u00002023\u0000Touring',
      'Honda\u0000CR-V\u00002024\u0000LX AWD (1.5L turbo petrol)',
      'Mazda\u0000MX-5 Miata\u00002024\u0000Soft top, 6-speed manual',
      'Toyota\u0000GR86\u00002022\u0000GR86',
    ];
    expect(items.map(key)).toEqual(expected);
  });

  it('the stable order makes a page boundary deterministic and repeats no row', async () => {
    const first = await ids('?take=1&skip=0&stableOrder=true');
    const second = await ids('?take=1&skip=1&stableOrder=true');
    const again = await ids('?take=1&skip=0&stableOrder=true');
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(first[0]).not.toBe(second[0]);
    expect(again).toEqual(first);
  });

  it('the stable order is opt-in: the shared order answers without it', async () => {
    const plain = await ids('?take=20');
    const explicit = await ids('?take=20&stableOrder=false');
    expect(explicit).toEqual(plain);
  });

  it('a fuel value is matched whatever its case, and two spellings stay two values', async () => {
    /* Three engines carry three spellings on the fixture's own rows: no row is added
       or removed, so the order this suite states above still holds. The original
       values go back before the test returns, whatever happened inside it. */
    const engines = (
      await db.query<{ id: string; fuel_type: string | null }>(
        'SELECT id, fuel_type FROM engines ORDER BY id LIMIT 3',
      )
    ).rows;
    expect(engines.length).toBe(3);
    const spellings = ['Petrol', 'petrol', 'petrol (gasoline)'];
    const setFuel = async (id: string, value: string | null) =>
      db.query('UPDATE engines SET fuel_type = $1 WHERE id = $2', [value, id]);
    try {
      for (let index = 0; index < engines.length; index += 1) {
        const engine = engines[index];
        const spelling = spellings[index];
        if (!engine || !spelling) continue;
        await setFuel(engine.id, spelling);
      }

      const capitalised = await ids('?fuelAny=Petrol&take=100');
      const lower = await ids('?fuelAny=petrol&take=100');
      const spelled = await ids(`?fuelAny=${encodeURIComponent('petrol (gasoline)')}&take=100`);

      /* One choice on the page, two spellings in the records: the same rows. */
      expect(capitalised.length).toBeGreaterThan(0);
      expect(lower).toEqual(capitalised);
      /* A different value is a different choice, never part of the same match. */
      expect(spelled.length).toBeGreaterThan(0);
      for (const id of spelled) expect(lower).not.toContain(id);

      /* The facets answer offers the value once, in lowercase, and keeps the other
         spelling as its own option. */
      const facets = (await request(app.getHttpServer()).get(v1('/catalogue/facets')).expect(200))
        .body as { fuels: string[] };
      expect(facets.fuels.filter((value) => value.toLowerCase() === 'petrol')).toEqual(['petrol']);
      expect(facets.fuels).toContain('petrol (gasoline)');
      expect(facets.fuels).not.toContain('Petrol');
    } finally {
      for (const engine of engines) await setFuel(engine.id, engine.fuel_type);
    }
  });

  it('the search route answers the same thing twice on the same fixture', async () => {
    const first = await request(app.getHttpServer()).get(v1('/search?q=bmw&take=10')).expect(200);
    const second = await request(app.getHttpServer()).get(v1('/search?q=bmw&take=10')).expect(200);
    /* tookMs is a duration, not an answer: it is the only field left out, and every other
       field is compared in full. */
    const withoutTook = (body: Record<string, unknown>): Record<string, unknown> => {
      const { tookMs, ...rest } = body;
      void tookMs;
      return rest;
    };
    expect(withoutTook(second.body)).toEqual(withoutTook(first.body));
  });
});
