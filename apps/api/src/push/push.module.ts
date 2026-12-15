import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { APP_CONFIG, AppConfig } from '../config/env';
import { PushController } from './push.controller';
import { PushService } from './push.service';
import { PUSH_TRANSPORT, PushTransport, WebPushTransport } from './push.transport';

/**
 * Web Push (WP28).
 *
 * The transport is provided here rather than inside the service so it can be
 * replaced in a test with something that records a send instead of making one:
 * `Test.createTestingModule(...).overrideProvider(PUSH_TRANSPORT)`. With no VAPID
 * keys in the environment the provider is null, and the service reports push as
 * not configured instead of failing at boot - CI and a fresh clone have no keys.
 */
@Module({
  imports: [AuthModule],
  controllers: [PushController],
  providers: [
    PushService,
    {
      provide: PUSH_TRANSPORT,
      inject: [APP_CONFIG],
      useFactory: (cfg: AppConfig): PushTransport | null =>
        cfg.vapid ? new WebPushTransport(cfg.vapid) : null,
    },
  ],
  exports: [PushService],
})
export class PushModule {}
