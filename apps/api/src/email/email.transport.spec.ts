const mockSendMail = jest.fn();
const mockClose = jest.fn();

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({ sendMail: mockSendMail, close: mockClose })),
}));

import { createTransport } from 'nodemailer';
import { loadEmailConfig } from '../config/env';
import { createEmailTransport, SmtpTransport, UnconfiguredTransport } from './email.transport';

const JWT = 'jwt-secret-jwt-secret-jwt-secret-0123456789';

function smtpConfig() {
  return loadEmailConfig(
    {
      EMAIL_PROVIDER: 'resend',
      EMAIL_FROM: 'VISION <no-reply@vision.example>',
      EMAIL_REPLY_TO: 'support@vision.example',
      RESEND_API_KEY: 're_test_key',
    },
    ['https://vision.example'],
    JWT,
  );
}

describe('email transport', () => {
  beforeEach(() => {
    mockSendMail.mockReset();
    mockClose.mockReset();
    jest.mocked(createTransport).mockClear();
  });

  it('has no transport at all when no provider is configured, and says so', async () => {
    const transport = createEmailTransport(loadEmailConfig({}, ['https://vision.example'], JWT));
    expect(transport).toBeInstanceOf(UnconfiguredTransport);
    expect(transport.kind).toBe('unconfigured');
    expect(transport.provider).toBeNull();
    await expect(
      transport.send({ to: 'a@b.example', subject: 's', html: '<p>x</p>', text: 'x' }),
    ).resolves.toEqual({ status: 'skipped', reason: 'EMAIL_PROVIDER is not set' });
    await expect(transport.close()).resolves.toBeUndefined();
  });

  it('builds an SMTP transport for the configured provider, with a timeout on every step', () => {
    const transport = createEmailTransport(smtpConfig());
    expect(transport).toBeInstanceOf(SmtpTransport);
    expect(transport.kind).toBe('smtp');
    expect(transport.provider).toBe('resend');
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.resend.com',
        port: 465,
        secure: true,
        auth: { user: 'resend', pass: 're_test_key' },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
        pool: false,
      }),
    );
  });

  it('sends the rendered message with the configured sender and the default reply-to', async () => {
    mockSendMail.mockResolvedValue({ messageId: '<abc@resend>' });
    const transport = createEmailTransport(smtpConfig());
    await expect(
      transport.send({
        to: 'driver@example.com',
        subject: 'أهلًا بك في VISION',
        html: '<html><body>مرحبا</body></html>',
        text: 'مرحبا',
      }),
    ).resolves.toEqual({ status: 'sent', messageId: '<abc@resend>' });
    expect(mockSendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'VISION <no-reply@vision.example>',
        to: 'driver@example.com',
        subject: 'أهلًا بك في VISION',
        text: 'مرحبا',
        replyTo: 'support@vision.example',
      }),
    );
  });

  it('lets one message override the reply-to', async () => {
    mockSendMail.mockResolvedValue({ messageId: '<def@resend>' });
    const transport = createEmailTransport(smtpConfig());
    await transport.send({
      to: 'driver@example.com',
      subject: 's',
      html: '<p>x</p>',
      text: 'x',
      replyTo: 'someone@example.com',
    });
    expect(mockSendMail).toHaveBeenCalledWith(
      expect.objectContaining({ replyTo: 'someone@example.com' }),
    );
  });

  it('propagates a provider failure instead of reporting a send that did not happen', async () => {
    mockSendMail.mockRejectedValue(new Error('550 mailbox unavailable'));
    const transport = createEmailTransport(smtpConfig());
    await expect(
      transport.send({ to: 'gone@example.com', subject: 's', html: '<p>x</p>', text: 'x' }),
    ).rejects.toThrow('550 mailbox unavailable');
  });

  it('closes the underlying connection', async () => {
    const transport = createEmailTransport(smtpConfig());
    await transport.close();
    expect(mockClose).toHaveBeenCalled();
  });
});
