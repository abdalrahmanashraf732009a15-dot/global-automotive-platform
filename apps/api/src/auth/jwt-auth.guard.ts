import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Db } from '../db/db.module';
import type { Request } from 'express';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AccessClaims {
  sub: string;
  roles: string[];
  /** The user's session epoch when the token was issued (see session-security.ts). A token
   *  from before the epoch column existed has none, which is epoch 0. */
  ep?: number;
}
export type AuthedRequest = Request & { user: AccessClaims };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(JwtService) private readonly jwt: JwtService,
    private readonly db: Db,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token)
      throw new UnauthorizedException({ code: 'MISSING_TOKEN', message: 'Bearer token required' });
    let claims: AccessClaims;
    try {
      claims = this.jwt.verify<AccessClaims>(token, { algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Access token is invalid or expired',
      });
    }
    // A signed token proves who issued it, not that the session is still allowed. A security
    // event (password change, admin revoke, role change, refresh reuse) raises the user's epoch,
    // and a suspended or deleted account stops being active; either ends the token here, at
    // once, instead of when it expires. An ordinary logout changes neither, so its access token
    // keeps working until its own expiry (15 minutes at most).
    const rows = !UUID.test(claims.sub)
      ? []
      : await this.db.query<{ session_epoch: number; status: string }>(
          'SELECT session_epoch, status FROM users WHERE id = $1',
          [claims.sub],
        );
    const user = rows[0];
    if (!user || user.status !== 'active' || user.session_epoch !== (claims.ep ?? 0))
      throw new UnauthorizedException({
        code: 'SESSION_REVOKED',
        message: 'This session was ended. Sign in again.',
      });
    req.user = claims;
    return true;
  }
}
