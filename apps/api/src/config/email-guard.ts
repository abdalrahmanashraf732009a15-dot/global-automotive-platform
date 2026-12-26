import { AppConfig } from './env';

/**
 * A production boot must not silently drop account mail.
 *
 * The outbox transport writes a file; in production that means a reset link nobody can
 * receive, and a person locked out of their account with no error anywhere. So a
 * production process refuses to start unless the HTTP transport is configured with every
 * variable it needs, and the message names the ones that are missing — a failed boot is
 * loud, a silently unsent email is not.
 *
 * Outside production (development, test, preview) the outbox is the supported default: it
 * opens no socket, and the link is readable in the directory the operator chose.
 */
export function assertEmailConfig(cfg: AppConfig): void {
  if (process.env.NODE_ENV !== 'production') return;
  if (cfg.email.transport !== 'http') {
    throw new Error(
      'EMAIL_TRANSPORT=http is required in production: the outbox transport writes a file, ' +
        'and a password reset link written to a file is a link nobody receives',
    );
  }
  const missing = (
    [
      ['EMAIL_FROM', cfg.email.from],
      ['EMAIL_PROVIDER_URL', cfg.email.providerUrl],
      ['EMAIL_PROVIDER_API_KEY', cfg.email.providerApiKey],
    ] as const
  )
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length) {
    throw new Error(`EMAIL_TRANSPORT=http requires ${missing.join(', ')}`);
  }
}
