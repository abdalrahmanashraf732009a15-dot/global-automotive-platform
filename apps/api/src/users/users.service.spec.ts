import { UsersService } from './users.service';

describe('UsersService profile', () => {
  const calls: [string, unknown[]][] = [];
  let profileRow: Record<string, unknown> | null = {
    email: 'owner@example.test',
    locale_code: 'ar',
    display_name: null,
    handle: null,
    bio: null,
    country_code: null,
    units: null,
    is_public: null,
  };
  let failInsertWith: string | null = null;
  const db = {
    query: jest.fn(async (sql: string, params: unknown[] = []) => {
      calls.push([sql, params]);
      if (sql.includes('LEFT JOIN user_profiles')) return profileRow ? [profileRow] : [];
      if (sql.includes('FROM user_roles')) return [{ code: 'user' }];
      if (sql.includes('INSERT INTO user_profiles')) {
        if (failInsertWith) throw Object.assign(new Error('dup'), { code: failInsertWith });
        profileRow = {
          ...profileRow,
          display_name: params[1],
          handle: params[2],
          bio: params[3],
          country_code: params[4],
          units: params[5],
          is_public: params[6],
        };
        return [];
      }
      return [];
    }),
  };
  const svc = new UsersService(db as never);

  it('reads a profile that does not exist yet as nulls, never invented', async () => {
    const out = await svc.profileOf('u1');
    expect(out).toMatchObject({
      email: 'owner@example.test',
      roles: ['user'],
      displayName: null,
      handle: null,
      units: 'metric',
      isPublic: false,
    });
  });

  it('creates the profile row on first save and derives a handle', async () => {
    const out = await svc.updateProfile('u1', {
      displayName: 'Abdo Ashraf',
      bio: '  بيحب العربيات ',
      countryCode: 'eg',
      isPublic: true,
    });
    expect(out.displayName).toBe('Abdo Ashraf');
    expect(out.handle).toBe('abdo-ashraf-u1');
    expect(out.countryCode).toBe('EG');
    expect(out.isPublic).toBe(true);
  });

  it('refuses a taken handle with a named code', async () => {
    failInsertWith = '23505';
    await expect(svc.updateProfile('u1', { handle: 'taken-name' })).rejects.toMatchObject({
      response: { code: 'HANDLE_TAKEN' },
    });
    failInsertWith = null;
  });

  it('answers 404 for a missing or inactive user', async () => {
    profileRow = null;
    await expect(svc.profileOf('gone')).rejects.toMatchObject({
      response: { code: 'USER_NOT_FOUND' },
    });
  });
});
