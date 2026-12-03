import { DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { BuildsModule } from './builds/builds.module';
import { ClientThrottlerGuard } from './common/throttle.guard';
import { CommunityModule } from './community/community.module';
import { APP_CONFIG, AppConfig } from './config/env';
import { DbModule } from './db/db.module';
import { HealthModule } from './health/health.module';
import { LicensesModule } from './licenses/licenses.module';
import { MarketplaceModule } from './marketplace/marketplace.module';
import { MediaModule } from './media/media.module';
import { PartsModule } from './parts/parts.module';
import { UsersModule } from './users/users.module';
import { VehiclesModule } from './vehicles/vehicles.module';

@Module({})
export class AppModule {
  static register(cfg: AppConfig): DynamicModule {
    return {
      module: AppModule,
      global: true,
      providers: [
        { provide: APP_CONFIG, useValue: cfg },
        { provide: APP_GUARD, useClass: ClientThrottlerGuard },
      ],
      exports: [APP_CONFIG],
      imports: [
        ThrottlerModule.forRoot({
          throttlers: [{ name: 'default', ttl: 60_000, limit: cfg.rateLimitPerMinute }],
        }),
        DbModule,
        AuthModule,
        UsersModule,
        VehiclesModule,
        MediaModule,
        LicensesModule,
        HealthModule,
        PartsModule,
        MarketplaceModule,
        CommunityModule,
        BuildsModule,
      ],
    };
  }
}
