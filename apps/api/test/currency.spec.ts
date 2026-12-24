import { INestApplication } from '@nestjs/common';
import { Pool } from 'pg';
import request from 'supertest';
import { CurrencyService } from '../src/currency/currency.service';
import { createApp, pool, v1 } from './helpers';

/**
 * M2 WP14, migration 0013. Every figure asserted here is read from the database
 * this run migrated: the test asks exchange_rates for the rate and then asserts
 * the API returned that same rate. Nothing in this file states a rate of its
 * own, so a wrong seed cannot pass by agreeing with a copy of itself.
 */
describe('currencies', () => {
  let app: INestApplication;
  let db: Pool;
  let service: CurrencyService;

  beforeAll(async () => {
    app = await createApp();
    db = pool();
    service = app.get(CurrencyService);
  }, 120_000);

  afterAll(async () => {
    await db.end();
    await app.close();
  });

  const http = () => app.getHttpServer();

  async function storedRate(base: string, quote: string): Promise<number> {
    const { rows } = await db.query<{ rate: string }>(
      `SELECT rate FROM exchange_rates WHERE base_code = $1 AND quote_code = $2
       ORDER BY fetched_at DESC LIMIT 1`,
      [base, quote],
    );
    expect(rows).toHaveLength(1);
    return Number(rows[0].rate);
  }

  it('lists the five currencies with their Arabic and English names', async () => {
    const res = await request(http()).get(v1('/currencies')).expect(200);
    const codes = res.body.currencies.map((c: { code: string }) => c.code);
    expect(codes).toEqual(['AED', 'EGP', 'EUR', 'SAR', 'USD']);

    const egp = res.body.currencies.find((c: { code: string }) => c.code === 'EGP');
    expect(egp).toEqual({
      code: 'EGP',
      nameEn: 'Egyptian Pound',
      nameAr: 'جنيه مصري',
      symbol: 'ج.م',
      decimalPlaces: 2,
    });
    for (const c of res.body.currencies) {
      expect(c.nameEn).toBeTruthy();
      expect(c.nameAr).toBeTruthy();
      expect(c.symbol).toBeTruthy();
    }
  });

  it('converts 100 EGP to SAR with the rate the table holds', async () => {
    const rate = await storedRate('EGP', 'SAR');
    const res = await request(http())
      .get(v1('/currencies/convert'))
      .query({ amount: 100, from: 'EGP', to: 'SAR' })
      .expect(200);

    expect(res.body).toMatchObject({
      originalAmount: 100,
      from: 'EGP',
      to: 'SAR',
      rate,
      rateSource: 'open.er-api.com',
    });
    // Two decimal places, because that is what SAR stores.
    expect(res.body.amount).toBe(Math.round(100 * rate * 100) / 100);
    expect(res.body.rateFetchedAt).toBe(new Date(res.body.rateFetchedAt).toISOString());
  });

  it('accepts a lowercase code and answers from the same row', async () => {
    const rate = await storedRate('EGP', 'SAR');
    const res = await request(http())
      .get(v1('/currencies/convert'))
      .query({ amount: 100, from: 'egp', to: 'sar' })
      .expect(200);
    expect(res.body.rate).toBe(rate);
    expect(res.body.from).toBe('EGP');
  });

  it('refuses a currency the table does not hold, and names it', async () => {
    const res = await request(http())
      .get(v1('/currencies/convert'))
      .query({ amount: 100, from: 'EGP', to: 'GBP' })
      .expect(404);
    expect(res.body.code).toBe('CURRENCY_NOT_FOUND');
    expect(res.body.message).toContain('GBP');
  });

  it('refuses a pair with no stored rate, and names the pair', async () => {
    // No inverse rows are seeded: SAR -> EGP is genuinely absent.
    const { rows } = await db.query('SELECT 1 FROM exchange_rates WHERE base_code = $1', ['SAR']);
    expect(rows.length).toBeGreaterThan(0);
    const res = await request(http())
      .get(v1('/currencies/convert'))
      .query({ amount: 100, from: 'SAR', to: 'EGP' })
      .expect(404);
    expect(res.body.code).toBe('EXCHANGE_RATE_NOT_FOUND');
    expect(res.body.message).toContain('SAR -> EGP');
  });

  it('answers a same-currency conversion with a rate of 1 and no source', async () => {
    const res = await request(http())
      .get(v1('/currencies/convert'))
      .query({ amount: 100, from: 'EGP', to: 'EGP' })
      .expect(200);
    expect(res.body).toMatchObject({ amount: 100, rate: 1, rateFetchedAt: null, rateSource: null });
  });

  it('refuses a negative or missing amount before touching the database', async () => {
    const negative = await request(http())
      .get(v1('/currencies/convert'))
      .query({ amount: -1, from: 'EGP', to: 'SAR' })
      .expect(400);
    expect(negative.body.code).toBe('VALIDATION_FAILED');
    const missing = await request(http())
      .get(v1('/currencies/convert'))
      .query({ from: 'EGP', to: 'SAR' })
      .expect(400);
    expect(missing.body.code).toBe('VALIDATION_FAILED');
  });

  it('updateRate appends a quote, and the newest one wins', async () => {
    const before = await storedRate('EGP', 'AED');
    const { rows: countBefore } = await db.query<{ n: string }>(
      'SELECT count(*) AS n FROM exchange_rates WHERE base_code = $1 AND quote_code = $2',
      ['EGP', 'AED'],
    );

    const written = await service.updateRate('egp', 'aed', 0.07, 'test-suite');
    expect(written).toBe(0.07);

    const res = await request(http())
      .get(v1('/currencies/convert'))
      .query({ amount: 100, from: 'EGP', to: 'AED' })
      .expect(200);
    expect(res.body.rate).toBe(0.07);
    expect(res.body.amount).toBe(7);
    expect(res.body.rateSource).toBe('test-suite');

    // The older quote is still there: the history is what makes an old conversion reproducible.
    const { rows: countAfter } = await db.query<{ n: string }>(
      'SELECT count(*) AS n FROM exchange_rates WHERE base_code = $1 AND quote_code = $2',
      ['EGP', 'AED'],
    );
    expect(Number(countAfter[0].n)).toBe(Number(countBefore[0].n) + 1);
    const { rows: older } = await db.query<{ rate: string }>(
      `SELECT rate FROM exchange_rates WHERE base_code = $1 AND quote_code = $2
       ORDER BY fetched_at ASC LIMIT 1`,
      ['EGP', 'AED'],
    );
    expect(Number(older[0].rate)).toBe(before);
  });

  it('updateRate refuses an unknown currency, a zero rate and a blank source', async () => {
    await expect(service.updateRate('EGP', 'GBP', 0.5, 'test-suite')).rejects.toMatchObject({
      response: { code: 'CURRENCY_NOT_FOUND' },
    });
    await expect(service.updateRate('EGP', 'SAR', 0, 'test-suite')).rejects.toMatchObject({
      response: { code: 'RATE_INVALID' },
    });
    await expect(service.updateRate('EGP', 'SAR', 0.069321, '  ')).rejects.toMatchObject({
      response: { code: 'RATE_SOURCE_REQUIRED' },
    });
    await expect(service.updateRate('EGP', 'EGP', 1, 'test-suite')).rejects.toMatchObject({
      response: { code: 'RATE_SAME_CURRENCY' },
    });
  });
});
