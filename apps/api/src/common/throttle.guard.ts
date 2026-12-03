import { Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  ThrottlerGuard,
  ThrottlerModuleOptions,
  ThrottlerStorage,
  getOptionsToken,
  getStorageToken,
} from '@nestjs/throttler';

/**
 * Rate limit key: the signed-in user when the bearer token verifies, otherwise the client IP.
 * A signed-in client has its own bucket and is not drained by others on the same IP,
 * and one anonymous client cannot drain the API for everyone.
 */
@Injectable()
export class ClientThrottlerGuard extends ThrottlerGuard {
  constructor(
    @Inject(getOptionsToken()) options: ThrottlerModuleOptions,
    @Inject(getStorageToken()) storageService: ThrottlerStorage,
    reflector: Reflector,
    private readonly jwt: JwtService,
  ) {
    super(options, storageService, reflector);
  }

  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const headers = (req.headers ?? {}) as Record<string, string | undefined>;
    const header = headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (token) {
      try {
        const claims = this.jwt.verify<{ sub: string }>(token, { algorithms: ['HS256'] });
        return `user:${claims.sub}`;
      } catch {
        /* an invalid token is treated as anonymous */
      }
    }
    return `ip:${String(req.ip ?? 'unknown')}`;
  }
}
