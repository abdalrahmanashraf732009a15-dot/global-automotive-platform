import * as webPush from 'web-push';
import { PUSH_TTL_SECONDS, WebPushTransport } from './push.transport';

/**
 * The sender, with web-push replaced by a mock (WP28).
 *
 * This is the only place the real transport is exercised, and it never reaches the
 * network: `sendNotification` is a jest mock, so the assertions are about the
 * request the library would have made. The VAPID pair below is a throwaway: it is
 * never used to sign anything a push service sees.
 */
jest.mock('web-push', () => {
  class WebPushError extends Error {
    readonly statusCode: number;
    constructor(message: string, statusCode: number) {
      super(message);
      this.statusCode = statusCode;
    }
  }
  return { sendNotification: jest.fn(), WebPushError };
});

const sendNotification = webPush.sendNotification as unknown as jest.Mock;

const VAPID = {
  publicKey: 'test-public-key-from-the-environment',
  privateKey: 'test-private-key-from-the-environment',
  subject: 'mailto:push-tests@example.test',
};
const TARGET = {
  endpoint: 'https://push.example.test/abc',
  p256dh: 'B' + 'a'.repeat(86),
  auth: 'c'.repeat(22),
};

describe('WebPushTransport', () => {
  beforeEach(() => sendNotification.mockReset());

  it('sends with the VAPID details it was given, and a bounded TTL', async () => {
    sendNotification.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
    const outcome = await new WebPushTransport(VAPID).send(TARGET, '{"title":"hi"}');

    expect(outcome).toEqual({ ok: true, statusCode: 201 });
    expect(sendNotification).toHaveBeenCalledTimes(1);
    const [subscription, payload, options] = sendNotification.mock.calls[0];
    expect(subscription).toEqual({
      endpoint: TARGET.endpoint,
      keys: { p256dh: TARGET.p256dh, auth: TARGET.auth },
    });
    expect(payload).toBe('{"title":"hi"}');
    expect(options.vapidDetails).toEqual({
      subject: VAPID.subject,
      publicKey: VAPID.publicKey,
      privateKey: VAPID.privateKey,
    });
    expect(options.contentEncoding).toBe('aes128gcm');
    expect(options.TTL).toBe(PUSH_TTL_SECONDS);
  });

  it('reports a rejected delivery instead of throwing, so one dead device stops nothing', async () => {
    sendNotification.mockRejectedValue(
      new webPush.WebPushError('gone', 410, {}, '', TARGET.endpoint),
    );
    const outcome = await new WebPushTransport(VAPID).send(TARGET, '{}');
    expect(outcome).toEqual({ ok: false, statusCode: 410 });
  });

  it('reports a request that never got an answer with a null status', async () => {
    sendNotification.mockRejectedValue(new Error('getaddrinfo ENOTFOUND push.example.test'));
    const outcome = await new WebPushTransport(VAPID).send(TARGET, '{}');
    expect(outcome).toEqual({ ok: false, statusCode: null });
  });
});
