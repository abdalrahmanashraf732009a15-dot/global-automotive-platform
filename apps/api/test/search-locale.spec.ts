import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp, pool, v1 } from './helpers';

/**
 * The same Arabic query, asked for in every locale this project serves, returns the same cars.
 *
 * Two different things are called "locale" and they fail differently:
 *
 *   1. The database's ctype. pg_trgm asks it which characters are alphanumeric, so on a
 *      database created with C or POSIX it extracts no trigrams from Arabic and the fuzzy
 *      path is dead; the substring path keeps working. That is a property of the database
 *      the job runs against, measured in docs/ops/search-locale.md, and this spec does not
 *      touch it.
 *   2. The locale a client asks in: the `Accept-Language` header the web app sends, and the
 *      `?locale=` some clients add. This spec is about that one, through the endpoint a
 *      shopper's search actually goes to (GET /vehicles?q=), not through SQL.
 *
 * What the endpoint does today: it reads no locale at all. The Arabic names it matches come
 * from `translations` with locale_code 'ar' whatever the request says, so the answer cannot
 * vary by request locale - and that is the property these tests pin, because a future change
 * that starts reading the header (to prefer a translated title, say) must not change which
 * cars come back. A `?locale=` parameter is not silently ignored either: the DTO has no such
 * field and the validation pipe forbids unknown fields, so it is refused with 400.
 *
 * The rows: the seeded catalogue carries no Arabic name, so this spec inserts one vehicle
 * configuration and an Arabic name for its model, then removes both. The list source, the
 * requested locale, the query and the ids are printed for every case, so a failure names
 * which locale disagreed and on what.
 */
