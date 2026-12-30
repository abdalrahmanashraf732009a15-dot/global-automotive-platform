import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import { ArabicNormalizer, spaceFoldArabicHyphens } from '../src/search/arabic-normalizer';
import { createApp, pool, v1 } from './helpers';

/**
 * The same Arabic name, typed with hyphens or with spaces, returns the same cars.
 *
 * Arabic names are stored the way the pages print them, with spaces: BMW is "بي ام دبليو".
 * A shopper writing the same name on a keyboard that puts a hyphen between the words writes
 * "بي-ام-دبليو", and that arrived at the search as a single token that is a substring of
 * nothing. On a database whose ctype gives pg_trgm no Arabic trigrams the fuzzy path cannot
 * rescue it either, so the page answered nothing while the spaced form answered the whole
 * list. The folding now searches the hyphenated token twice, once as typed and once with its
 * Arabic hyphens read as spaces; nothing is rewritten, so a name stored with a hyphen still
 * matches the form that carries one.
 *
 * The boundary this must not cross is the Latin hyphen: "Mercedes-Benz", "X-Trail" and "CR-V"
 * keep theirs on both sides, and a query that writes them with a space must not start finding
 * them. Those cases are asserted beside the Arabic one so a widening fix fails here.
 *
 * Every case asks GET /vehicles, the endpoint the list and the search page both call, and
 * prints the query, the ids it got and the total, so a failure names the form that disagreed.
 */
