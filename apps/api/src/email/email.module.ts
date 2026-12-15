import { DynamicModule, Module } from '@nestjs/common';
import * as argon2 from 'argon2';
import { ARGON } from '../auth/auth.service';
import { AppConfig } from '../config/env';
import { createEmailTransport } from './email.transport';
import { EMAIL_TRANSPORT, EmailService, PASSWORD_HASHER } from './email.service';

/**
 * Wires the mailer to the configuration the API booted with.
 *
 * The transport is built once, at module registration, so a broken mail configuration
 * is a boot failure rather than a surprise on the first sign-up. The password hasher is
 * the same argon2id setting the auth service uses (`ARGON`), imported rather than copied
 * so a new password and a reset password are stored the same way.
 */
@Module({})
export class EmailModule {
  static register(cfg: AppConfig): DynamicModule {
    return {
      module: EmailModule,
      providers: [
        EmailService,
        { provide: EMAIL_TRANSPORT, useValue: createEmailTransport(cfg.email) },
        { provide: PASSWORD_HASHER, useValue: (password: string) => argon2.hash(password, ARGON) },
      ],
      exports: [EmailService],
    };
  }
}