describe('search locale', () => {
  let app: INestApplication;
  let db: Pool;

  const ids = {
    market: randomUUID(),
    manufacturer: randomUUID(),
    brand: randomUUID(),
    model: randomUUID(),
    generation: randomUUID(),
    productionYear: randomUUID(),
    trim: randomUUID(),
    transmission: randomUUID(),
    drivetrain: randomUUID(),
    configuration: randomUUID(),
    translation: randomUUID(),
  };

  /** The name the model carries in `translations`, as the UAE page prints it. */
  const PRINTED = 'أكس-تريل';
  /** What a shopper types: bare alef, no hamza. The folding makes the two equal. */
  const ARABIC_QUERY = 'اكس-تريل';
  /** The Latin name the same car is stored under, so the English query is not a translation. */
  const ENGLISH_QUERY = 'X-Trail';
  /** The four a client can ask in: both declared locales, a regional form, and a third language. */
  const LOCALES = ['en', 'ar', 'ar-EG', 'fr'];

  let marketWasThere = false;

  beforeAll(async () => {
    app = await createApp();
    db = pool();

    /* production_years needs a market. The seed creates none, so this spec creates one and
       removes it again only if it was the one that created it. */
    const existing = await db.query(`SELECT id FROM markets WHERE code = 'AE'`);
    marketWasThere = existing.rowCount !== 0;
    if (marketWasThere) ids.market = existing.rows[0].id;
    else
      await db.query(
        `INSERT INTO markets (id, code, name) VALUES ($1,'AE','United Arab Emirates')`,
        [ids.market],
      );

    await db.query(
      `INSERT INTO manufacturers (id, name, slug) VALUES ($1,'Nissan','locale-nissan')`,
      [ids.manufacturer],
    );
    await db.query(
      `INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ($1,$2,'Nissan','locale-nissan')`,
      [ids.brand, ids.manufacturer],
    );
    await db.query(
      `INSERT INTO vehicle_models (id, brand_id, name, slug, status)
       VALUES ($1,$2,'X-Trail','locale-x-trail','published')`,
      [ids.model, ids.brand],
    );
    await db.query(`INSERT INTO generations (id, model_id, code) VALUES ($1,$2,'T33')`, [
      ids.generation,
      ids.model,
    ]);
    await db.query(
      `INSERT INTO production_years (id, generation_id, market_id, model_id, model_year)
       VALUES ($1,$2,$3,$4,2024)`,
      [ids.productionYear, ids.generation, ids.market, ids.model],
    );
    await db.query(`INSERT INTO trims (id, production_year_id, name) VALUES ($1,$2,'SV')`, [
      ids.trim,
      ids.productionYear,
    ]);
    await db.query(
      `INSERT INTO transmissions (id, code, type) VALUES ($1,'LOCALE-CVT','automatic')`,
      [ids.transmission],
    );
    await db.query(
      `INSERT INTO drivetrains (id, code, name) VALUES ($1,'LOCALE-AWD','All-wheel drive')`,
      [ids.drivetrain],
    );
    await db.query(
      `INSERT INTO vehicle_configurations (id, trim_id, transmission_id, drivetrain_id)
       VALUES ($1,$2,$3,$4)`,
      [ids.configuration, ids.trim, ids.transmission, ids.drivetrain],
    );
    /* The Arabic name. The search reads this table with locale_code 'ar' whatever the
       request asks for, which is the whole point of the spec. */
    await db.query(
      `INSERT INTO translations (id, entity_type, entity_id, field, locale_code, value)
       VALUES ($1,'vehicle_model',$2,'name','ar',$3)`,
      [ids.translation, ids.model, PRINTED],
    );
  });

  afterAll(async () => {
    await db.query(`DELETE FROM translations WHERE id = $1`, [ids.translation]);
    await db.query(`DELETE FROM vehicle_configurations WHERE id = $1`, [ids.configuration]);
    await db.query(`DELETE FROM drivetrains WHERE id = $1`, [ids.drivetrain]);
    await db.query(`DELETE FROM transmissions WHERE id = $1`, [ids.transmission]);
    await db.query(`DELETE FROM trims WHERE id = $1`, [ids.trim]);
    await db.query(`DELETE FROM production_years WHERE id = $1`, [ids.productionYear]);
    await db.query(`DELETE FROM generations WHERE id = $1`, [ids.generation]);
    await db.query(`DELETE FROM vehicle_models WHERE id = $1`, [ids.model]);
    await db.query(`DELETE FROM brands WHERE id = $1`, [ids.brand]);
    await db.query(`DELETE FROM manufacturers WHERE id = $1`, [ids.manufacturer]);
    if (!marketWasThere) await db.query(`DELETE FROM markets WHERE id = $1`, [ids.market]);
  });

  /** One search as a client asks it, with the locale in the header the web app sends. */
  async function search(locale: string, query: string) {
    const res = await request(app.getHttpServer())
      .get(v1(`/vehicles?q=${encodeURIComponent(query)}&take=50`))
      .set('Accept-Language', locale)
      .expect(200);
    return {
      locale,
      query,
      ids: (res.body.items as { id: string }[]).map((item) => item.id).sort(),
      total: res.body.total as number,
      body: JSON.stringify(res.body),
      contentLanguage: res.headers['content-language'],
    };
  }

  it('the same Arabic query returns the same non-empty ids in every locale', async () => {
    const answers = [];
    for (const locale of LOCALES) answers.push(await search(locale, ARABIC_QUERY));

    for (const answer of answers) {
      console.log(
        `locale ${answer.locale}: list from translations(ar) + vehicle_models.name, ` +
          `query ${JSON.stringify(answer.query)} on GET /vehicles -> total ${answer.total}, ` +
          `ids ${answer.ids.join(',') || '(none)'}, content-language ${String(answer.contentLanguage)}`,
      );
    }

    /* Non-empty first: an empty set on every locale would satisfy equality and prove nothing. */
    expect(answers[0].ids.length).toBeGreaterThan(0);
    expect(answers[0].ids).toContain(ids.configuration);
    for (const answer of answers) {
      expect({ locale: answer.locale, ids: answer.ids, total: answer.total }).toEqual({
        locale: answer.locale,
        ids: answers[0].ids,
        total: answers[0].total,
      });
    }
    /* The body itself is identical, not only the ids: the endpoint answers the same
       document whatever locale the client asks in. */
    for (const answer of answers) expect(answer.body).toBe(answers[0].body);
  });

  it('an English query keeps answering the same rows in every locale', async () => {
    const answers = [];
    for (const locale of LOCALES) answers.push(await search(locale, ENGLISH_QUERY));

    for (const answer of answers) {
      console.log(
        `locale ${answer.locale}: list from vehicle_models.name, ` +
          `query ${JSON.stringify(answer.query)} on GET /vehicles -> total ${answer.total}, ` +
          `ids ${answer.ids.join(',') || '(none)'}`,
      );
    }

    expect(answers[0].ids.length).toBeGreaterThan(0);
    for (const answer of answers) {
      expect({ locale: answer.locale, ids: answer.ids, total: answer.total }).toEqual({
        locale: answer.locale,
        ids: answers[0].ids,
        total: answers[0].total,
      });
    }
  });

  it('a locale sent as a query parameter is refused, not silently ignored', async () => {
    /* The DTO has no locale field and the validation pipe forbids unknown fields, so a
       client that puts the locale in the query string gets a refusal rather than an answer
       that quietly came from a different locale's rows. */
    const res = await request(app.getHttpServer())
      .get(v1(`/vehicles?q=${encodeURIComponent(ARABIC_QUERY)}&locale=ar-EG`))
      .set('Accept-Language', 'ar-EG')
      .expect(400);
    console.log(`?locale=ar-EG -> ${res.status}: ${JSON.stringify(res.body.message)}`);
    expect(JSON.stringify(res.body)).toMatch(/locale/);
  });

  it('this tree declares two locales, and neither of them is a regional form', async () => {
    /* The reference table the translation rows hang off, read from the database this spec
       runs against. The web app declares the same two in apps/web/src/i18n/routing.ts and
       falls back to its default for anything else, so ar-EG is a request form, not a locale
       the catalogue stores anything under. */
    const rows = await db.query<{ code: string }>(`SELECT code FROM locales ORDER BY code`);
    const codes = rows.rows.map((row) => row.code);
    console.log(`locales in this database: ${codes.join(',')}`);
    expect(codes).toEqual(['ar', 'en']);
    expect(codes).not.toContain('ar-EG');
  });
});
