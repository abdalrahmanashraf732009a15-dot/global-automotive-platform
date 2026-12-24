import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import type { ConversionResult, CurrencyItem } from './currency.dto';

interface CurrencyRow {
  code: string;
  name_en: string;
  name_ar: string;
  symbol: string;
  decimal_places: number;
}

interface RateRow {
  rate: string;
  fetched_at: Date;
  source: string;
}

/** Rounds to a currency's own number of decimal places without binary drift. */
function roundTo(value: number, decimalPlaces: number): number {
  const factor = 10 ** decimalPlaces;
  return Math.round(value * factor) / factor;
}

/**
 * Currency reads and conversions (M2 WP14, migration 0013).
 *
 * Every rate comes from exchange_rates. Nothing here holds a rate in code, and
 * no conversion falls back to a built-in figure: if the table has no rate for a
 * pair, the request fails and says which pair is missing. That is deliberate —
 * a made-up rate would price a car in a currency nobody quoted.
 */
@Injectable()
export class CurrencyService {
  constructor(private readonly db: Db) {}

  async list(): Promise<CurrencyItem[]> {
    const rows = await this.db.query<CurrencyRow>(
      `SELECT code, name_en, name_ar, symbol, decimal_places
       FROM currencies ORDER BY code`,
    );
    return rows.map((r) => ({
      code: r.code,
      nameEn: r.name_en,
      nameAr: r.name_ar,
      symbol: r.symbol,
      decimalPlaces: r.decimal_places,
    }));
  }

  async convert(amount: number, from: string, to: string): Promise<ConversionResult> {
    if (!Number.isFinite(amount) || amount < 0) {
      throw new BadRequestException({
        code: 'AMOUNT_INVALID',
        message: 'amount must be a number greater than or equal to zero',
      });
    }
    const base = from.trim().toUpperCase();
    const quote = to.trim().toUpperCase();
    const known = await this.knownCurrencies([base, quote]);

    if (base === quote) {
      return {
        amount: roundTo(amount, known.get(base) as number),
        originalAmount: amount,
        from: base,
        to: quote,
        rate: 1,
        rateFetchedAt: null,
        rateSource: null,
      };
    }

    const rows = await this.db.query<RateRow>(
      `SELECT rate, fetched_at, source FROM exchange_rates
       WHERE base_code = $1 AND quote_code = $2
       ORDER BY fetched_at DESC LIMIT 1`,
      [base, quote],
    );
    const row = rows[0];
    if (!row) {
      throw new NotFoundException({
        code: 'EXCHANGE_RATE_NOT_FOUND',
        message: `No exchange rate stored for ${base} -> ${quote}. Add one with updateRate() before converting.`,
      });
    }

    const rate = Number(row.rate);
    return {
      amount: roundTo(amount * rate, known.get(quote) as number),
      originalAmount: amount,
      from: base,
      to: quote,
      rate,
      rateFetchedAt: row.fetched_at.toISOString(),
      rateSource: row.source,
    };
  }

  /**
   * Appends a quote. The previous rows stay: the history is what makes an old
   * conversion reproducible, so this inserts and never updates.
   */
  async updateRate(base: string, quote: string, rate: number, source = 'manual'): Promise<number> {
    const from = base.trim().toUpperCase();
    const to = quote.trim().toUpperCase();
    await this.knownCurrencies([from, to]);

    if (from === to) {
      throw new BadRequestException({
        code: 'RATE_SAME_CURRENCY',
        message: `A rate from ${from} to itself is always 1 and is not stored`,
      });
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      throw new BadRequestException({
        code: 'RATE_INVALID',
        message: 'rate must be a number greater than zero',
      });
    }
    if (source.trim() === '') {
      throw new BadRequestException({
        code: 'RATE_SOURCE_REQUIRED',
        message: 'source is required: a rate without a source cannot be cited',
      });
    }

    const rows = await this.db.query<RateRow>(
      `INSERT INTO exchange_rates (base_code, quote_code, rate, source)
       VALUES ($1, $2, $3, $4)
       RETURNING rate, fetched_at, source`,
      [from, to, rate, source.trim()],
    );
    return Number(rows[0].rate);
  }

  /** Maps code -> decimal_places, refusing the whole call if one code is unknown. */
  private async knownCurrencies(codes: string[]): Promise<Map<string, number>> {
    const wanted = [...new Set(codes)];
    const rows = await this.db.query<{ code: string; decimal_places: number }>(
      'SELECT code, decimal_places FROM currencies WHERE code = ANY($1::varchar[])',
      [wanted],
    );
    const found = new Map(rows.map((r) => [r.code, r.decimal_places]));
    const missing = wanted.filter((c) => !found.has(c));
    if (missing.length > 0) {
      throw new NotFoundException({
        code: 'CURRENCY_NOT_FOUND',
        message: `Unknown currency: ${missing.join(', ')}. GET /currencies lists the codes this platform knows.`,
      });
    }
    return found;
  }
}
