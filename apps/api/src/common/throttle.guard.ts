import { ExecutionContext, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  ThrottlerException,
  ThrottlerGuard,
  ThrottlerModuleOptions,
  ThrottlerStorage,
  getOptionsToken,
  getStorageToken,
} from '@nestjs/throttler';
import { APP_CONFIG, AppConfig } from '../config/env';
import { recordStoreError, resolveStoreErrorMode } from './throttle/store-error';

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
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {
    super(options, storageService, reflector);
  }

  /**
   * A ThrottlerException is a normal 429 and passes through. Any other error means the
   * storage layer (Redis) failed: apply the configured policy - open (allow, loud log +
   * counter) or closed (503 in the standard error shape). Default: open for public
   * routes, closed for /auth/*.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      return await super.canActivate(context);
    } catch (err) {
      if (err instanceof ThrottlerException) throw err;
      const req = context.switchToHttp().getRequest<{ url?: string }>();
      const path = String(req.url ?? '');
      const mode = resolveStoreErrorMode(this.cfg.rateLimitOnStoreError, path);
      recordStoreError(mode, path, err);
      if (mode === 'open') return true;
      throw new ServiceUnavailableException({
        code: 'RATE_LIMIT_STORE_UNAVAILABLE',
        message: 'Rate limit store unavailable',
      });
    }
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
