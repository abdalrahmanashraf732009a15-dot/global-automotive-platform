import { Global, Inject, Logger, Module } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../../config/env';
import { EMAIL_TRANSPORT, EmailTransport, OutgoingEmail } from './email.types';

/**
 * The transport a build without one gets: it opens no socket, writes nothing, and logs the
 * recipient and the subject only. The link is never logged — a link in a log is a leaked
 * link — so a deployment that forgot to configure a transport sends nothing and says so,
 * rather than pretending or dumping the token somewhere it will be read.
 *
 * The concrete transports (the outbox used in development and the HTTP one used in
 * production) live beside this file and replace this binding in the same package that
 * ships them.
 */
class UnconfiguredTransport implements EmailTransport {
  readonly kind = 'outbox' as const;
  private readonly log = new Logger('EmailUnconfigured');
  async send(email: OutgoingEmail): Promise<void> {
    this.log.warn(`no email transport configured: "${email.subject}" to ${email.to} was not sent`);
  }
}

@Global()
@Module({
  providers: [
    {
      provide: EMAIL_TRANSPORT,
      inject: [APP_CONFIG],
      useFactory: (_cfg: AppConfig): EmailTransport => new UnconfiguredTransport(),
    },
  ],
  exports: [EMAIL_TRANSPORT],
})
export class EmailModule {}
