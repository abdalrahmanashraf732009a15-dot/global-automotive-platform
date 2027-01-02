import { GarageService } from './garage.service';

const vehicleRow = {
  id: 'g1',
  vehicle_configuration_id: 'c1',
  make: 'Audi',
  model: 'A3',
  trim: '35 TFSI',
  year: 2025,
  nickname: null,
  color_name: null,
  notes: null,
  is_public: false,
  created_at: '2026-12-31T00:00:00Z',
  updated_at: '2026-12-31T00:00:00Z',
};

describe('GarageService', () => {
  const calls: [string, unknown[]][] = [];
  let mineRows: unknown[] = [vehicleRow];
  let existingGarageRows: unknown[] = [];
  const db = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => {
      calls.push([sql, params]);
      if (sql.includes('FROM user_vehicles WHERE id = $1')) return existingGarageRows;
      if (sql.includes('FROM favorites f'))
        return [
          {
            id: 'f1',
            generation_id: 'gen1',
            product_id: null,
            saved_build_id: null,
            label: 'Audi A3 8Y',
            created_at: '2027-01-02T00:00:00Z',
          },
        ];
      if (
        sql.includes('FROM community_saves cs') &&
        !sql.includes('AS total') &&
        !sql.includes('AS favorites')
      )
        return [
          {
            id: 'p1',
            body: 'بوست محفوظ',
            image_url: null,
            image_alt: null,
            created_at: '2027-01-01T00:00:00Z',
            saved_at: '2027-01-02T00:00:00Z',
            like_count: 2,
            comment_count: 1,
          },
        ];
      if (sql.includes('AS total')) return [{ total: 7 }];
      if (sql.includes('FROM user_vehicles uv') && sql.includes('uv.user_id = $1'))
        return [vehicleRow];
      if (sql.includes('FROM saved_builds'))
        return [
          {
            id: 'b1',
            name: 'Build',
            visibility: 'private',
            vehicle_configuration_id: 'c1',
            updated_at: '2026-12-30T00:00:00Z',
          },
        ];
      if (sql.includes('AS favorites')) return [{ favorites: 2, saves: 3 }];
      if (sql.includes('SELECT id FROM vehicle_configurations')) return [{ id: params[0] }];
      if (sql.includes('INSERT INTO user_vehicles')) return [{ id: 'g1' }];
      if (sql.includes('FROM user_vehicles uv')) return mineRows;
      return [];
    }),
  };
  const svc = new GarageService(db as never);

  it('overview carries real vehicles, builds, counts and activity', async () => {
    const out = await svc.overview('u1');
    expect(out.vehicles).toHaveLength(1);
    expect(out.vehicles[0]).toMatchObject({ make: 'Audi', model: 'A3', year: 2025 });
    expect(out.builds).toHaveLength(1);
    expect(out.counts).toEqual({ vehicles: 1, builds: 1, favorites: 2, communitySaves: 3 });
    expect(out.activity[0].kind).toBe('vehicle');
    /* Scoped to the caller, never a global list. */
    expect(calls[0][1]).toEqual(['u1']);
  });

  it('adds a known catalogue car for the caller only', async () => {
    const out = await svc.add('u1', { vehicleConfigurationId: 'c1', nickname: '  عربيتي ' });
    expect(out.id).toBe('g1');
    const insert = calls.find(([sql]) => sql.includes('INSERT INTO user_vehicles'));
    expect(insert?.[1]).toEqual(['u1', 'c1', 'عربيتي', null, null, false, null]);
  });

  it('answers 404 on update for a garage row that is not the caller’s', async () => {
    mineRows = [];
    await expect(svc.update('u2', 'g1', { nickname: 'x' })).rejects.toMatchObject({
      response: { code: 'GARAGE_VEHICLE_NOT_FOUND' },
    });
    mineRows = [vehicleRow];
  });

  it('deletes a garage car idempotently, owner-scoped in the delete itself', async () => {
    await expect(svc.remove('u1', 'g1')).resolves.toEqual({ deleted: true });
    await expect(svc.remove('u1', 'g1')).resolves.toEqual({ deleted: true });
    await expect(svc.remove('u2', 'g1')).resolves.toEqual({ deleted: true });
    const deletes = calls.filter(([sql]) => sql.includes('DELETE FROM user_vehicles'));
    expect(deletes).toHaveLength(3);
    expect(deletes[0][0]).toContain('user_id = $2');
  });

  it('replays an add with the same clientId/content and conflicts otherwise', async () => {
    existingGarageRows = [
      {
        user_id: 'u1',
        vehicle_configuration_id: 'c1',
        nickname: null,
        color_name: null,
        notes: null,
        is_public: false,
      },
    ];
    const before = calls.length;
    await expect(
      svc.add('u1', { vehicleConfigurationId: 'c1', clientId: 'g1' }),
    ).resolves.toMatchObject({ id: 'g1' });
    expect(calls.slice(before).some(([sql]) => sql.includes('INSERT INTO user_vehicles'))).toBe(
      false,
    );
    await expect(
      svc.add('u1', { vehicleConfigurationId: 'c1', clientId: 'g1', nickname: 'غيرها' }),
    ).rejects.toMatchObject({ response: { code: 'CLIENT_ID_CONFLICT' }, status: 409 });
    await expect(
      svc.add('u2', { vehicleConfigurationId: 'c1', clientId: 'g1' }),
    ).rejects.toMatchObject({ response: { code: 'CLIENT_ID_CONFLICT' } });
    existingGarageRows = [];
  });

  it('counts only retrievable saved posts in the overview', async () => {
    await svc.overview('u1');
    const counts = calls.find(([sql]) => sql.includes('AS favorites'));
    expect(counts?.[0]).toContain("p.status = 'published' AND p.visibility = 'public'");
    expect(counts?.[0]).toContain(
      "p.user_id = cs.user_id AND p.status NOT IN ('deleted', 'removed')",
    );
  });

  it('pages the caller’s favorites with real labels', async () => {
    const out = await svc.favorites('u1', 500, -2);
    expect(out).toMatchObject({ total: 7, limit: 100, offset: 0, hasMore: true });
    expect(out.items[0]).toMatchObject({ id: 'f1', kind: 'generation', label: 'Audi A3 8Y' });
    const list = calls.find(([sql]) => sql.includes('FROM favorites f'));
    expect(list?.[0]).toContain('f.user_id = $1');
    expect(list?.[1]).toEqual(['u1', 100, 0]);
  });

  it('pages retrievable saved posts, owner-scoped', async () => {
    const out = await svc.savedPosts('u1', 30, 0);
    expect(out).toMatchObject({ total: 7, limit: 30, offset: 0, hasMore: true });
    expect(out.items[0]).toMatchObject({ id: 'p1', body: 'بوست محفوظ', likeCount: 2 });
    const list = calls.find(
      ([sql, params]) =>
        sql.includes('FROM community_saves cs') && !sql.includes('AS total') && params.length === 3,
    );
    expect(list?.[0]).toContain('cs.user_id = $1');
    expect(list?.[0]).toContain("p.status = 'published' AND p.visibility = 'public'");
    expect(list?.[1]).toEqual(['u1', 30, 0]);
  });

  it('removes favorites and saved posts idempotently, owner-scoped', async () => {
    await expect(svc.removeFavorite('u1', 'f1')).resolves.toEqual({ deleted: true });
    await expect(svc.removeFavorite('u1', 'f1')).resolves.toEqual({ deleted: true });
    await expect(svc.removeSavedPost('u1', 'p1')).resolves.toEqual({ deleted: true });
    await expect(svc.removeSavedPost('u1', 'p1')).resolves.toEqual({ deleted: true });
    expect(
      calls.some(([sql]) => sql.includes('DELETE FROM favorites WHERE id = $1 AND user_id = $2')),
    ).toBe(true);
    expect(
      calls.some(([sql]) =>
        sql.includes('DELETE FROM community_saves WHERE user_id = $1 AND post_id = $2'),
      ),
    ).toBe(true);
  });
});
