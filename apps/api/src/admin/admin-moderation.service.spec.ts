import { AdminModerationService } from './admin-moderation.service';
import type { Db } from '../db/db.module';

/**
 * Report resolution against a fake pool: the SQL text, parameters and the
 * transaction shape (BEGIN … audit … COMMIT, ROLLBACK on refusal) are the
 * contract here, mirroring the parts marketplace service spec.
 */
function fakeDb(handlers: ((sql: string, params: unknown[]) => unknown[])[]) {
  const calls: { sql: string; params: unknown[] }[] = [];
  const run = async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params });
    if (/^(BEGIN|COMMIT|ROLLBACK)/.test(sql)) return [];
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

const openReport = () => [{ status: 'open', post_id: 'post-1' }];

describe('resolveReport', () => {
  it('closes an open report and writes the audit row in the same transaction', async () => {
    const { db, calls, client } = fakeDb([openReport, () => [], () => []]);
    const svc = new AdminModerationService(db);
    const out = await svc.resolveReport('mod-1', 'rep-1', 'resolved', 'post hidden', '1.2.3.4');
    expect(out).toEqual({
      id: 'rep-1',
      post_id: 'post-1',
      status: 'resolved',
      reason: 'resolved',
      resolution_reason: 'resolved',
      comment: 'post hidden',
      resolution_comment: 'post hidden',
    });
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual([
      'BEGIN',
      'SELECT',
      'UPDATE',
      'INSERT',
      'COMMIT',
    ]);
    expect(calls[1].sql).toContain('FOR UPDATE');
    expect(calls[2].params).toEqual(['rep-1', 'resolved', 'mod-1', 'post hidden']);
    expect(calls[2].sql).toContain('resolution_reason = $2');
    expect(calls[3].sql).toContain('INSERT INTO audit_logs');
    expect(calls[3].params[1]).toBe('admin.moderation.report_resolved');
    expect(calls[3].params[2]).toBe('community_reports');
    const changes = JSON.parse(calls[3].params[4] as string);
    expect(changes).toMatchObject({ before: 'open', after: 'resolved', post_id: 'post-1' });
    expect(changes.ip_sha256).toBeTruthy();
    expect(changes.ip_sha256).not.toContain('1.2.3.4');
    expect(client.release).toHaveBeenCalled();
  });

  it('dismisses without touching the reported post', async () => {
    const { db, calls } = fakeDb([openReport, () => [], () => []]);
    const svc = new AdminModerationService(db);
    const out = await svc.resolveReport('mod-1', 'rep-1', 'dismissed', undefined, '');
    expect(out.status).toBe('dismissed');
    expect(out.reason).toBe('dismissed');
    expect(out.comment).toBeNull();
    expect(calls[2].params).toEqual(['rep-1', 'dismissed', 'mod-1', null]);
    expect(calls.some((c) => c.sql.includes('UPDATE community_posts'))).toBe(false);
    expect(calls[3].params[1]).toBe('admin.moderation.report_dismissed');
  });

  it('refuses to re-close a closed report and rolls back', async () => {
    const { db, calls } = fakeDb([() => [{ status: 'resolved', post_id: 'post-1' }]]);
    const svc = new AdminModerationService(db);
    await expect(
      svc.resolveReport('mod-1', 'rep-1', 'dismissed', 'second decision', ''),
    ).rejects.toMatchObject({ response: { code: 'INVALID_TRANSITION' } });
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual(['BEGIN', 'SELECT', 'ROLLBACK']);
  });

  it('reports a missing report as REPORT_NOT_FOUND and rolls back', async () => {
    const { db, calls } = fakeDb([() => []]);
    const svc = new AdminModerationService(db);
    await expect(svc.resolveReport('mod-1', 'rep-x', 'resolved', 'gone', '')).rejects.toMatchObject(
      { response: { code: 'REPORT_NOT_FOUND' } },
    );
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual(['BEGIN', 'SELECT', 'ROLLBACK']);
  });
});

