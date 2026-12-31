import { CommunityService } from './community.service';

describe('CommunityService', () => {
  const calls: unknown[][] = [];
  const db = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => {
      calls.push([sql, params]);
      if (sql.includes('SELECT id, user_id')) return [{ id: 'p1', user_id: 'u1' }];
      if (sql.includes('count(*)::int AS n')) return [{ n: 3 }];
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
  it('subscribes newsletter lowercased', async () => {
    await svc.subscribe('A@B.COM', 'ar');
    expect(calls.at(-1)?.[1]).toEqual(['a@b.com', 'ar']);
  });
});
