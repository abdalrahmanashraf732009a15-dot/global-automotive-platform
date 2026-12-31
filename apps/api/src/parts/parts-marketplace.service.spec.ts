import { PartsMarketplaceService } from './parts-marketplace.service';
import type { Db } from '../db/db.module';

/**
 * Lifecycle actions against a fake Db: the SQL text and parameters are the
 * contract here (buyer reads excluding expired offers are covered by the
 * `expires_at > now()` clauses asserted below and in the e2e parts spec).
 */
function fakeDb(handlers: ((sql: string, params: unknown[]) => unknown[])[]) {
  const calls: { sql: string; params: unknown[] }[] = [];
  let next = 0;
  const query = jest.fn(async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    if (/^(BEGIN|COMMIT|ROLLBACK)/.test(sql)) return [];
    const handler = handlers[next++];
    if (!handler) throw new Error(`unexpected query: ${sql}`);
    return handler(sql, params);
  });
  const client = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => ({
      rows: await query(sql, params),
    })),
    release: jest.fn(),
  };
  const db = { query, pool: { connect: jest.fn(async () => client) } } as unknown as Db;
  return { db, calls };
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

describe('review decisions write audit_logs in the same transaction', () => {
  const inReview =
    (sellerStatus = 'approved', oem: string | null = '12345') =>
    () => [
      { status: 'in_review', definition_id: 'def-1', seller_status: sellerStatus, oem_number: oem },
    ];

  it('approve publishes, raises trust and audits parts.offer.approve', async () => {
    const { db, calls } = fakeDb([
      inReview(),
      () => [{ id: 'offer-1', status: 'published' }],
      () => [],
      () => [],
    ]);
    const svc = new PartsMarketplaceService(db);
    const out = (await svc.review('rev-1', 'offer-1', {
      action: 'approve',
      oemChecked: true,
      note: 'checked',
    })) as { status: string };
    expect(out.status).toBe('published');
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'UPDATE',
      'UPDATE',
      'INSERT',
      'COMMIT',
    ]);
    expect(calls[1].sql).toContain('FOR UPDATE OF o');
    expect(calls[3].sql).toContain('UPDATE part_fitments');
    expect(calls[3].params[1]).toBe('oem');
    expect(calls[4].sql).toContain('INSERT INTO audit_logs');
    expect(calls[4].params.slice(0, 4)).toEqual([
      'rev-1',
      'parts.offer.approve',
      'part_offers',
      'offer-1',
    ]);
    expect(JSON.parse(calls[4].params[4] as string)).toMatchObject({
      before: 'in_review',
      after: 'published',
      trust_level: 'oem',
      oem_checked: true,
      note: 'checked',
    });
  });

  it('reject returns to draft and audits parts.offer.reject', async () => {
    const { db, calls } = fakeDb([
      inReview(),
      () => [{ id: 'offer-1', status: 'draft', review_note: 'blurry photo' }],
      () => [],
    ]);
    const svc = new PartsMarketplaceService(db);
    await svc.review('rev-1', 'offer-1', { action: 'reject', note: 'blurry photo' });
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'UPDATE',
      'INSERT',
      'COMMIT',
    ]);
    expect(calls[3].params[1]).toBe('parts.offer.reject');
    expect(JSON.parse(calls[3].params[4] as string)).toMatchObject({
      before: 'in_review',
      after: 'draft',
    });
  });

  it('a refused approve rolls back and writes no audit row', async () => {
    const { db, calls } = fakeDb([inReview('pending')]);
    const svc = new PartsMarketplaceService(db);
    await expect(svc.review('rev-1', 'offer-1', { action: 'approve' })).rejects.toThrow(
      'dealer is not approved yet',
    );
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual(['BEGIN', 'SELECT', 'ROLLBACK']);
  });

  it('dealer approve/suspend audit with before and after status', async () => {
    for (const [action, next, auditAction] of [
      ['approve', 'approved', 'parts.dealer.approve'],
      ['suspend', 'suspended', 'parts.dealer.suspend'],
    ] as const) {
      const { db, calls } = fakeDb([
        () => [{ status: 'pending' }],
        () => [{ id: 'seller-1', slug: 's', display_name: 'S', status: next }],
        () => [],
      ]);
      const svc = new PartsMarketplaceService(db);
      const out = (await svc.reviewDealer('rev-1', 'seller-1', action)) as { status: string };
      expect(out.status).toBe(next);
      expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
        'BEGIN',
        'SELECT',
        'UPDATE',
        'INSERT',
        'COMMIT',
      ]);
      expect(calls[3].params.slice(0, 4)).toEqual(['rev-1', auditAction, 'sellers', 'seller-1']);
      expect(JSON.parse(calls[3].params[4] as string)).toEqual({
        before: 'pending',
        after: next,
      });
    }
  });

  it('a missing dealer rolls back with no audit row', async () => {
    const { db, calls } = fakeDb([() => []]);
    const svc = new PartsMarketplaceService(db);
    await expect(svc.reviewDealer('rev-1', 'seller-x', 'approve')).rejects.toThrow(
      'dealer not found',
    );
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual(['BEGIN', 'SELECT', 'ROLLBACK']);
  });
});
