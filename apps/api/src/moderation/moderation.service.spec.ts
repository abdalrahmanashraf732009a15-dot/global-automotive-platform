import { ModerationService } from './moderation.service';
import type { Db } from '../db/db.module';

/**
 * Penalties / gate / offer reports against a fake pool, mirroring the admin
 * moderation and parts specs: SQL shape, parameters, audit rows and the
 * transaction boundaries are the contract.
 */
function fakeDb(handlers: ((sql: string, params: unknown[]) => unknown[])[]) {
  const calls: { sql: string; params: unknown[] }[] = [];
  const run = async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    if (/^(BEGIN|COMMIT|ROLLBACK)/.test(sql) || sql.includes('pg_advisory_xact_lock')) return [];
    const handler = handlers.shift();
    if (!handler) throw new Error(`unexpected query: ${sql}`);
    return handler(sql, params);
  };
  const client = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => ({
      rows: await run(sql, params),
    })),
    release: jest.fn(),
  };
  const db = {
    query: jest.fn(run),
    pool: { connect: jest.fn(async () => client) },
  } as unknown as Db;
  return { db, calls, client };
}

const live =
  (level: string, expires_at: string | null = null) =>
  () => [
    {
      id: 'pen-1',
      level,
      reason: 'spam links',
      starts_at: '2026-12-01T00:00:00Z',
      expires_at,
      revoked_at: null,
    },
  ];

describe('gate (penalty enforcement on posting / offer creation)', () => {
  it('passes a clean user and a warned user (warned = pre-moderate)', async () => {
    const clean = new ModerationService(fakeDb([() => []]).db);
    await expect(clean.gate('u1', 'post')).resolves.toEqual({ warned: false, penalty: null });

    const warned = new ModerationService(fakeDb([live('warn')]).db);
    const out = await warned.gate('u1', 'offer');
    expect(out.warned).toBe(true);
    expect(out.penalty?.level).toBe('warn');
  });

  it('refuses a suspended user with USER_SUSPENDED and the expiry', async () => {
    const svc = new ModerationService(fakeDb([live('suspend', '2027-01-07T00:00:00Z')]).db);
    await expect(svc.gate('u1', 'post')).rejects.toMatchObject({
      response: { code: 'USER_SUSPENDED', level: 'suspend', expiresAt: '2027-01-07T00:00:00Z' },
    });
  });

  it('refuses a banned user with USER_BANNED, ban outranking warn', async () => {
    const svc = new ModerationService(
      fakeDb([
        () => [
          {
            id: 'w',
            level: 'warn',
            reason: 'r',
            starts_at: '2026-12-01',
            expires_at: null,
            revoked_at: null,
          },
          {
            id: 'b',
            level: 'ban',
            reason: 'r',
            starts_at: '2026-12-01',
            expires_at: null,
            revoked_at: null,
          },
        ],
      ]).db,
    );
    await expect(svc.gate('u1', 'comment')).rejects.toMatchObject({
      response: { code: 'USER_BANNED' },
    });
  });
});

