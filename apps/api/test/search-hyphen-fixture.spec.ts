import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, pool, v1 } from './helpers';

/**
 * The 39 BMW rows the public baseline answers with, reproduced in an isolated database.
 *
 * The baseline this branch fixes was observed on the deployed app: the Arabic name written
 * with spaces ("بي ام دبليو") answers 39 vehicles across four pages (12+12+12+3) on the web
 * pages and in the API, and the same name written with hyphens ("بي-ام-دبليو") answers
 * nothing. The ids below are that public set, frozen so a test can assert the exact set and
 * not a count; they are vehicle configuration ids, and the fixture inserts them with the
 * minimum the search reads: a brand, a model, a trim per row, and the Arabic name of the
 * brand as a translation row.
 *
 * Nothing else is copied from anywhere: no production database, no personal data, no dump.
 * The rows exist only in the database this suite creates, and are removed afterwards.
 *
 * What the fixture has to reproduce, on the base commit and on this one:
 *   before the fix  - "بي-ام-دبليو" answers 0, "بي ام دبليو" answers these 39
 *   after the fix   - both forms answer exactly these 39, page by page
 * A fixture that answers anything else on the base commit does not model the failure, and the
 * test that runs here asserts the second half only: it cannot check the base commit's
 * behaviour, which is why the comparison is run twice in CI, once per commit.
 */
/* One list, read by the seed script, the web spec and this one: the 39 ids the public baseline
   answers with, kept in apps/web/e2e/fixtures/bmw-39-ids.json so no test restates them. */
const FIXTURE = JSON.parse(
  readFileSync(new URL('../../web/e2e/fixtures/bmw-39-ids.json', import.meta.url), 'utf8'),
) as { querySpaced: string; queryHyphenated: string; ids: string[] };
const BASELINE_IDS = FIXTURE.ids;
/** Which commit this run is looking at: on the base commit the hyphenated name answers nothing. */
const EXPECT = process.env.SEARCH_HYPHEN_EXPECT === 'baseline' ? 'baseline' : 'candidate';

