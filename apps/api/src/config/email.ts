import { createHmac } from 'node:crypto';

/**
 * Everything the mailer needs, read once at boot.
 *
 * No provider is configured by default, and that is a supported state: the service
 * then renders and logs and sends nothing. What is *not* supported is half a
 * configuration — a provider with no key, or a key with no sender address — because
 * that is a mailer that silently drops every message. Those fail at boot instead.
 */
export type EmailProvider = 'resend' | 'sendgrid' | 'smtp';

export interface EmailConfig {
  /** Null = no provider configured: nothing is sent, and every send reports `skipped`. */
  provider: EmailProvider | null;
  host: string | null;
  port: number;
  /** TLS from the first byte (implicit TLS, port 465) as opposed to STARTTLS (587). */
  secure: boolean;
  user: string | null;
  password: string | null;
  /** The sender: `VISION <no-reply@example.com>`. */
  from: string;
  replyTo: string | null;
  /** Absolute site origin the links in a message point at, with no trailing slash. */
  appBaseUrl: string;
  /** HMAC key for the one-time links. Derived from the JWT secret when unset. */
  linkSecret: string;
  verifyTtlHours: number;
  resetTtlMinutes: number;
}

/** The SMTP endpoints of the two hosted providers, and the variable their key lives in. */
const HOSTED: Record<
  'resend' | 'sendgrid',
  { host: string; port: number; secure: boolean; user: string; keyEnv: string }
> = {
  resend: {
    host: 'smtp.resend.com',
    port: 465,
    secure: true,
    user: 'resend',
    keyEnv: 'RESEND_API_KEY',
  },
  sendgrid: {
    host: 'smtp.sendgrid.net',
    port: 587,
    secure: false,
    user: 'apikey',
    keyEnv: 'SENDGRID_API_KEY',
  },
};

export function loadEmailConfig(
  env: NodeJS.ProcessEnv,
  webOrigins: string[],
  jwtSecret: string,
): EmailConfig {
  const raw = (env.EMAIL_PROVIDER ?? '').trim().toLowerCase();
  const provider = raw === '' ? null : (raw as EmailProvider);
  if (
    provider !== null &&
    provider !== 'resend' &&
    provider !== 'sendgrid' &&
    provider !== 'smtp'
  ) {
    throw new Error(`EMAIL_PROVIDER must be "resend", "sendgrid", "smtp" or unset (got "${raw}")`);
  }

  const common = {
    from: '',
    replyTo: (env.EMAIL_REPLY_TO ?? '').trim() || null,
    appBaseUrl: resolveAppBaseUrl(env, webOrigins),
    linkSecret: resolveLinkSecret(env, jwtSecret),
    verifyTtlHours: intBetween('EMAIL_VERIFY_TTL_HOURS', env.EMAIL_VERIFY_TTL_HOURS, 24, 1, 168),
    resetTtlMinutes: intBetween('EMAIL_RESET_TTL_MINUTES', env.EMAIL_RESET_TTL_MINUTES, 30, 5, 240),
  };

  if (provider === null) {
    return {
      provider: null,
      host: null,
      port: 0,
      secure: false,
      user: null,
      password: null,
      ...common,
    };
  }

  const from = (env.EMAIL_FROM ?? '').trim();
  if (!from.includes('@')) {
    throw new Error(
      'EMAIL_FROM must be set to the sender address (for example "VISION <no-reply@vision.example>") when EMAIL_PROVIDER is set',
    );
  }

  if (provider === 'smtp') {
    const host = (env.EMAIL_SMTP_HOST ?? '').trim();
    if (!host) throw new Error('EMAIL_SMTP_HOST must be set when EMAIL_PROVIDER=smtp');
    const port = intBetween('EMAIL_SMTP_PORT', env.EMAIL_SMTP_PORT, 587, 1, 65535);
    const password = (env.EMAIL_SMTP_PASSWORD ?? '').trim();
    if (!password) throw new Error('EMAIL_SMTP_PASSWORD must be set when EMAIL_PROVIDER=smtp');
    return {
      provider,
      host,
      port,
      secure: booleanAt('EMAIL_SMTP_SECURE', env.EMAIL_SMTP_SECURE, port === 465),
      user: (env.EMAIL_SMTP_USER ?? '').trim() || null,
      password,
      ...common,
      from,
    };
  }

  const hosted = HOSTED[provider];
  const password = (env[hosted.keyEnv] ?? '').trim();
  if (!password) throw new Error(`${hosted.keyEnv} must be set when EMAIL_PROVIDER=${provider}`);
  return {
    provider,
    host: hosted.host,
    port: hosted.port,
    secure: hosted.secure,
    user: hosted.user,
    password,
    ...common,
    from,
  };
}

function resolveAppBaseUrl(env: NodeJS.ProcessEnv, webOrigins: string[]): string {
  const raw = (env.EMAIL_APP_BASE_URL ?? '').trim() || webOrigins[0] || 'http://localhost:3000';
  if (!/^https?:\/\//.test(raw)) {
    throw new Error(`EMAIL_APP_BASE_URL must start with http:// or https:// (got "${raw}")`);
  }
  return raw.replace(/\/+$/, '');
}

/**
 * The links are signed with their own key, derived from the JWT secret when
 * EMAIL_LINK_SECRET is unset. Deriving keeps the deployment one secret lighter without
 * making the two purposes share a key: an access token can never be replayed as a
 * confirmation link, and rotating the JWT secret also retires outstanding links.
 */
function resolveLinkSecret(env: NodeJS.ProcessEnv, jwtSecret: string): string {
  const explicit = (env.EMAIL_LINK_SECRET ?? '').trim();
  if (explicit) {
    if (explicit.length < 32) throw new Error('EMAIL_LINK_SECRET must be at least 32 characters');
    return explicit;
  }
  return createHmac('sha256', jwtSecret).update('vision-email-links:v1').digest('hex');
}

function intBetween(
  name: string,
  raw: string | undefined,
  dflt: number,
  min: number,
  max: number,
): number {
  const value = (raw ?? '').trim();
  if (value === '') return dflt;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max} (got "${value}")`);
  }
  return parsed;
}

function booleanAt(name: string, raw: string | undefined, dflt: boolean): boolean {
  const value = (raw ?? '').trim().toLowerCase();
  if (value === '') return dflt;
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  throw new Error(`${name} must be "true" or "false" (got "${value}")`);
}