describe('createPenalty / revokePenalty', () => {
  it('issues a suspension with default 7-day expiry, audits, suggests escalation', async () => {
    const { db, calls } = fakeDb([
      () => [{ id: 'u1' }],
      () => [{ n: 1 }],
      (_sql, params) => [
        { id: 'pen-1', user_id: params[0], level: params[1], expires_at: params[4] },
      ],
      () => [],
    ]);
    const svc = new ModerationService(db);
    const before = Date.now();
    const out = (await svc.createPenalty(
      'mod-1',
      { userId: 'u1', level: 'suspend', reason: 'spam links' },
      '1.2.3.4',
    )) as { expires_at: Date; suggestedLevel: string };
    const days = (out.expires_at.getTime() - before) / 864e5;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
    expect(out.suggestedLevel).toBe('suspend');
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'SELECT',
      'SELECT',
      'SELECT',
      'INSERT',
      'INSERT',
      'COMMIT',
    ]);
    // Role lock before penalty lock, both before the eligibility read.
    expect(calls[1].params[0]).toBe('vision:admin-roles');
    expect(calls[2].params[0]).toBe('vision:user-penalty:u1');
    expect(calls[6].sql).toContain('INSERT INTO audit_logs');
    expect(calls[6].params[1]).toBe('admin.moderation.penalty_suspend');
    expect(JSON.parse(calls[6].params[4] as string).ip_sha256).not.toContain('1.2.3.4');
  });

  it('refuses self-penalty and unknown users', async () => {
    const svc = new ModerationService(fakeDb([]).db);
    await expect(
      svc.createPenalty('mod-1', { userId: 'mod-1', level: 'warn', reason: 'x y z' }, ''),
    ).rejects.toMatchObject({ response: { code: 'SELF_PENALTY' } });

    const { db, calls } = fakeDb([() => []]);
    await expect(
      new ModerationService(db).createPenalty(
        'mod-1',
        { userId: 'ghost', level: 'warn', reason: 'spam' },
        '',
      ),
    ).rejects.toMatchObject({ response: { code: 'USER_NOT_FOUND' } });
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'SELECT',
      'SELECT',
      'ROLLBACK',
    ]);
  });

  it('revokes a live penalty with audit; a revoked one refuses', async () => {
    const { db, calls } = fakeDb([
      () => [
        {
          id: 'pen-1',
          user_id: 'u1',
          level: 'suspend',
          reason: 'spam',
          starts_at: new Date(Date.now() - 864e5).toISOString(),
          expires_at: new Date(Date.now() + 864e5).toISOString(),
          revoked_at: null,
        },
      ],
      () => [{ id: 'pen-1', level: 'suspend', revoked_at: new Date().toISOString() }],
      () => [],
    ]);
    const svc = new ModerationService(db);
    await svc.revokePenalty('mod-1', 'pen-1', 'appeal accepted', '');
    expect(calls[3].sql).toContain('SET revoked_at = now()');
    expect(calls[4].params[1]).toBe('admin.moderation.penalty_revoked');

    const dead = fakeDb([
      () => [
        {
          id: 'pen-1',
          user_id: 'u1',
          level: 'warn',
          reason: 'spam',
          starts_at: '2026-12-01',
          expires_at: null,
          revoked_at: '2026-12-02',
        },
      ],
    ]);
    await expect(
      new ModerationService(dead.db).revokePenalty('mod-1', 'pen-1', 'again', ''),
    ).rejects.toMatchObject({ response: { code: 'INVALID_TRANSITION' } });
  });

  it('a moderator cannot penalize staff, nor revoke a staff penalty', async () => {
    const create = fakeDb([
      () => [{ id: 'admin-1', actor_is_admin: false, target_is_staff: true }],
    ]);
    await expect(
      new ModerationService(create.db).createPenalty(
        'mod-1',
        { userId: 'admin-1', level: 'ban', reason: 'coup' },
        '',
      ),
    ).rejects.toMatchObject({ response: { code: 'STAFF_PENALTY' } });

    const revoke = fakeDb([
      () => [
        {
          id: 'pen-1',
          user_id: 'admin-1',
          level: 'ban',
          reason: 'x',
          starts_at: new Date(Date.now() - 864e5).toISOString(),
          expires_at: null,
          revoked_at: null,
          actor_is_admin: false,
          owner_is_staff: true,
        },
      ],
    ]);
    await expect(
      new ModerationService(revoke.db).revokePenalty('mod-1', 'pen-1', 'appeal', ''),
    ).rejects.toMatchObject({ response: { code: 'STAFF_PENALTY' } });
  });

  it('listPenalties defaults to the active set', async () => {
    const { db, calls } = fakeDb([() => [{ count: '1' }], () => [{ id: 'pen-1' }]]);
    const out = await new ModerationService(db).listPenalties({});
    expect(out.total).toBe(1);
    expect(calls[0].sql).toContain('revoked_at IS NULL');
    expect(calls[0].sql).toContain('expires_at > now()');
    expect(calls[1].params).toEqual([25, 0]);
  });
});

