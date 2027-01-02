import { CommunityPhotoController, sniffImageExt } from './community-photo.controller';
import { CommunityService } from './community.service';

describe('CommunityService', () => {
  const calls: unknown[][] = [];
  let penaltyRows: unknown[] = [];
  const db = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => {
      calls.push([sql, params]);
      if (sql.includes('FROM user_penalties')) return penaltyRows;
      if (sql.includes('UNION ALL')) return [];
      if (sql.includes('INSERT INTO community_posts'))
        return [{ id: 'p9', body: params[1], status: params[4] }];
      if (sql.includes('SELECT id, user_id')) return [{ id: 'p1', user_id: 'u1' }];
      if (sql.includes('count(*)::int AS n')) return [{ n: 3 }];
      if (sql.includes('AS total')) return [{ total: 41 }];
      if (sql.includes('LIMIT $1 OFFSET $2')) return [{ id: 'a' }, { id: 'b' }];
      if (sql.includes('WHERE p.id = $1')) return [{ id: 'p1', body: 'بوست' }];
      return [{ id: 'x', email: params[0], status: 'subscribed' }];
    }),
  };
  const svc = new CommunityService(db as never);

  it('holds an external-image post for moderation instead of publishing it', async () => {
    const out = (await svc.create(
      'u1',
      'عربيتي',
      'https://x.example.test/y.jpg',
      'صورة',
    )) as unknown as {
      status: string;
      heldForReview: boolean;
    };
    expect(out).toMatchObject({ status: 'held', heldForReview: true });
    expect(calls.at(-1)?.[1]).toEqual([
      'u1',
      'عربيتي',
      'https://x.example.test/y.jpg',
      'صورة',
      'held',
      0,
      '["external_image_review"]',
    ]);
  });
  it('holds a many-links post for pre-moderation instead of publishing it', async () => {
    const out = (await svc.create('u1', 'اشتري www.a.com و www.b.com و www.c.com')) as unknown as {
      status: string;
      heldForReview: boolean;
      spamReasons: string[];
    };
    expect(out.status).toBe('held');
    expect(out.heldForReview).toBe(true);
    expect(out.spamReasons).toContain('many_links');
    expect(calls.at(-1)?.[0] as string).toContain("CASE WHEN $5::varchar = 'held'");
  });
  it('refuses posting while suspended', async () => {
    penaltyRows = [
      {
        id: 'pen-1',
        level: 'suspend',
        reason: 'spam',
        starts_at: '2026-12-01T00:00:00Z',
        expires_at: '2999-01-01T00:00:00Z',
        revoked_at: null,
      },
    ];
    await expect(svc.create('u1', 'بوست')).rejects.toMatchObject({
      response: { code: 'USER_SUSPENDED' },
    });
    penaltyRows = [];
  });
  it('serialises spam assessment and insert per author', async () => {
    const order: string[] = [];
    const lockedDb = {
      query: jest.fn(async (sql: string) => {
        order.push(sql.includes('INSERT INTO community_posts') ? 'insert' : 'query');
        if (sql.includes('INSERT INTO community_posts')) return [{ id: 'p1', status: 'published' }];
        return [];
      }),
      transaction: jest.fn(async (fn: (client: unknown) => Promise<unknown>) =>
        fn({
          query: jest.fn(async (sql: string) => {
            order.push(sql.includes('pg_advisory_xact_lock') ? 'lock' : 'tx-query');
            return { rows: [] };
          }),
        }),
      ),
    };
    const locked = new CommunityService(lockedDb as never);
    await locked.create('u1', 'بوست عادي');
    expect(order[0]).toBe('lock');
    expect(order.at(-1)).toBe('insert');
  });
  it('likes idempotently and returns count', async () => {
    await expect(svc.like('u2', 'p1')).resolves.toEqual({ liked: true, likeCount: 3 });
    const [sql, params] = calls.at(-3) as [string, unknown[]];
    expect(sql).toContain("visibility='public'");
    expect(params).toEqual(['p1', null, false]);
  });
  it('pages the feed with limit/offset and reports hasMore', async () => {
    await expect(svc.feed('new', 2, 0)).resolves.toMatchObject({
      total: 41,
      limit: 2,
      offset: 0,
      hasMore: true,
    });
    expect(calls.at(-2)?.[1]).toEqual([2, 0]);
    await expect(svc.feed('top', 500, -3)).resolves.toMatchObject({ limit: 100, offset: 0 });
    await expect(svc.feed('new', 30, Number.MAX_SAFE_INTEGER)).resolves.toMatchObject({
      offset: 1_000_000,
    });
  });
  it('reads one post for the detail page without leaking user_id', async () => {
    await expect(svc.post('p1')).resolves.toMatchObject({ id: 'p1' });
    const [sql, params] = calls.at(-1) as [string, unknown[]];
    expect(sql).toContain('WHERE p.id = $1');
    expect(sql).not.toContain('p.user_id,');
    expect(params).toEqual(['p1']);
  });
  it('sniffs photo type from magic bytes, not the declared type', () => {
    expect(sniffImageExt(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg');
    expect(sniffImageExt(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      'png',
    );
    expect(sniffImageExt(Buffer.from('RIFFxxxxWEBP'))).toBe('webp');
    expect(sniffImageExt(Buffer.from('MZ executable'))).toBeNull();
  });
  describe('community photo upload storage lock', () => {
    const saved = { ...process.env };
    afterEach(() => {
      process.env = { ...saved };
    });

    it('refuses the upload before writing anything while closed', async () => {
      delete process.env.VISION_COMMUNITY_PHOTO_UPLOAD;
      const put = jest.fn(async () => undefined);
      const controller = new CommunityPhotoController(db as never, { put } as never);
      await expect(
        controller.upload({ user: { sub: 'u1' } } as never, {
          buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
          mimetype: 'image/jpeg',
          size: 4,
        }),
      ).rejects.toMatchObject({ response: { code: 'FEATURE_CLOSED' } });
      expect(put).not.toHaveBeenCalled();
    });

    it('stays refused in production even when the variable says open', async () => {
      process.env.VISION_COMMUNITY_PHOTO_UPLOAD = 'open';
      process.env.VERCEL_ENV = 'production';
      const put = jest.fn(async () => undefined);
      const controller = new CommunityPhotoController(db as never, { put } as never);
      await expect(
        controller.upload({ user: { sub: 'u1' } } as never, {
          buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
          mimetype: 'image/jpeg',
          size: 4,
        }),
      ).rejects.toMatchObject({ response: { code: 'FEATURE_CLOSED' } });
      expect(put).not.toHaveBeenCalled();
    });

    it.each([
      '/community/photos/community/u1/photo.jpg',
      '/api/community/photos/community/u1/photo.jpg',
      'https://api.example.test/api/v1/community/photos/community/u1/photo.jpg?x=1',
      'https://api.example.test/part-offers/photos/parts/u1/photo.jpg',
    ])('refuses attaching an uploaded community photo while closed: %s', async (url) => {
      delete process.env.VISION_COMMUNITY_PHOTO_UPLOAD;
      delete process.env.VISION_PART_PHOTO_UPLOAD;
      const before = calls.length;
      await expect(svc.create('u1', 'بوست', url)).rejects.toMatchObject({
        response: { code: 'FEATURE_CLOSED' },
      });
      expect(calls.length).toBe(before);
    });

    it('refuses attaching a part photo to a community post while open', async () => {
      process.env.VISION_PART_PHOTO_UPLOAD = 'open';
      delete process.env.VERCEL_ENV;
      delete process.env.GAP_PHASE;
      delete process.env.NODE_ENV;
      await expect(
        svc.create('u1', 'بوست', '/api/part-offers/photos/parts/u1/photo.jpg'),
      ).rejects.toMatchObject({ response: { code: 'PHOTO_KIND_MISMATCH' } });
    });

    it('refuses attaching another user uploaded photo even while open', async () => {
      process.env.VISION_COMMUNITY_PHOTO_UPLOAD = 'open';
      delete process.env.VERCEL_ENV;
      delete process.env.GAP_PHASE;
      delete process.env.NODE_ENV;
      await expect(
        svc.create('u1', 'بوست', '/api/community/photos/community/u2/photo.jpg'),
      ).rejects.toMatchObject({ response: { code: 'PHOTO_NOT_OWNED' } });
    });
  });

  it('refuses whitespace-only post, comment and report before any query', async () => {
    const before = calls.length;
    await expect(svc.create('u1', '   \n\t ')).rejects.toMatchObject({
      response: { code: 'EMPTY_BODY' },
    });
    await expect(svc.comment('u1', 'p1', '  ')).rejects.toMatchObject({
      response: { code: 'EMPTY_BODY' },
    });
    await expect(svc.report('u2', 'p1', ' \t')).rejects.toMatchObject({
      response: { code: 'EMPTY_REASON' },
    });
    expect(calls.length).toBe(before);
  });

  it('stores post, alt, comment and report reason trimmed', async () => {
    await svc.create('u1', '  بوست  ', undefined, '  صورة  ');
    expect(calls.at(-1)?.[1]).toEqual(['u1', 'بوست', null, 'صورة', 'published', 0, '[]']);
    /* An alt that is only spaces is no alt, not a blank string. */
    await svc.create('u1', 'بوست', undefined, '   ');
    expect((calls.at(-1)?.[1] as unknown[])[3]).toBeNull();
    await svc.comment('u1', 'p1', '  تعليق  ');
    expect((calls.at(-1)?.[1] as unknown[]).slice(0, 3)).toEqual(['p1', 'u1', 'تعليق']);
    await svc.report('u2', 'p1', '  سبام  ');
    expect(calls.at(-1)?.[1]).toEqual(['p1', 'u2', 'سبام']);
  });

  it('subscribes newsletter lowercased without revealing stored state', async () => {
    const out = (await svc.subscribe('A@B.COM', 'ar')) as { status: string };
    expect(calls.at(-1)?.[1]).toEqual(['a@b.com', 'ar']);
    /* Never 'subscribed'/'unsubscribed': a stranger submitting someone
       else's address learns nothing about its stored state. */
    expect(out.status).toBe('received');
  });

  it('a suspended account cannot like, save or report', async () => {
    penaltyRows = [
      {
        id: 'pen-1',
        level: 'suspend',
        reason: 'spam',
        starts_at: '2026-12-01T00:00:00Z',
        expires_at: '2999-01-01T00:00:00Z',
        revoked_at: null,
      },
    ];
    await expect(svc.like('u2', 'p1')).rejects.toMatchObject({
      response: { code: 'USER_SUSPENDED' },
    });
    await expect(svc.save('u2', 'p1')).rejects.toMatchObject({
      response: { code: 'USER_SUSPENDED' },
    });
    await expect(svc.report('u2', 'p1', 'spam')).rejects.toMatchObject({
      response: { code: 'USER_SUSPENDED' },
    });
    penaltyRows = [];
  });

  describe('community viewer surface', () => {
    const saved = { ...process.env };
    afterEach(() => {
      process.env = { ...saved };
    });

    it('sends no author or viewer fields while the surface is closed', async () => {
      delete process.env.VISION_COMMUNITY_VIEWER;
      await svc.feed('new', 2, 0, 'u1');
      const [sql, params] = calls.at(-2) as [string, unknown[]];
      expect(sql).not.toContain('author_name');
      expect(sql).not.toContain('viewer_mine');
      expect(params).toEqual([2, 0]);
    });

    it('carries author and viewer state for a signed-in viewer while open', async () => {
      process.env.VISION_COMMUNITY_VIEWER = 'open';
      delete process.env.VERCEL_ENV;
      delete process.env.GAP_PHASE;
      await svc.feed('new', 2, 0, 'u1');
      const [sql, params] = calls.at(-2) as [string, unknown[]];
      expect(sql).toContain('author_name');
      expect(sql).toContain('viewer_liked');
      expect(sql).toContain('viewer_saved');
      expect(sql).toContain('viewer_reported');
      /* A private profile's name is withheld from everyone but its owner. */
      expect(sql).toContain('pr.is_public OR p.user_id = $3');
      expect(params).toEqual([2, 0, 'u1']);
    });

    it('opens recognised production, but stays closed when production is undeclared', async () => {
      process.env.VISION_COMMUNITY_VIEWER = 'open';
      process.env.VERCEL_ENV = 'production';
      process.env.GAP_PHASE = 'public';
      await svc.feed('new', 2, 0, 'u1');
      const [recognisedSql] = calls.at(-2) as [string, unknown[]];
      expect(recognisedSql).toContain('author_name');

      delete process.env.VERCEL_ENV;
      delete process.env.GAP_PHASE;
      process.env.NODE_ENV = 'production';
      await svc.feed('new', 2, 0, 'u1');
      const [undeclaredSql] = calls.at(-2) as [string, unknown[]];
      expect(undeclaredSql).not.toContain('author_name');
    });

    it('unlikes and unsaves for the caller only', async () => {
      await expect(svc.unlike('u2', 'p1')).resolves.toEqual({ liked: false, likeCount: 3 });
      expect(calls.some(([sql]) => (sql as string).includes('DELETE FROM likes'))).toBe(true);
      await expect(svc.unsave('u2', 'p1')).resolves.toEqual({ saved: false });
      expect(calls.some(([sql]) => (sql as string).includes('DELETE FROM community_saves'))).toBe(
        true,
      );
    });
  });
});
