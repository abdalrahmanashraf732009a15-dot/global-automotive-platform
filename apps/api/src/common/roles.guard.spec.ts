import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';

function guardWith(required: string[] | undefined, req: Record<string, unknown>) {
  const getAllAndOverride = jest.fn(() => required);
  const guard = new RolesGuard({ getAllAndOverride } as never);
  const handler = () => undefined;
  class Controller {}
  const ctx = {
    getHandler: () => handler,
    getClass: () => Controller,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { guard, ctx, getAllAndOverride, handler, Controller };
}

describe('RolesGuard', () => {
  it('reads the required roles from handler first, then class', () => {
    const { guard, ctx, getAllAndOverride, handler, Controller } = guardWith(['admin'], {
      user: { roles: ['admin'] },
    });
    expect(guard.canActivate(ctx)).toBe(true);
    expect(getAllAndOverride).toHaveBeenCalledWith(ROLES_KEY, [handler, Controller]);
  });

  it('allows everyone when no roles are required', () => {
    for (const required of [undefined, []]) {
      const { guard, ctx } = guardWith(required, {});
      expect(guard.canActivate(ctx)).toBe(true);
    }
  });

  it('allows a user holding any one of the required roles', () => {
    const { guard, ctx } = guardWith(['admin', 'editor'], {
      user: { roles: ['viewer', 'editor'] },
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('refuses a user holding none of the required roles', () => {
    const { guard, ctx } = guardWith(['admin'], { user: { roles: ['viewer'] } });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    try {
      guard.canActivate(ctx);
      throw new Error('expected the guard to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getStatus()).toBe(403);
      expect((err as ForbiddenException).getResponse()).toEqual({
        code: 'FORBIDDEN_ROLE',
        message: 'Insufficient role',
      });
    }
  });

  it('refuses when there is no user or the user has no roles', () => {
    for (const req of [{}, { user: undefined }, { user: {} }, { user: { roles: [] } }]) {
      const { guard, ctx } = guardWith(['admin'], req);
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    }
  });

  it('matches role names exactly, case included', () => {
    const { guard, ctx } = guardWith(['admin'], { user: { roles: ['Admin'] } });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});

describe('Roles decorator', () => {
  it('stores the roles under ROLES_KEY where the guard reads them', () => {
    class AdminController {}
    Roles('admin', 'editor')(AdminController);
    expect(new Reflector().get(ROLES_KEY, AdminController)).toEqual(['admin', 'editor']);
    expect(ROLES_KEY).toBe('required_roles');
  });
});
