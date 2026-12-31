import { PartsMarketplaceService } from './parts-marketplace.service';
import type { Db } from '../db/db.module';

/**
 * Lifecycle actions against a fake Db: the SQL text and parameters are the
 * contract here (buyer reads excluding expired offers are covered by the
 * `expires_at > now()` clauses asserted below and in the e2e parts spec).
 */
function fakeDb(handlers: ((sql: string, params: unknown[]) => unknown[])[]) {
  const calls: { sql: string; params: unknown[] }[] = [];
  const query = jest.fn(async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    const handler = handlers[calls.length - 1];
    if (!handler) throw new Error(`unexpected query: ${sql}`);
    return handler(sql, params);
  });
  return { db: { query } as unknown as Db, calls };
}

const seller = () => [{ id: 'seller-1', status: 'approved' }];

describe('confirmAvailability («لسه متوفرة»)', () => {
  it('restarts the 30-day clock for a live published offer', async () => {
    const future = new Date(Date.now() + 5 * 864e5).toISOString();
    const { db, calls } = fakeDb([
      seller,
      () => [{ id: 'offer-1', status: 'published', definition_id: 'def-1', expires_at: future }],
      (_sql, params) => [
        { id: 'offer-1', status: 'published', last_confirmed_at: params[1], expires_at: params[2] },
      ],
    ]);
    const svc = new PartsMarketplaceService(db);
    const before = Date.now();
    const out = (await svc.confirmAvailability('user-1', 'offer-1')) as {
      expires_at: Date;
    };
    const ttlDays = (out.expires_at.getTime() - before) / 864e5;
    expect(ttlDays).toBeGreaterThan(29.9);
    expect(ttlDays).toBeLessThan(30.1);
    // The update itself refuses a row that expired or was swept mid-request.
    expect(calls[2].sql).toContain("status = 'published' AND expires_at > now()");
  });

  it('does not resurrect a published offer whose window already passed', async () => {
    const past = new Date(Date.now() - 1000).toISOString();
    const { db, calls } = fakeDb([
      seller,
      () => [{ id: 'offer-1', status: 'published', definition_id: 'def-1', expires_at: past }],
      () => [{ id: 'offer-1', status: 'in_review' }],
    ]);
    const svc = new PartsMarketplaceService(db);
    const out = (await svc.confirmAvailability('user-1', 'offer-1')) as { status: string };
    expect(out.status).toBe('in_review');
    expect(calls[2].sql).toContain("status = 'in_review'");
    expect(calls[2].sql).not.toContain('expires_at =');
  });

  it('refuses to confirm a draft or sold offer', async () => {
    for (const status of ['draft', 'sold', 'suspended', 'in_review']) {
      const { db } = fakeDb([
        seller,
        () => [{ id: 'offer-1', status, definition_id: 'def-1', expires_at: null }],
      ]);
      const svc = new PartsMarketplaceService(db);
      await expect(svc.confirmAvailability('user-1', 'offer-1')).rejects.toThrow(
        `cannot confirm availability from ${status}`,
      );
    }
  });
});

describe('markSold («اتباعت»)', () => {
  it('marks a published offer sold and zeroes the quantity', async () => {
    const { db, calls } = fakeDb([
      seller,
      () => [
        {
          id: 'offer-1',
          status: 'published',
          definition_id: 'def-1',
          expires_at: new Date(Date.now() + 864e5).toISOString(),
        },
      ],
      () => [{ id: 'offer-1', status: 'sold', sold_at: new Date() }],
    ]);
    const svc = new PartsMarketplaceService(db);
    const out = (await svc.markSold('user-1', 'offer-1')) as { status: string };
    expect(out.status).toBe('sold');
    expect(calls[2].sql).toContain("status = 'sold'");
    expect(calls[2].sql).toContain('quantity = 0');
  });

  it('still records sold after expiry, sweep or no sweep', async () => {
    const { db } = fakeDb([
      seller,
      () => [{ id: 'offer-1', status: 'expired', definition_id: 'def-1', expires_at: null }],
      () => [{ id: 'offer-1', status: 'sold', sold_at: new Date() }],
    ]);
    const svc = new PartsMarketplaceService(db);
    await expect(svc.markSold('user-1', 'offer-1')).resolves.toMatchObject({ status: 'sold' });
  });

  it('refuses sold from draft and from sold itself', async () => {
    for (const status of ['draft', 'sold', 'in_review', 'suspended']) {
      const { db } = fakeDb([
        seller,
        () => [{ id: 'offer-1', status, definition_id: 'def-1', expires_at: null }],
      ]);
      const svc = new PartsMarketplaceService(db);
      await expect(svc.markSold('user-1', 'offer-1')).rejects.toThrow(
        `cannot mark sold from ${status}`,
      );
    }
  });
});

describe('expireStale (the scheduled sweep)', () => {
  it('moves only published offers past their window to expired', async () => {
    const { db, calls } = fakeDb([() => [{ id: 'a' }, { id: 'b' }]]);
    const svc = new PartsMarketplaceService(db);
    await expect(svc.expireStale()).resolves.toEqual({ expired: 2 });
    expect(calls[0].sql).toContain("SET status = 'expired'");
    expect(calls[0].sql).toContain("status = 'published' AND expires_at <= now()");
  });

  it('buyer search excludes expired offers even before the sweep runs', async () => {
    const { db, calls } = fakeDb([() => []]);
    const svc = new PartsMarketplaceService(db);
    await svc.search({});
    expect(calls[0].sql).toContain("o.status = 'published'");
    expect(calls[0].sql).toContain('o.expires_at > now()');
  });
});
