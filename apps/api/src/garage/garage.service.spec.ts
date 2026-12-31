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
  const db = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => {
      calls.push([sql, params]);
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
    expect(insert?.[1]).toEqual(['u1', 'c1', 'عربيتي', null, null, false]);
  });

  it('answers 404 for a garage row that is not the caller’s', async () => {
    mineRows = [];
    await expect(svc.update('u2', 'g1', { nickname: 'x' })).rejects.toMatchObject({
      response: { code: 'GARAGE_VEHICLE_NOT_FOUND' },
    });
    await expect(svc.remove('u2', 'g1')).rejects.toMatchObject({
      response: { code: 'GARAGE_VEHICLE_NOT_FOUND' },
    });
    mineRows = [vehicleRow];
  });
});
