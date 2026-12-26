import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { Db } from '../db/db.module';

export interface AccessClaims {
  sub: string;
  roles: string[];
  /**
   * The account's revocation epoch when this token was minted (auth.service.ts
   * `accessFor`). A password reset raises the account's epoch, so every token carrying
   * an older number is refused here instead of working until it expires. Tokens minted
   * before this field existed carry no `ep` and are read as 0, which is the value every
   * account starts at — so deploying this does not sign anybody out.
   */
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

    /* One primary-key read per authenticated request: the epoch is the only fact the
       token cannot carry by itself, because the whole point is that it can change after
       the token was signed. A missing account is refused like a revoked session. */
    const rows = await this.db.query<{ session_epoch: number }>(
      'SELECT session_epoch FROM users WHERE id = $1',
      [claims.sub],
    );
    const epoch = rows[0]?.session_epoch;
    if (epoch === undefined) {
      throw new UnauthorizedException({ code: 'INVALID_TOKEN', message: 'Access token is invalid' });
    }
    if ((claims.ep ?? 0) !== epoch) {
      throw new UnauthorizedException({
        code: 'SESSION_REVOKED',
        message: 'This session was revoked. Sign in again.',
      });
    }

    req.user = claims;
    return true;
  }
}
