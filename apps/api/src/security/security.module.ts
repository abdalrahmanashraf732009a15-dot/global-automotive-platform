import {
  DynamicModule,
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/env';
import { CorsAllowlistMiddleware } from './cors.middleware';
import { CsrfMiddleware } from './csrf.middleware';
import { SecurityRateLimitMiddleware } from './rate-limit.middleware';

/**
 * The edge security layer, applied to every route before Nest's guards and pipes:
 *
 * 1. SecurityRateLimitMiddleware - the client bucket: per-visitor-IP ceiling (429 with
 *    RateLimit-* headers). The web tier's own bucket is ServerToServerRateLimitMiddleware,
 *    wired in AppModule: it is the deployment's ceiling rather than a visitor protection,
 *    and it must hold whether or not this layer is loaded.
 * 2. CorsAllowlistMiddleware     - explicit origin allowlist, unknown origin refused.
 * 3. CsrfMiddleware              - same-origin plus token for cookie-authenticated writes.
 *
 * Order matters: the limiter runs first so a flood is refused before any other work,
 * and CORS runs before CSRF so a cross-site request is refused for the reason that
 * actually applies to it. The per-route, per-user limits stay where they are
 * (@nestjs/throttler guard + @Throttle on /auth and /contact); this module is the
 * coarse edge layer in front of them.
 *
 * register(cfg) carries the config into the module's own injector, so the layer works
 * in any app that imports it and never depends on a provider declared somewhere else.
 */
@Module({})
export class SecurityModule implements NestModule {
  static register(cfg: AppConfig): DynamicModule {
    return {
      module: SecurityModule,
      providers: [
        { provide: APP_CONFIG, useValue: cfg },
        SecurityRateLimitMiddleware,
        CorsAllowlistMiddleware,
        CsrfMiddleware,
      ],
    };
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(SecurityRateLimitMiddleware, CorsAllowlistMiddleware, CsrfMiddleware)
      .forRoutes({ path: '*splat', method: RequestMethod.ALL });
  }
}
