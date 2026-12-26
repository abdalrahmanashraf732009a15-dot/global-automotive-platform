import { assertEmailConfig } from '../src/config/email-guard';
import { testConfig } from './helpers';

/**
 * The one failure mode account mail must not have is silence: a production process that
 * boots without a way to send, and locks a person out of their account with no error
 * anywhere. These four cases are the whole rule.
 */
describe('account email configuration', () => {
  const original = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = original;
  });

  it('allows the outbox outside production', () => {
    process.env.NODE_ENV = 'development';
    expect(() => assertEmailConfig(testConfig())).not.toThrow();
  });

  it('refuses the outbox in production, and says why', () => {
    process.env.NODE_ENV = 'production';
    expect(() => assertEmailConfig(testConfig())).toThrow(/EMAIL_TRANSPORT=http is required/);
  });

  it('names every variable the HTTP transport is missing', () => {
    process.env.NODE_ENV = 'production';
    const cfg = testConfig({
      email: {
        transport: 'http',
        from: null,
        providerUrl: null,
        providerApiKey: null,
        timeoutMs: 5000,
        outboxDir: '/tmp/gap-test-outbox',
      },
    });
    expect(() => assertEmailConfig(cfg)).toThrow(/EMAIL_FROM, EMAIL_PROVIDER_URL, EMAIL_PROVIDER_API_KEY/);
  });

  it('accepts the HTTP transport once all three are set', () => {
    process.env.NODE_ENV = 'production';
    const cfg = testConfig({
      email: {
        transport: 'http',
        from: 'no-reply@example.test',
        providerUrl: 'https://provider.example.test/send',
        providerApiKey: 'test-key',
        timeoutMs: 5000,
        outboxDir: '/tmp/gap-test-outbox',
      },
    });
    expect(() => assertEmailConfig(cfg)).not.toThrow();
  });
});
