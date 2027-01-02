import { JwtAuthGuard } from './jwt-auth.guard';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';

function context(req: Record<string, unknown>) {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as never;
}

describe('JWT guards use current account state', () => {
  const jwt = {
    verify: jest.fn(() => ({ sub: 'user-1', roles: ['admin'] })),
  };

  it('replaces stale token roles with current roles', async () => {
    const users = { activeRolesOf: jest.fn(async () => ['user']) };
    const req: Record<string, unknown> = { headers: { authorization: 'Bearer token' } };
    await expect(
      new JwtAuthGuard(jwt as never, users as never).canActivate(context(req)),
    ).resolves.toBe(true);
    expect(req.user).toEqual({ sub: 'user-1', roles: ['user'] });
  });

  it('refuses a suspended or deleted account despite a valid token', async () => {
    const users = { activeRolesOf: jest.fn(async () => null) };
    const req: Record<string, unknown> = { headers: { authorization: 'Bearer token' } };
    await expect(
      new JwtAuthGuard(jwt as never, users as never).canActivate(context(req)),
    ).rejects.toThrow();
  });

  it('optional guard reads an inactive account as signed out', async () => {
    const users = { activeRolesOf: jest.fn(async () => null) };
    const req: Record<string, unknown> = { headers: { authorization: 'Bearer token' } };
    await expect(
      new OptionalJwtAuthGuard(jwt as never, users as never).canActivate(context(req)),
    ).resolves.toBe(true);
    expect(req.user).toBeUndefined();
  });
});
