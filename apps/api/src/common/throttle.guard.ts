import {
  ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  ThrottlerGuard,
  ThrottlerLimitDetail,
  ThrottlerModuleOptions,
  ThrottlerRequest,
  ThrottlerStorage,
  getOptionsToken,
  getStorageToken,
} from '@nestjs/throttler';
import { APP_CONFIG, AppConfig } from '../config/env';
import { READ_ROUTE } from './read-route.decorator';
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
   * A catalogue read answers with the read limit from the running configuration, not the
   * default one: one page open costs two requests on the list route, and the web app calls the
   * API from its own server, so every reader shares one bucket. At the 60/minute default a
   * reader reached the limit after about thirty page opens.
   */
  protected async handleRequest(props: ThrottlerRequest): Promise<boolean> {
    const isRead = this.reflector.getAllAndOverride<boolean>(READ_ROUTE, [
      props.context.getHandler(),
      props.context.getClass(),
    ]);
    if (!isRead) return super.handleRequest(props);
    return super.handleRequest({ ...props, limit: this.cfg.rateLimitReadsPerMinute });
  }

  /**
   * A 429 from this guard (a ThrottlerException, or the honest HttpException that
   * throwThrottlingException raises) is the normal limit and passes through. Any other error
   * means the storage layer (Redis) failed: apply the configured policy - open (allow, loud log
   * + counter) or closed (503 in the standard error shape). Default: open for public routes,
   * closed for /auth/*.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    try {
      return await super.canActivate(context);
    } catch (err) {
      // Not only ThrottlerException: a limit that fails here must never be read as a store
      // failure and opened up.
      if (err instanceof HttpException) throw err;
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

  /**
   * A rate-limited request answers 429 with a sentence a person can read and a Retry-After a
   * client can obey. The library's defaults are the framework's own exception text
   * ("ThrottlerException: Too Many Requests") and the remaining block in milliseconds, which
   * every HTTP client reads as seconds: a one-minute block asked the client to wait 60,000
   * seconds. The body keeps the one error shape the rest of the API uses (see ErrorFilter).
   */
  protected async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    const seconds = Math.max(1, Math.ceil(detail.timeToBlockExpire / 1000));
    const windowSeconds = Math.max(1, Math.round(detail.ttl / 1000));
    const second = seconds === 1 ? 'second' : 'seconds';
    const { res } = this.getRequestResponse(context);
    this.setResponseHeader(res, 'Retry-After', seconds);
    // The wait is in the Retry-After header, which is where a client looks for it, and in the
    // sentence. The body keeps the shared shape exactly: `details` is documented as the list of
    // validation messages, so a limit does not put an object there.
    throw new HttpException(
      {
        code: 'RATE_LIMITED',
        message:
          `Too many requests: this client may make ${detail.limit} requests per ` +
          `${windowSeconds} seconds on this route. Try again in ${seconds} ${second}.`,
      },
      429,
    );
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
