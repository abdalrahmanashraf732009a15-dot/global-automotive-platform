import { loadEmailConfig } from '../config/env';

const JWT = 'jwt-secret-jwt-secret-jwt-secret-0123456789';

function env(over: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return { ...over };
}

describe('mail configuration', () => {
  it('is off when no provider is named, and still usable for rendering', () => {
    const cfg = loadEmailConfig(env(), ['http://localhost:3000'], JWT);
    expect(cfg.provider).toBeNull();
    expect(cfg.password).toBeNull();
    expect(cfg.appBaseUrl).toBe('http://localhost:3000');
    expect(cfg.verifyTtlHours).toBe(24);
    expect(cfg.resetTtlMinutes).toBe(30);
    expect(cfg.linkSecret).toHaveLength(64);
  });

  it('derives a link key that is not the JWT secret itself', () => {
    const cfg = loadEmailConfig(env(), ['http://localhost:3000'], JWT);
    expect(cfg.linkSecret).not.toBe(JWT);
    expect(loadEmailConfig(env(), ['http://localhost:3000'], JWT).linkSecret).toBe(cfg.linkSecret);
    expect(loadEmailConfig(env(), ['http://localhost:3000'], `${JWT}x`).linkSecret).not.toBe(
      cfg.linkSecret,
    );
  });

  it('maps resend to its SMTP endpoint and reads RESEND_API_KEY', () => {
    const cfg = loadEmailConfig(
      env({
        EMAIL_PROVIDER: 'resend',
        EMAIL_FROM: 'VISION <no-reply@vision.example>',
        RESEND_API_KEY: 're_test_key',
      }),
      ['https://vision.example'],
      JWT,
    );
    expect(cfg).toMatchObject({
      provider: 'resend',
      host: 'smtp.resend.com',
      port: 465,
      secure: true,
      user: 'resend',
      password: 're_test_key',
      from: 'VISION <no-reply@vision.example>',
      appBaseUrl: 'https://vision.example',
    });
  });

  it('refuses SendGrid with the reason the project does not use it', () => {
    expect(() =>
      loadEmailConfig(
        env({ EMAIL_PROVIDER: 'SendGrid', EMAIL_FROM: 'no-reply@vision.example' }),
        ['https://vision.example'],
        JWT,
      ),
    ).toThrow('SendGrid has no permanent free plan');
  });

  it("defaults the sender to Resend's test address and says so", () => {
    const cfg = loadEmailConfig(
      env({ EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_test_key' }),
      ['https://vision.example'],
      JWT,
    );
    expect(cfg.from).toBe('VISION <onboarding@resend.dev>');
    expect(cfg.usesTestSender).toBe(true);
  });

  it('stops calling the sender a test sender once a real address is set', () => {
    const cfg = loadEmailConfig(
      env({
        EMAIL_PROVIDER: 'resend',
        RESEND_API_KEY: 're_test_key',
        EMAIL_FROM: 'VISION <no-reply@mail.vision.example>',
      }),
      ['https://vision.example'],
      JWT,
    );
    expect(cfg.usesTestSender).toBe(false);
    expect(cfg.from).toBe('VISION <no-reply@mail.vision.example>');
  });

  it('takes a self-hosted SMTP server from the EMAIL_SMTP_* variables', () => {
    const cfg = loadEmailConfig(
      env({
        EMAIL_PROVIDER: 'smtp',
        EMAIL_FROM: 'no-reply@vision.example',
        EMAIL_SMTP_HOST: 'mail.internal',
        EMAIL_SMTP_PORT: '2525',
        EMAIL_SMTP_USER: 'mailer',
        EMAIL_SMTP_PASSWORD: 'secret',
        EMAIL_SMTP_SECURE: 'false',
      }),
      ['https://vision.example'],
      JWT,
    );
    expect(cfg).toMatchObject({
      provider: 'smtp',
      host: 'mail.internal',
      port: 2525,
      secure: false,
      user: 'mailer',
      password: 'secret',
    });
  });

  it('assumes implicit TLS for port 465 and STARTTLS for anything else', () => {
    const base = {
      EMAIL_PROVIDER: 'smtp',
      EMAIL_FROM: 'a@b.example',
      EMAIL_SMTP_HOST: 'h',
      EMAIL_SMTP_PASSWORD: 'p',
    };
    expect(loadEmailConfig(env({ ...base, EMAIL_SMTP_PORT: '465' }), [], JWT).secure).toBe(true);
    expect(loadEmailConfig(env({ ...base, EMAIL_SMTP_PORT: '587' }), [], JWT).secure).toBe(false);
  });

  it('strips a trailing slash from the site origin so links do not double it', () => {
    const cfg = loadEmailConfig(env({ EMAIL_APP_BASE_URL: 'https://vision.example/' }), [], JWT);
    expect(cfg.appBaseUrl).toBe('https://vision.example');
  });

  it.each([
    [
      'a provider without its key',
      { EMAIL_PROVIDER: 'resend', EMAIL_FROM: 'no-reply@vision.example' },
      'RESEND_API_KEY must be set when EMAIL_PROVIDER=resend',
    ],
    ['a sender that is not an address', { EMAIL_FROM: 'VISION' }, 'EMAIL_FROM must be a sender'],
    ['an unknown provider', { EMAIL_PROVIDER: 'mailgun' }, 'EMAIL_PROVIDER must be'],
    [
      'a self-hosted server with no host',
      { EMAIL_PROVIDER: 'smtp', EMAIL_FROM: 'no-reply@vision.example', EMAIL_SMTP_PASSWORD: 'p' },
      'EMAIL_SMTP_HOST must be set',
    ],
    [
      'a self-hosted server with no password',
      { EMAIL_PROVIDER: 'smtp', EMAIL_FROM: 'no-reply@vision.example', EMAIL_SMTP_HOST: 'h' },
      'EMAIL_SMTP_PASSWORD must be set',
    ],
    ['a link secret that is too short', { EMAIL_LINK_SECRET: 'short' }, 'at least 32 characters'],
    ['an origin with no scheme', { EMAIL_APP_BASE_URL: 'vision.example' }, 'must start with http'],
    ['a verify lifetime of zero', { EMAIL_VERIFY_TTL_HOURS: '0' }, 'EMAIL_VERIFY_TTL_HOURS'],
    [
      'a reset lifetime that is not a number',
      { EMAIL_RESET_TTL_MINUTES: 'soon' },
      'EMAIL_RESET_TTL_MINUTES',
    ],
  ])('refuses %s at boot', (_label, over, message) => {
    expect(() => loadEmailConfig(env(over), [], JWT)).toThrow(message);
  });
});
