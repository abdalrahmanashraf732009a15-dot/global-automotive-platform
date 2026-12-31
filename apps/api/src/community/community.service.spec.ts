import { sniffImageExt } from './community-photo.controller';
import { CommunityService } from './community.service';

describe('CommunityService', () => {
  const calls: unknown[][] = [];
  const db = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => {
      calls.push([sql, params]);
      if (sql.includes('SELECT id, user_id')) return [{ id: 'p1', user_id: 'u1' }];
      if (sql.includes('count(*)::int AS n')) return [{ n: 3 }];
      if (sql.includes('AS total')) return [{ total: 41 }];
      if (sql.includes('LIMIT $1 OFFSET $2')) return [{ id: 'a' }, { id: 'b' }];
      return [{ id: 'x', email: params[0], status: 'subscribed' }];
    }),
  };
  const svc = new CommunityService(db as never);

  it('creates a post with full photo beside text', async () => {
    await svc.create('u1', 'عربيتي', 'https://x/y.jpg', 'صورة');
    expect(calls.at(-1)?.[1]).toEqual(['u1', 'عربيتي', 'https://x/y.jpg', 'صورة']);
  });
  it('likes idempotently and returns count', async () => {
    await expect(svc.like('u2', 'p1')).resolves.toEqual({ liked: true, likeCount: 3 });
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
  });
  it('sniffs photo type from magic bytes, not the declared type', () => {
    expect(sniffImageExt(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg');
    expect(sniffImageExt(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      'png',
    );
    expect(sniffImageExt(Buffer.from('RIFFxxxxWEBP'))).toBe('webp');
    expect(sniffImageExt(Buffer.from('MZ executable'))).toBeNull();
  });
  it('subscribes newsletter lowercased', async () => {
    await svc.subscribe('A@B.COM', 'ar');
    expect(calls.at(-1)?.[1]).toEqual(['a@b.com', 'ar']);
  });
});
