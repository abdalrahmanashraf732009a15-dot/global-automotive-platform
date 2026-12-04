import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';
import type { AuthedRequest } from '../auth/jwt-auth.guard';

/**
 * Requires one of the @Roles(...) roles from the verified JWT claims
 * (JwtAuthGuard must run first so req.user exists).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!required || required.length === 0) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const have = req.user?.roles ?? [];
    if (required.some((r) => have.includes(r))) return true;
    throw new ForbiddenException({ code: 'FORBIDDEN_ROLE', message: 'Insufficient role' });
  }
}