describe('part-offer reports (بلاغات عروض)', () => {
  const visibleOffer = () => [{ seller_user_id: 'dealer-1' }];

  it('creates an open report on a live offer', async () => {
    const { db, calls } = fakeDb([
      () => [],
      visibleOffer,
      (_sql, params) => [{ id: 'rep-1', offer_id: params[0], category: params[2], status: 'open' }],
    ]);
    const out = (await new ModerationService(db).createOfferReport('buyer-1', 'offer-1', {
      category: 'scam',
      reason: 'طلب تحويل قبل الاستلام',
    })) as { status: string };
    expect(out.status).toBe('open');
    expect(calls[1].sql).toContain("o.status = 'published'");
    expect(calls[1].sql).toContain("s.status = 'approved'");
    expect(calls[1].sql).toContain('FROM user_penalties up');
    expect(calls[2].sql).toContain('INSERT INTO part_offer_reports');
  });

  it('refuses own-offer, invisible-offer and duplicate open reports', async () => {
    const own = fakeDb([() => [], visibleOffer]);
    await expect(
      new ModerationService(own.db).createOfferReport('dealer-1', 'offer-1', {
        category: 'other',
        reason: 'mine',
      }),
    ).rejects.toMatchObject({ response: { code: 'OWN_OFFER' } });

    const gone = fakeDb([() => [], () => []]);
    await expect(
      new ModerationService(gone.db).createOfferReport('buyer-1', 'offer-x', {
        category: 'other',
        reason: 'gone',
      }),
    ).rejects.toThrow('offer not found');

    const dup = fakeDb([
      () => [],
      visibleOffer,
      () => {
        throw Object.assign(new Error('unique'), { code: '23505' });
      },
    ]);
    await expect(
      new ModerationService(dup.db).createOfferReport('buyer-1', 'offer-1', {
        category: 'scam',
        reason: 'again',
      }),
    ).rejects.toMatchObject({ response: { code: 'OFFER_REPORT_EXISTS' } });
  });

  it('resolves with offer suspension and audit in one transaction', async () => {
    const { db, calls } = fakeDb([
      () => [{ status: 'open', offer_id: 'offer-1' }],
      () => [{ status: 'published' }],
      () => [],
      () => [],
      () => [],
    ]);
    const out = await new ModerationService(db).resolveOfferReport(
      'mod-1',
      'rep-1',
      { action: 'resolved', comment: 'confirmed scam', suspendOffer: true },
      '',
    );
    expect(out).toMatchObject({
      status: 'resolved',
      reason: 'resolved',
      resolution_reason: 'resolved',
      comment: 'confirmed scam',
      resolution_comment: 'confirmed scam',
      offer_suspended: true,
    });
    expect(calls[4].params).toEqual(['rep-1', 'resolved', 'mod-1', 'confirmed scam']);
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'SELECT',
      'UPDATE',
      'UPDATE',
      'INSERT',
      'COMMIT',
    ]);
    expect(calls[3].sql).toContain("SET status = 'suspended'");
    expect(calls[5].params[1]).toBe('admin.moderation.offer_report_resolved');
    expect(JSON.parse(calls[5].params[4] as string)).toMatchObject({
      offer_id: 'offer-1',
      offer_suspended: true,
    });
  });

  it('dismisses without touching the offer; closed reports refuse', async () => {
    const { db, calls } = fakeDb([
      () => [{ status: 'open', offer_id: 'offer-1' }],
      () => [],
      () => [],
    ]);
    const out = await new ModerationService(db).resolveOfferReport(
      'mod-1',
      'rep-1',
      { action: 'dismissed', suspendOffer: true },
      '',
    );
    expect(out.offer_suspended).toBe(false);
    expect(out.reason).toBe('dismissed');
    expect(out.comment).toBeNull();
    expect(calls[2].params).toEqual(['rep-1', 'dismissed', 'mod-1', null]);
    expect(calls.some((c) => c.sql.includes('UPDATE part_offers'))).toBe(false);

    const closed = fakeDb([() => [{ status: 'resolved', offer_id: 'offer-1' }]]);
    await expect(
      new ModerationService(closed.db).resolveOfferReport(
        'mod-1',
        'rep-1',
        { action: 'dismissed' },
        '',
      ),
    ).rejects.toMatchObject({ response: { code: 'INVALID_TRANSITION' } });
    expect(closed.calls.map((c) => c.sql.split(' ')[0])).toEqual(['BEGIN', 'SELECT', 'ROLLBACK']);
  });

  it('listOfferReports defaults to the open queue, oldest first', async () => {
    const { db, calls } = fakeDb([() => [{ count: '2' }], () => [{ id: 'rep-1' }]]);
    const out = await new ModerationService(db).listOfferReports({});
    expect(out.total).toBe(2);
    expect(calls[0].params).toEqual(['open']);
    expect(calls[1].sql).toContain('JOIN part_offers');
    expect(calls[1].sql).toContain('ORDER BY r.created_at ASC');
    expect(calls[1].params).toEqual(['open', 25, 0]);
  });
});

describe('spam assessment queries', () => {
  it('assessCommunity counts rate and normalized duplicates from recent content', async () => {
    const now = new Date().toISOString();
    const { db } = fakeDb([
      () => [
        { body: 'أحلى عربية!', created_at: now },
        { body: 'بوست تاني', created_at: now },
        { body: 'تالت', created_at: now },
      ],
    ]);
    const verdict = await new ModerationService(db).assessCommunity('u1', 'احلي عربيه', false);
    // duplicate (60) + frequent posting (35) -> held
    expect(verdict.held).toBe(true);
    expect(verdict.reasons).toEqual(
      expect.arrayContaining(['duplicate_content', 'frequent_posting']),
    );
  });

  it('assessOffer excludes the offer being submitted from its own duplicate count', async () => {
    const { db, calls } = fakeDb([() => [{ recent: 0, duplicates: 0 }]]);
    const verdict = await new ModerationService(db).assessOffer(
      'seller-1',
      'بوجيهات NGK',
      'f'.repeat(64),
      false,
      'offer-1',
    );
    expect(verdict.held).toBe(false);
    expect(calls[0].sql).toContain('o.id <> $4');
    expect(calls[0].params[3]).toBe('offer-1');
  });
});

describe('penalty gate on reports', () => {
  it('a banned account cannot report an offer', async () => {
    const { db } = fakeDb([live('ban')]);
    await expect(
      new ModerationService(db).createOfferReport('buyer-1', 'offer-1', {
        category: 'scam',
        reason: 'flood',
      }),
    ).rejects.toMatchObject({ response: { code: 'USER_BANNED' } });
  });
});
