import { AuthService } from './auth.service';
import type { AppConfig } from '../config/env';
import type { Db } from '../db/db.module';
import type { UsersService } from '../users/users.service';
import type { JwtService } from '@nestjs/jwt';

function build(open: boolean, clientQuery: jest.Mock) {
  const db = {
    pool: { connect: jest.fn().mockResolvedValue({ query: clientQuery, release: jest.fn() }) },
    query: jest.fn().mockResolvedValue([]),
  } as unknown as Db;
  const users = { rolesOf: jest.fn().mockResolvedValue(['user']) } as unknown as UsersService;
  const jwt = { sign: jest.fn().mockReturnValue('access-token') } as unknown as JwtService;
  const cfg = {
    publicRegistrationOpen: open,
    refreshTtlDays: 30,
    accessTtlSeconds: 900,
  } as AppConfig;
  return new AuthService(db, users, jwt, cfg);
}

describe('AuthService.register', () => {
  it('refuses while registration is closed, before touching the database', async () => {
    const clientQuery = jest.fn();
    const svc = build(false, clientQuery);
    await expect(svc.register('a@example.test', 'long-enough-password')).rejects.toMatchObject({
      response: { code: 'REGISTRATION_CLOSED' },
    });
    expect(clientQuery).not.toHaveBeenCalled();
  });

  it('creates an active user-role account and signs it in', async () => {
    const sql: string[] = [];
    const clientQuery = jest.fn(async (text: string) => {
      sql.push(text);
      return text.includes('INSERT INTO users')
        ? { rows: [{ id: '12345678-1234-1234-1234-123456789abc' }] }
        : { rows: [] };
    });
    const svc = build(true, clientQuery);
    const tokens = await svc.register(
      '  New@Example.Test ',
      'long-enough-password',
      'تاجر قطع',
      'ar',
    );
    expect(tokens.access).toBe('access-token');
    expect(tokens.refresh.length).toBeGreaterThan(20);
    const joined = sql.join('\n');
    expect(joined).toContain("'active'");
    // The only role a public sign-up can ever receive.
    expect(joined).toContain("WHERE code = 'user'");
    expect(joined).not.toContain('admin');
    expect(joined).toContain('INSERT INTO user_profiles');
    // Email is normalised before it is stored.
    const insertCall = (clientQuery.mock.calls as unknown[][]).find(([text]) =>
      String(text).includes('INSERT INTO users'),
    );
    const insertParams = insertCall?.[1] as unknown[];
    expect(insertParams[0]).toBe('new@example.test');
    expect(String(insertParams[1])).toMatch(/^\$argon2id\$/);
  });

  it('maps a duplicate email to 409 EMAIL_TAKEN', async () => {
    const clientQuery = jest.fn(async (text: string) => {
      if (text.includes('INSERT INTO users'))
        throw Object.assign(new Error('duplicate'), { code: '23505' });
      return { rows: [] };
    });
    const svc = build(true, clientQuery);
    await expect(svc.register('a@example.test', 'long-enough-password')).rejects.toMatchObject({
      response: { code: 'EMAIL_TAKEN' },
    });
  });
});
