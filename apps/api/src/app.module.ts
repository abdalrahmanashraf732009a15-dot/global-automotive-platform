import {
  DynamicModule,
  Inject,
  Injectable,
  Module,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AccountsModule } from './accounts/accounts.module';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { BuildsModule } from './builds/builds.module';
import { CurrencyModule } from './currency/currency.module';
import { StudioModule } from './studio/studio.module';
import { ClientThrottlerGuard } from './common/throttle.guard';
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
import { EmailModule } from './email/email.module';
import { MonitoringModule } from './monitoring/monitoring.module';
import { LicensesModule } from './licenses/licenses.module';
import { MarketplaceModule } from './marketplace/marketplace.module';
import { MediaModule } from './media/media.module';
import { PartsModule } from './parts/parts.module';
import { PushModule } from './push/push.module';
import { SearchModule } from './search/search.module';
import { SecurityModule } from './security/security.module';
import { UsersModule } from './users/users.module';
import { VdvModule } from './vdv/vdv.module';
import { VehiclesModule } from './vehicles/vehicles.module';

@Module({})
export class AppModule {
  static register(cfg: AppConfig): DynamicModule {
    const rateLimitRedis = cfg.redisUrl ? createRateLimitRedis(cfg.redisUrl) : null;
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
        VdvModule,
        MediaModule,
        LicensesModule,
        MonitoringModule,
        PartsModule,
        MarketplaceModule,
        CommunityModule,
        BuildsModule,
        StudioModule,
        SearchModule,
        CurrencyModule,
        ContactModule,
        AccountsModule,
        PushModule,
        SecurityModule.register(cfg),
        EmailModule.register(cfg),
      ],
    };
  }
}
