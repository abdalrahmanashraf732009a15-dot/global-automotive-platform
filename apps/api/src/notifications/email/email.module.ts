import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../../config/env';
import { EMAIL_TRANSPORT, EmailTransport } from './email.types';
import { HttpEmailTransport } from './http.transport';
import { OutboxEmailTransport } from './outbox.transport';

/**
 * Which transport a build gets is a configuration fact, decided in one place:
 *
 *   * `outbox` (the default outside production) writes each message to a file under
 *     EMAIL_OUTBOX_DIR, outside the repository, and opens no socket;
 *   * `http` posts to the provider named by EMAIL_PROVIDER_URL with EMAIL_PROVIDER_API_KEY,
 *     and a production boot refuses to start without all three (config/email-guard.ts).
 *
 * Nothing above this file knows which one is in use: the reset flow injects EMAIL_TRANSPORT
 * and calls send().
 */

@Global()
@Module({
  providers: [
    {
      provide: EMAIL_TRANSPORT,
      inject: [APP_CONFIG],
      useFactory: (cfg: AppConfig): EmailTransport => {
        if (cfg.email.transport === 'http') {
          /* config/email-guard.ts has already refused a production boot without these, so
             reaching here with a missing one is a programming error, not a deployment one. */
          return new HttpEmailTransport({
            url: cfg.email.providerUrl ?? '',
            apiKey: cfg.email.providerApiKey ?? '',
            from: cfg.email.from ?? '',
            timeoutMs: cfg.email.timeoutMs,
          });
        }
        return new OutboxEmailTransport(cfg.email.outboxDir);
      },
    },
  ],
  exports: [EMAIL_TRANSPORT],
})
export class EmailModule {}
