import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import type { AccessClaims } from './jwt-auth.guard';
import { UsersService } from '../users/users.service';

export type MaybeAuthedRequest = Request & { user?: AccessClaims };

/**
 * For public reads that can carry viewer state (the community feed): a valid
 * bearer token attaches the viewer, no token — or an expired one the web
 * proxy could not refresh — simply reads as signed out. A public page must
 * never fail because a stale session rode along with it; writes keep using
 * the strict JwtAuthGuard.
 */
@Injectable()
export class OptionalJwtAuthGuard implements CanActivate {
  constructor(
    @Inject(JwtService) private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<MaybeAuthedRequest>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme === 'Bearer' && token) {
      try {
        const claims = this.jwt.verify<AccessClaims>(token, { algorithms: ['HS256'] });
        const roles = await this.users.activeRolesOf(claims.sub);
        req.user = roles ? { sub: claims.sub, roles } : undefined;
      } catch {
        req.user = undefined;
      }
    }
    return true;
  }
}
