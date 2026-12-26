import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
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
const BASELINE_IDS = [
  '0b26732f-5740-48ec-be5e-83f20d00e15d',
  '0d7c0ed7-18f5-4a52-b61d-d4bcef582685',
  '1a1b8a04-4467-4f33-a32e-952197202699',
  '2838a8ca-2208-4d92-ac83-ccf6ff63f50c',
  '2e84fcba-b876-48e3-8bba-b7be5a9432e4',
  '305d9119-f1e5-433a-abe7-0e89b9249a73',
  '326ca964-1512-4e39-8f03-d30b9b43da88',
  '3525f0d5-45e3-48f4-b128-3b746c0ddaf8',
  '4339e96b-2952-42eb-ae8f-73ba10d57a0a',
  '47117dde-7874-45cb-ba14-0c2bead24294',
  '528113ba-9735-4724-996b-c74d42926f4d',
  '54b97fd0-26dd-4514-96df-8abcd0ef141c',
  '5558bbef-4cb6-425d-b5f0-6fddffa30627',
  '63d46200-3549-4dd6-b39d-6cb045ec08ac',
  '65dbb798-39a1-484c-999a-ac8ce5b73e83',
  '6b428cb3-77cc-4bbf-975d-7663ec71bf14',
  '758c5d7b-d505-42ef-8965-77ee03a22501',
  '7a2bd3b5-a6ca-4d7a-b51a-30bfdac3601a',
  '834156c3-788b-42d7-a894-b7a2509108b9',
  '8a212397-4eef-4f1c-8f34-c91bdf19ba94',
  '943bff2e-84a6-4a8d-935f-2ca4caa0f435',
  '9894c187-aef5-4e2c-9114-1e24df599aaa',
  'a0dbbb43-3e63-4093-9b2a-cbc7a9938126',
  'a8ab9ea5-5c4f-47d8-9ad6-9b0757708184',
  'b4f799d2-47ac-4fad-8394-7eb0fa88eb0f',
  'b50b0069-0581-4d2c-932a-712820bf6ef0',
  'bb2bb0cd-5062-4f7b-87a5-b0708d5e2d6b',
  'c06adbed-d1d0-4e8b-990d-aa26b70d6e1e',
  'd0310422-5fb9-41c6-9105-f0507423ab0d',
  'd0c3be3a-40eb-4999-b30a-f1b92431e1e2',
  'd270fe6b-cc6d-4585-af97-0ea24175b98c',
  'd552cf61-9089-43ce-9fd9-febfac754cb3',
  'da53533f-9b97-4eea-aa61-f65b2ef79b95',
  'e25784d8-27f1-4c30-90ae-11ec2880b912',
  'e41977db-c72b-4096-96b6-41551cc292fa',
  'eaf17977-0603-4b11-8286-5fa4d1dd41bd',
  'ebf15a07-b4ad-46d7-8cfd-920fc812334e',
  'ec1a5503-4609-4202-b7f2-9b58f57882ee',
  'fd16434b-49cd-493a-a393-c0b53d201098',
];

describe('search hyphen fixture', () => {
  let app: INestApplication;
  let db: Pool;

  const BMW_ARABIC = 'بي ام دبليو';
  const BMW_ARABIC_HYPHEN = 'بي-ام-دبليو';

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

  it('the hyphenated name answers exactly the same 39 ids', async () => {
    const hyphenated = await search(BMW_ARABIC_HYPHEN);
    console.log(
      `"${BMW_ARABIC_HYPHEN}" -> total ${hyphenated.total}, ${hyphenated.ids.length} on the page`,
    );
    expect(hyphenated.total).toBe(BASELINE_IDS.length);
    expect(sorted(hyphenated.ids)).toEqual(sorted(BASELINE_IDS));
  });

  it('both forms agree page by page, 12+12+12+3, on both web locales', async () => {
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
        expect(union).toEqual(sorted(BASELINE_IDS));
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
