import {
  DynamicModule,
  Inject,
  Injectable,
  MiddlewareConsumer,
  Module,
  NestModule,
  OnApplicationShutdown,
  OnModuleInit,
  RequestMethod,
  Type,
} from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AccountsModule } from './accounts/accounts.module';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { BuildsModule } from './builds/builds.module';
import { GarageModule } from './garage/garage.module';
import { CurrencyModule } from './currency/currency.module';
import { StudioModule } from './studio/studio.module';
import { ClientThrottlerGuard } from './common/throttle.guard';
import { ServerToServerRateLimitMiddleware } from './common/throttle/server-limit.middleware';
import { RATE_LIMIT_REDIS } from './common/throttle/redis-token';
import { PublicCacheInterceptor } from './common/public-cache';
import { RedisThrottlerStorage, createRateLimitRedis } from './common/throttle/redis-store';
import type Redis from 'ioredis';

export { RATE_LIMIT_REDIS };

/** Connects the rate limit Redis client during app init and closes it on shutdown. */
@Injectable()
class RateLimitRedisLifecycle implements OnModuleInit, OnApplicationShutdown {
  constructor(@Inject(RATE_LIMIT_REDIS) private readonly redis: Redis | null) {}

  async onModuleInit(): Promise<void> {
    // Awaited by app init: requests start only after the client is ready or has failed.
    if (this.redis) await this.redis.connect().catch(() => {});
  }

  onApplicationShutdown(): void {
    if (this.redis) this.redis.disconnect();
  }
}
import { CommunityModule } from './community/community.module';
import { ContactModule } from './contact/contact.module';
import { APP_CONFIG, AppConfig } from './config/env';
import { DbModule } from './db/db.module';
import { features } from './common/features';
import { MonitoringModule } from './monitoring/monitoring.module';
import { LicensesModule } from './licenses/licenses.module';
import { MarketplaceModule } from './marketplace/marketplace.module';
import { ModerationModule } from './moderation/moderation.module';
import { MediaModule } from './media/media.module';
import { PartsModule } from './parts/parts.module';
import { ServiceCentersModule } from './service-centers/service-centers.module';
import { PushModule } from './push/push.module';
import { SearchModule } from './search/search.module';
import { SecurityModule } from './security/security.module';
import { UsersModule } from './users/users.module';
import { VdvModule } from './vdv/vdv.module';
import { CatalogueModule } from './catalogue/catalogue.module';
import { VehiclesModule } from './vehicles/vehicles.module';

@Module({})
export class AppModule implements NestModule {
  /**
   * The web tier's own bucket, applied to every route. SecurityModule owns the visitor's
   * bucket and the rest of the edge layer; this one is wired here because it is the
   * deployment's ceiling rather than a visitor protection, and it must exist whether or
   * not the security layer is loaded. Each request is counted by exactly one of the two:
   * a browser-marked request is passed through here, a server-to-server request is passed
   * through there.
   */
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(ServerToServerRateLimitMiddleware)
      .forRoutes({ path: '*splat', method: RequestMethod.ALL });
  }

  static register(cfg: AppConfig): DynamicModule {
    const rateLimitRedis = cfg.redisUrl ? createRateLimitRedis(cfg.redisUrl) : null;
    /* The hidden surfaces (order 060 WP57). The store and the dealer directory are
       kept in this build and mounted only when their flag is on, so the default
       boot has no cart, no checkout, no orders, no payments and no dealer route at
       all, and a request to one of them is answered 410 by the middleware in
       app.setup.ts. */
    const flags = features();
    const featureModules: (Type<unknown> | DynamicModule)[] = [
      /* The store shell: the cart, the checkout, the orders and the payments live
         here in the phase that builds them. Mounted only with FEATURE_STORE=true. */
      ...(flags.store ? [MarketplaceModule] : []),
      /* FEATURE_DEALERS has no module to mount in this build: the dealer directory
         is a web page over the collected records, and the API has no dealer route.
         The flag still decides the answer to /dealers, which the middleware in
         app.setup.ts refuses with 410 while it is off. */
    ];
    return {
      module: AppModule,
      global: true,
      providers: [
        { provide: APP_CONFIG, useValue: cfg },
        { provide: APP_GUARD, useClass: ClientThrottlerGuard },
        { provide: APP_INTERCEPTOR, useClass: PublicCacheInterceptor },
        { provide: RATE_LIMIT_REDIS, useValue: rateLimitRedis },
        RateLimitRedisLifecycle,
      ],
      exports: [APP_CONFIG, RATE_LIMIT_REDIS],
      imports: [
        ThrottlerModule.forRoot({
          throttlers: [{ name: 'default', ttl: 60_000, limit: cfg.rateLimitPerMinute }],
          // REDIS_URL set -> shared Redis store (two instances count together);
          // unset -> @nestjs/throttler's in-memory store (local dev and tests).
          ...(rateLimitRedis ? { storage: new RedisThrottlerStorage(rateLimitRedis) } : {}),
        }),
        DbModule,
        AuthModule,
        AdminModule,
        UsersModule,
        VehiclesModule,
        CatalogueModule,
        VdvModule,
        MediaModule,
        LicensesModule,
        MonitoringModule,
        PartsModule,
        ServiceCentersModule,
        MarketplaceModule,
        CommunityModule,
        ModerationModule,
        BuildsModule,
        GarageModule,
        StudioModule,
        SearchModule,
        CurrencyModule,
        ContactModule,
        AccountsModule,
        PushModule,
        SecurityModule.register(cfg),
        ...featureModules,
      ],
    };
  }
}