describe('search hyphen', () => {
  let app: INestApplication;
  let db: Pool;

  const ids = {
    market: randomUUID(),
    bmwManufacturer: randomUUID(),
    bmwBrand: randomUUID(),
    bmwModel: randomUUID(),
    bmwGeneration: randomUUID(),
    bmwYear: randomUUID(),
    bmwTrim: randomUUID(),
    bmwTrimTwo: randomUUID(),
    bmwTransmission: randomUUID(),
    bmwDrivetrain: randomUUID(),
    bmwConfiguration: randomUUID(),
    bmwConfigurationTwo: randomUUID(),
    bmwTranslation: randomUUID(),
    mercedesManufacturer: randomUUID(),
    mercedesBrand: randomUUID(),
    mercedesModel: randomUUID(),
    mercedesGeneration: randomUUID(),
    mercedesYear: randomUUID(),
    mercedesTrim: randomUUID(),
    mercedesConfiguration: randomUUID(),
    nissanManufacturer: randomUUID(),
    nissanBrand: randomUUID(),
    nissanModel: randomUUID(),
    nissanGeneration: randomUUID(),
    nissanYear: randomUUID(),
    nissanTrim: randomUUID(),
    nissanConfiguration: randomUUID(),
  };

  /** What the pages print for BMW, with spaces, as it is stored in `translations`. */
  const BMW_ARABIC = 'بي ام دبليو';
  /** The same name a shopper types with hyphens. */
  const BMW_ARABIC_HYPHEN = 'بي-ام-دبليو';

  let marketWasThere = false;
  /* Set only after the scratch target has been proved, and the only thing that lets this spec
     write - or delete - anything. A cleanup that runs because a file was loaded is how a suite
     ends up deleting rows from a database it never proved it owned. */
  let safeToWrite = false;

  async function vehicle(
    idsFor: {
      manufacturer: string;
      brand: string;
      model: string;
      generation: string;
      year: string;
      trim: string;
      configuration: string;
    },
    brandName: string,
    modelName: string,
    trimName: string,
  ): Promise<void> {
    await db.query(`INSERT INTO manufacturers (id, name, slug) VALUES ($1,$2,$3)`, [
      idsFor.manufacturer,
      `${brandName} AG`,
      `${brandName.toLowerCase()}-ag-hyphen`,
    ]);
    await db.query(`INSERT INTO brands (id, manufacturer_id, name, slug) VALUES ($1,$2,$3,$4)`, [
      idsFor.brand,
      idsFor.manufacturer,
      brandName,
      `${brandName.toLowerCase()}-hyphen`,
    ]);
    await db.query(
      `INSERT INTO vehicle_models (id, brand_id, name, slug, status)
       VALUES ($1,$2,$3,$4,'published')`,
      [idsFor.model, idsFor.brand, modelName, `${modelName.toLowerCase()}-hyphen`],
    );
    await db.query(`INSERT INTO generations (id, model_id, code) VALUES ($1,$2,'HYPHEN')`, [
      idsFor.generation,
      idsFor.model,
    ]);
    await db.query(
      `INSERT INTO production_years (id, generation_id, market_id, model_id, model_year)
       VALUES ($1,$2,$3,$4,2024)`,
      [idsFor.year, idsFor.generation, ids.market, idsFor.model],
    );
    await db.query(`INSERT INTO trims (id, production_year_id, name) VALUES ($1,$2,$3)`, [
      idsFor.trim,
      idsFor.year,
      trimName,
    ]);
    await db.query(
      `INSERT INTO vehicle_configurations (id, trim_id, transmission_id, drivetrain_id)
       VALUES ($1,$2,$3,$4)`,
      [idsFor.configuration, idsFor.trim, ids.bmwTransmission, ids.bmwDrivetrain],
    );
  }

  beforeAll(async () => {
    /* The target is proved before the app is even created, so nothing this suite does can reach
       a database that was not created for it: test/global-setup.ts makes a scratch database per
       run and hands it over in TEST_DATABASE_URL, and the name it generates is what is checked
       here. A wrong name throws before createApp, before any insert, and before any cleanup. */
    db = pool();
    const target = await db.query<{ db: string; role: string }>(
      'SELECT current_database() AS db, current_user AS role',
    );
    const targetName = target.rows[0]?.db ?? '';
    const targetRole = target.rows[0]?.role ?? '';
    if (!/^gap_api_test_[0-9a-f]+$/.test(targetName) || targetRole !== 'gap') {
      throw new Error(
        `search-hyphen: ${targetName} as ${targetRole} is not this suite's scratch database: refusing to write`,
      );
    }
    safeToWrite = true;

    app = await createApp();

    const existing = await db.query(`SELECT id FROM markets WHERE code = 'AE'`);
    marketWasThere = existing.rowCount !== 0;
    if (marketWasThere) ids.market = existing.rows[0].id;
    else
      await db.query(
        `INSERT INTO markets (id, code, name) VALUES ($1,'AE','United Arab Emirates')`,
        [ids.market],
      );

    await db.query(
      `INSERT INTO transmissions (id, code, type) VALUES ($1,'HYPHEN-CVT','automatic')`,
      [ids.bmwTransmission],
    );
    await db.query(
      `INSERT INTO drivetrains (id, code, name) VALUES ($1,'HYPHEN-AWD','All-wheel drive')`,
      [ids.bmwDrivetrain],
    );

    await vehicle(
      {
        manufacturer: ids.bmwManufacturer,
        brand: ids.bmwBrand,
        model: ids.bmwModel,
        generation: ids.bmwGeneration,
        year: ids.bmwYear,
        trim: ids.bmwTrim,
        configuration: ids.bmwConfiguration,
      },
      'BMW',
      '3 Series',
      '320i',
    );
    /* A second configuration under the same model, so a page of one and a page of the rest
       are both real and the equality is checked across pages, not only on one page. */
    await db.query(`INSERT INTO trims (id, production_year_id, name) VALUES ($1,$2,'330i')`, [
      ids.bmwTrimTwo,
      ids.bmwYear,
    ]);
    await db.query(
      `INSERT INTO vehicle_configurations (id, trim_id, transmission_id, drivetrain_id)
       VALUES ($1,$2,$3,$4)`,
      [ids.bmwConfigurationTwo, ids.bmwTrimTwo, ids.bmwTransmission, ids.bmwDrivetrain],
    );
    await db.query(
      `INSERT INTO translations (id, entity_type, entity_id, field, locale_code, value)
       VALUES ($1,'brand',$2,'name','ar',$3)`,
      [ids.bmwTranslation, ids.bmwBrand, BMW_ARABIC],
    );

    await vehicle(
      {
        manufacturer: ids.mercedesManufacturer,
        brand: ids.mercedesBrand,
        model: ids.mercedesModel,
        generation: ids.mercedesGeneration,
        year: ids.mercedesYear,
        trim: ids.mercedesTrim,
        configuration: ids.mercedesConfiguration,
      },
      'Mercedes-Benz',
      'C-Class',
      'C 200',
    );

    await vehicle(
      {
        manufacturer: ids.nissanManufacturer,
        brand: ids.nissanBrand,
        model: ids.nissanModel,
        generation: ids.nissanGeneration,
        year: ids.nissanYear,
        trim: ids.nissanTrim,
        configuration: ids.nissanConfiguration,
      },
      'Nissan',
      'X-Trail',
      'SV',
    );
  });

  afterAll(async () => {
    /* No statement runs unless the target was proved. If beforeAll threw - a wrong database, a
       failed insert - this is a no-op rather than a delete against a database this spec does not
       own. */
    if (!safeToWrite) return;
    await db.query(`DELETE FROM translations WHERE id = $1`, [ids.bmwTranslation]);
    await db.query(`DELETE FROM vehicle_configurations WHERE id = ANY($1::uuid[])`, [
      [
        ids.bmwConfiguration,
        ids.bmwConfigurationTwo,
        ids.mercedesConfiguration,
        ids.nissanConfiguration,
      ],
    ]);
    await db.query(`DELETE FROM trims WHERE id = ANY($1::uuid[])`, [
      [ids.bmwTrim, ids.bmwTrimTwo, ids.mercedesTrim, ids.nissanTrim],
    ]);
    await db.query(`DELETE FROM production_years WHERE id = ANY($1::uuid[])`, [
      [ids.bmwYear, ids.mercedesYear, ids.nissanYear],
    ]);
    await db.query(`DELETE FROM generations WHERE id = ANY($1::uuid[])`, [
      [ids.bmwGeneration, ids.mercedesGeneration, ids.nissanGeneration],
    ]);
    await db.query(`DELETE FROM vehicle_models WHERE id = ANY($1::uuid[])`, [
      [ids.bmwModel, ids.mercedesModel, ids.nissanModel],
    ]);
    await db.query(`DELETE FROM brands WHERE id = ANY($1::uuid[])`, [
      [ids.bmwBrand, ids.mercedesBrand, ids.nissanBrand],
    ]);
    await db.query(`DELETE FROM manufacturers WHERE id = ANY($1::uuid[])`, [
      [ids.bmwManufacturer, ids.mercedesManufacturer, ids.nissanManufacturer],
    ]);
    await db.query(`DELETE FROM transmissions WHERE id = $1`, [ids.bmwTransmission]);
    await db.query(`DELETE FROM drivetrains WHERE id = $1`, [ids.bmwDrivetrain]);
    /* Only the market this spec created, and only when it created one: the flag is set in the
       same run, by the same code that inserted the row. */
    if (!marketWasThere) {
      await db.query(`DELETE FROM markets WHERE id = $1 AND code = 'AE'`, [ids.market]);
    }
  });

  /** One page of the list search, as the web app asks for it. */
  async function search(query: string, take = 50, page = 1) {
    const res = await request(app.getHttpServer())
      .get(v1(`/vehicles?q=${encodeURIComponent(query)}&take=${take}&skip=${(page - 1) * take}`))
      .expect(200);
    return {
      query,
      ids: (res.body.items as { id: string }[]).map((item) => item.id),
      total: res.body.total as number,
    };
  }

  it('the hyphenated Arabic name returns exactly what the spaced name returns', async () => {
    const spaced = await search(BMW_ARABIC);
    const hyphenated = await search(BMW_ARABIC_HYPHEN);

    for (const answer of [spaced, hyphenated]) {
      console.log(
        `query ${JSON.stringify(answer.query)} on GET /vehicles -> total ${answer.total}, ` +
          `ids ${answer.ids.slice().sort().join(',') || '(none)'}`,
      );
    }

    /* Non-empty first: two empty answers are equal and prove nothing. */
    expect(spaced.ids.length).toBeGreaterThan(0);
    expect(hyphenated.ids.length).toBeGreaterThan(0);
    expect(hyphenated.ids.slice().sort()).toEqual(spaced.ids.slice().sort());
    expect(hyphenated.total).toBe(spaced.total);
  });

  it('the two forms agree page by page, not only on the first page', async () => {
    const take = 1;
    const spacedPages = [await search(BMW_ARABIC, take, 1), await search(BMW_ARABIC, take, 2)];
    const hyphenPages = [
      await search(BMW_ARABIC_HYPHEN, take, 1),
      await search(BMW_ARABIC_HYPHEN, take, 2),
    ];
    const flatten = (pages: { ids: string[] }[]) => pages.flatMap((page) => page.ids).sort();
    console.log(
      `page by page: spaced ${flatten(spacedPages).join(',')} | hyphenated ${flatten(hyphenPages).join(',')}`,
    );
    expect(flatten(spacedPages).length).toBe(2);
    expect(flatten(hyphenPages)).toEqual(flatten(spacedPages));
  });

  it('a Latin hyphen is left alone, and a space does not become one', async () => {
    const mercedes = await search('Mercedes-Benz');
    console.log(
      `query "Mercedes-Benz" -> total ${mercedes.total}, ids ${mercedes.ids.join(',') || '(none)'}`,
    );
    expect(mercedes.ids).toContain(ids.mercedesConfiguration);

    /* The folding must not turn a Latin hyphen into a space: that would make "x trail" find
       "X-Trail", which the catalogue never did and the English search must not start doing. */
    expect(spaceFoldArabicHyphens('mercedes-benz')).toBeNull();
    expect(spaceFoldArabicHyphens('x-trail')).toBeNull();
    expect(spaceFoldArabicHyphens('cr-v')).toBeNull();
    const widened = await search('x trail');
    console.log(`query "x trail" -> total ${widened.total} (must stay 0)`);
    expect(widened.ids).toEqual([]);
  });

  it('a hyphenated name the dictionary knows is read as the name itself', () => {
    expect(spaceFoldArabicHyphens(BMW_ARABIC_HYPHEN)).toBe(BMW_ARABIC);
    expect(spaceFoldArabicHyphens(BMW_ARABIC)).toBeNull();
    /* And the expansion carries both forms, in the order it always carried terms. */
    const expansion = ArabicNormalizer.expandSynonyms(BMW_ARABIC_HYPHEN);
    const spaced = ArabicNormalizer.expandSynonyms(BMW_ARABIC);
    console.log(
      `terms for ${JSON.stringify(BMW_ARABIC_HYPHEN)}: ${JSON.stringify(expansion.terms)} | ` +
        `for ${JSON.stringify(BMW_ARABIC)}: ${JSON.stringify(spaced.terms)}`,
    );
    /* The same terms, not a superset: the hyphenated spelling of a name the dictionary knows
       is read as the name, so nothing is searched beside it and no row can be added. */
    expect(expansion.terms).toEqual(spaced.terms);
    expect(expansion.concepts).toEqual(spaced.concepts);
    expect(expansion.terms).not.toContain(BMW_ARABIC_HYPHEN);
  });

  it('a name the dictionary does not know keeps the spelling it arrived with', () => {
    /* Only a dictionary name is rewritten. An Arabic name that is not in it - a stored name
       that really carries a hyphen included - is left exactly as typed, so the search beside
       it is unchanged. */
    const unknown = ArabicNormalizer.expandSynonyms('اكس-تريل');
    console.log(`terms for "اكس-تريل": ${JSON.stringify(unknown.terms)}`);
    expect(unknown.terms).toEqual(['اكس-تريل']);
  });

  it('a single word the dictionary knows is never rewritten', () => {
    /* The narrowing: only a compound name the dictionary lists as a phrase is read as itself.
       A one-word entry keeps its spelling even with a hyphen forced into it, so nothing the
       dictionary knows as one token changes shape here. */
    const forced = ArabicNormalizer.expandSynonyms('توي-وتا');
    console.log(`terms for "توي-وتا": ${JSON.stringify(forced.terms)}`);
    expect(forced.terms).toEqual(['توي-وتا']);
    expect(ArabicNormalizer.expandSynonyms('تويوتا').terms).toEqual(['toyota', 'تويوتا']);
  });

  it('the request locale does not change which cars come back', async () => {
    const answers = [];
    for (const locale of ['en', 'ar']) {
      const res = await request(app.getHttpServer())
        .get(v1(`/vehicles?q=${encodeURIComponent(BMW_ARABIC_HYPHEN)}&take=50`))
        .set('Accept-Language', locale)
        .expect(200);
      answers.push({
        locale,
        ids: (res.body.items as { id: string }[]).map((item) => item.id).sort(),
        total: res.body.total as number,
      });
    }
    console.log(`locale answers: ${answers.map((a) => `${a.locale}=${a.total}`).join(' ')}`);
    expect(answers[0].ids.length).toBeGreaterThan(0);
    expect(answers[1]).toEqual(answers[0]);
  });
});
