import { DynamicModule, Global, Module } from '@nestjs/common';
import { AppConfig } from '../../config/env';
import { EmailService } from './email.service';
import { EMAIL_TRANSPORT } from './email.types';
import type { EmailTransport } from './email.types';
import { HttpEmailTransport } from './http.transport';
import { OutboxEmailTransport } from './outbox.transport';

/**
 * Builds the transport the configuration asks for. A misconfigured provider throws here,
 * while the app is being created, instead of failing on the first password reset.
 */
export function createEmailTransport(cfg: AppConfig): EmailTransport {
  if (cfg.emailTransport === 'http') {
    const missing = [
      cfg.emailProviderUrl ? null : 'EMAIL_PROVIDER_URL',
      cfg.emailProviderApiKey ? null : 'EMAIL_PROVIDER_API_KEY',
      cfg.emailFrom ? null : 'EMAIL_FROM',
    ].filter((x): x is string => x !== null);
    if (missing.length) throw new Error(`EMAIL_TRANSPORT=http needs ${missing.join(', ')}`);
    return new HttpEmailTransport({
      url: cfg.emailProviderUrl as string,
      apiKey: cfg.emailProviderApiKey as string,
      from: cfg.emailFrom as string,
      timeoutMs: cfg.emailSendTimeoutMs,
    });
  }
  return new OutboxEmailTransport(cfg.emailOutboxDir);
}

/** Global: any module that sends account email injects EmailService without importing this one. */
@Global()
@Module({})
export class EmailModule {
  static register(cfg: AppConfig): DynamicModule {
    return {
      module: EmailModule,
      providers: [{ provide: EMAIL_TRANSPORT, useValue: createEmailTransport(cfg) }, EmailService],
      exports: [EMAIL_TRANSPORT, EmailService],
    };
  }
}