describe('search hyphen fixture', () => {
  let app: INestApplication;
  let db: Pool;

  const BMW_ARABIC = FIXTURE.querySpaced;
  const BMW_ARABIC_HYPHEN = FIXTURE.queryHyphenated;

  const ids = {
    market: randomUUID(),
    manufacturer: randomUUID(),
    brand: randomUUID(),
    model: randomUUID(),
    generation: randomUUID(),
    year: randomUUID(),
    transmission: randomUUID(),
    drivetrain: randomUUID(),
    translation: randomUUID(),
  };
  const trims: string[] = [];
  const configurations: string[] = [];
  let marketWasThere = false;

  beforeAll(async () => {
    app = await createApp();
    db = pool();

    const existing = await db.query(`SELECT id FROM markets WHERE code = 'AE'`);
    marketWasThere = existing.rowCount !== 0;
    if (marketWasThere) ids.market = existing.rows[0].id;
    else
      await db.query(
        `INSERT INTO markets (id, code, name) VALUES ($1,'AE','United Arab Emirates')`,
        [ids.market],
      );

    await db.query(
      `INSERT INTO manufacturers (id, name, slug) VALUES ($1,'BMW AG','hyphen-bmw-ag')`,
      [ids.manufacturer],
    );
    await db.query(
      `INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ($1,$2,'BMW','hyphen-bmw')`,
      [ids.brand, ids.manufacturer],
    );
    await db.query(
      `INSERT INTO vehicle_models (id, brand_id, name, slug, status)
       VALUES ($1,$2,'BMW 1 Series','hyphen-bmw-1-series','published')`,
      [ids.model, ids.brand],
    );
    await db.query(`INSERT INTO generations (id, model_id, code) VALUES ($1,$2,'HYPHEN')`, [
      ids.generation,
      ids.model,
    ]);
    await db.query(
      `INSERT INTO production_years (id, generation_id, market_id, model_id, model_year)
       VALUES ($1,$2,$3,$4,2026)`,
      [ids.year, ids.generation, ids.market, ids.model],
    );
    await db.query(
      `INSERT INTO transmissions (id, code, type) VALUES ($1,'HYPHEN-CVT','automatic')`,
      [ids.transmission],
    );
    await db.query(
      `INSERT INTO drivetrains (id, code, name) VALUES ($1,'HYPHEN-AWD','All-wheel drive')`,
      [ids.drivetrain],
    );
    await db.query(
      `INSERT INTO translations (id, entity_type, entity_id, field, locale_code, value)
       VALUES ($1,'brand',$2,'name','ar',$3)`,
      [ids.translation, ids.brand, BMW_ARABIC],
    );

    for (const [index, configuration] of BASELINE_IDS.entries()) {
      const trim = randomUUID();
      trims.push(trim);
      configurations.push(configuration);
      await db.query(`INSERT INTO trims (id, production_year_id, name) VALUES ($1,$2,$3)`, [
        trim,
        ids.year,
        `320i ${index + 1}`,
      ]);
      await db.query(
        `INSERT INTO vehicle_configurations (id, trim_id, transmission_id, drivetrain_id)
         VALUES ($1,$2,$3,$4)`,
        [configuration, trim, ids.transmission, ids.drivetrain],
      );
    }
  });

  afterAll(async () => {
    await db.query(`DELETE FROM vehicle_configurations WHERE id = ANY($1::uuid[])`, [
      configurations,
    ]);
    await db.query(`DELETE FROM trims WHERE id = ANY($1::uuid[])`, [trims]);
    await db.query(`DELETE FROM translations WHERE id = $1`, [ids.translation]);
    await db.query(`DELETE FROM production_years WHERE id = $1`, [ids.year]);
    await db.query(`DELETE FROM generations WHERE id = $1`, [ids.generation]);
    await db.query(`DELETE FROM vehicle_models WHERE id = $1`, [ids.model]);
    await db.query(`DELETE FROM brands WHERE id = $1`, [ids.brand]);
    await db.query(`DELETE FROM manufacturers WHERE id = $1`, [ids.manufacturer]);
    await db.query(`DELETE FROM transmissions WHERE id = $1`, [ids.transmission]);
    await db.query(`DELETE FROM drivetrains WHERE id = $1`, [ids.drivetrain]);
    if (!marketWasThere) await db.query(`DELETE FROM markets WHERE id = $1`, [ids.market]);
  });

  async function search(query: string, take = 50, page = 1, locale = 'ar') {
    const res = await request(app.getHttpServer())
      .get(v1(`/vehicles?q=${encodeURIComponent(query)}&take=${take}&skip=${(page - 1) * take}`))
      .set('Accept-Language', locale)
      .expect(200);
    return {
      query,
      locale,
      page,
      ids: (res.body.items as { id: string }[]).map((item) => item.id),
      total: res.body.total as number,
    };
  }

  const sorted = (values: string[]) => values.slice().sort();

  it('the spaced name answers exactly the 39 frozen ids', async () => {
    const spaced = await search(BMW_ARABIC);
    console.log(`"${BMW_ARABIC}" -> total ${spaced.total}, ${spaced.ids.length} on the page`);
    expect(spaced.total).toBe(BASELINE_IDS.length);
    expect(sorted(spaced.ids)).toEqual(sorted(BASELINE_IDS));
  });

  it('the hyphenated name answers the same 39 ids, or nothing on the base commit', async () => {
    const hyphenated = await search(BMW_ARABIC_HYPHEN);
    console.log(
      `"${BMW_ARABIC_HYPHEN}" (${EXPECT}) -> total ${hyphenated.total}, ${hyphenated.ids.length} on the page`,
    );
    if (EXPECT === 'baseline') {
      /* The failure this branch fixes, asserted rather than assumed: on the base commit the
         hyphenated name answers nothing at all. */
      expect(hyphenated.total).toBe(0);
      expect(hyphenated.ids).toEqual([]);
      return;
    }
    expect(hyphenated.total).toBe(BASELINE_IDS.length);
    expect(sorted(hyphenated.ids)).toEqual(sorted(BASELINE_IDS));
  });

  it('both forms agree page by page, 12+12+12+3, for both request locales', async () => {
    for (const locale of ['ar', 'en']) {
      for (const query of [BMW_ARABIC, BMW_ARABIC_HYPHEN]) {
        const pages = [];
        for (let page = 1; page <= 4; page += 1) pages.push(await search(query, 12, page, locale));
        const counts = pages.map((p) => p.ids.length);
        const union = sorted(pages.flatMap((p) => p.ids));
        console.log(
          `locale ${locale} "${query}": pages ${counts.join('+')} = ${union.length} ids, total ${pages[0].total}`,
        );
        expect(counts).toEqual([12, 12, 12, 3]);
        if (query === BMW_ARABIC || EXPECT !== 'baseline') {
          expect(union).toEqual(sorted(BASELINE_IDS));
        } else {
          expect(union).toEqual([]);
        }
      }
    }
  });

  it('the negative controls stay empty', async () => {
    for (const query of ['x trail', 'زززززز', 'بي-ام-دبليو-دبليو']) {
      const answer = await search(query);
      console.log(`negative "${query}" -> total ${answer.total}`);
      expect(answer.ids).toEqual([]);
    }
  });

  it('the English path is unchanged', async () => {
    const bmw = await search('BMW');
    console.log(`"BMW" -> total ${bmw.total}`);
    expect(sorted(bmw.ids)).toEqual(sorted(BASELINE_IDS));
    const mercedes = await search('Mercedes-Benz');
    expect(mercedes.total).toBe(0);
  });
});