describe('listReports', () => {
  it('defaults to the open queue, oldest first, with post context', async () => {
    const { db, calls } = fakeDb([
      () => [{ count: '2' }],
      () => [{ id: 'rep-1', post_id: 'post-1', status: 'open' }],
    ]);
    const svc = new AdminModerationService(db);
    const out = await svc.listReports({});
    expect(out.total).toBe(2);
    expect(calls[0].params).toEqual(['open']);
    expect(calls[1].sql).toContain('JOIN community_posts');
    expect(calls[1].sql).toContain('p.body AS post_body');
    expect(calls[1].sql).toContain('p.image_url AS post_image_url');
    expect(calls[1].sql).toContain('p.user_id AS post_author_id');
    expect(calls[1].sql).toContain('ORDER BY r.created_at ASC');
    expect(calls[1].params).toEqual(['open', 25, 0]);
  });
});

describe('setStatus first publication', () => {
  it('refuses to first-publish an uploaded photo while upload is closed', async () => {
    const { db, calls } = fakeDb([
      () => [
        {
          status: 'held',
          user_id: 'author-1',
          image_url: '/community/photos/community/author-1/photo.jpg',
        },
      ],
    ]);
    const svc = new AdminModerationService(db);
    await expect(
      svc.setStatus('mod-1', 'post', 'post-1', 'published', 'ok', ''),
    ).rejects.toMatchObject({ response: { code: 'FEATURE_CLOSED' } });
    expect(calls.map((c) => c.sql.split(' ')[0])).toEqual(['BEGIN', 'SELECT', 'ROLLBACK']);
  });

  it('refuses to first-publish a legacy private external image', async () => {
    const { db } = fakeDb([
      () => [{ status: 'held', user_id: 'author-1', image_url: 'http://127.0.0.1/admin.jpg' }],
    ]);
    const svc = new AdminModerationService(db);
    await expect(
      svc.setStatus('mod-1', 'post', 'post-1', 'published', 'ok', ''),
    ).rejects.toMatchObject({ response: { code: 'EXTERNAL_PHOTO_URL_NOT_PUBLIC' } });
  });

  it('refuses held -> hidden -> published for a never-published uploaded photo', async () => {
    const { db } = fakeDb([
      () => [
        {
          status: 'hidden',
          user_id: 'author-1',
          image_url: '/community/photos/community/author-1/photo.jpg',
          held_at: '2027-01-01T00:00:00.000Z',
        },
      ],
      () => [], // no prior publication in the audit log
    ]);
    const svc = new AdminModerationService(db);
    await expect(
      svc.setStatus('mod-1', 'post', 'post-1', 'published', 'ok', ''),
    ).rejects.toMatchObject({ response: { code: 'FEATURE_CLOSED' } });
  });

  it('refuses hidden -> published for a legacy never-held, never-published upload', async () => {
    const { db } = fakeDb([
      () => [
        {
          status: 'hidden',
          user_id: 'author-1',
          image_url: '/community/photos/community/author-1/photo.jpg',
          held_at: null,
        },
      ],
      () => [], // no prior publication in the audit log
    ]);
    const svc = new AdminModerationService(db);
    await expect(
      svc.setStatus('mod-1', 'post', 'post-1', 'published', 'ok', ''),
    ).rejects.toMatchObject({ response: { code: 'FEATURE_CLOSED' } });
  });

  it('publishes a held text post and re-publishes a hidden photo post', async () => {
    const held = fakeDb([
      () => [{ status: 'held', user_id: 'author-1', image_url: null }],
      () => [],
      () => [],
    ]);
    await expect(
      new AdminModerationService(held.db).setStatus(
        'mod-1',
        'post',
        'post-1',
        'published',
        'ok',
        '',
      ),
    ).resolves.toMatchObject({ status: 'published' });
    const hidden = fakeDb([
      () => [
        {
          status: 'hidden',
          user_id: 'author-1',
          image_url: '/community/photos/community/author-1/photo.jpg',
          held_at: null,
        },
      ],
      () => [{}],
      () => [],
      () => [],
    ]);
    await expect(
      new AdminModerationService(hidden.db).setStatus(
        'mod-1',
        'post',
        'post-1',
        'published',
        'ok',
        '',
      ),
    ).resolves.toMatchObject({ status: 'published' });
  });
});
