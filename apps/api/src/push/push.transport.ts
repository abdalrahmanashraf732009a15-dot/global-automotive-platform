import { Injectable } from '@nestjs/common';
import * as webPush from 'web-push';
import type { VapidConfig } from '../config/env';

/**
 * The one thing that actually talks to a push service (WP28).
 *
 * It is an interface with a token rather than a direct call to web-push so the
 * send path can be tested without a network and without a real subscription. The
 * tests inject a fake; nothing in this repository ever sends a real push to a
 * real endpoint, in a test or in CI.
 */
export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushSendOutcome {
  ok: boolean;
  /**
   * The push service's HTTP status, or null when the request never got an answer
   * (DNS, TLS, timeout). The send path treats 404/410 as "the browser is gone" and
   * everything else as a failure worth counting.
   */
  statusCode: number | null;
}

export interface PushTransport {
  send(target: PushTarget, payload: string): Promise<PushSendOutcome>;
}

export const PUSH_TRANSPORT = Symbol('PUSH_TRANSPORT');

/**
 * How long a push service keeps a message for a device that is offline.
 *
 * A day: a build that finished, or a comment that arrived, is worth reading
 * tomorrow and not worth replaying a week later next to newer ones.
 */
export const PUSH_TTL_SECONDS = 60 * 60 * 24;

/**
 * The payload budget, in bytes, before encryption.
 *
 * The push protocol allows 4096 bytes of body, and encryption adds a header,
 * a 16-byte tag and the padding delimiter. 3072 leaves room for all of that and
 * keeps a notification a notification rather than a document.
 */
export const PUSH_MAX_PAYLOAD_BYTES = 3072;

/** Ten seconds: a push service that has not answered by then is not going to be
 *  useful this run, and a request queue must not wait on it. */
const PUSH_REQUEST_TIMEOUT_MS = 10_000;

/**
 * Sends through web-push (RFC 8291 aes128gcm payloads, RFC 8292 VAPID).
 *
 * web-push rejects with a WebPushError carrying the status when the push service
 * answers with anything but 2xx, and with a plain error when the request itself
 * fails. Both are mapped to an outcome instead of thrown, because one dead
 * subscription must not stop the other devices of the same user from being sent to.
 */
@Injectable()
export class WebPushTransport implements PushTransport {
  constructor(private readonly vapid: VapidConfig) {}

  async send(target: PushTarget, payload: string): Promise<PushSendOutcome> {
    try {
      const result = await webPush.sendNotification(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
        payload,
        {
          vapidDetails: {
            subject: this.vapid.subject,
            publicKey: this.vapid.publicKey,
            privateKey: this.vapid.privateKey,
          },
          contentEncoding: 'aes128gcm',
          TTL: PUSH_TTL_SECONDS,
          timeout: PUSH_REQUEST_TIMEOUT_MS,
          urgency: 'normal',
        },
      );
      return { ok: true, statusCode: result.statusCode };
    } catch (err) {
      const status = err instanceof webPush.WebPushError ? err.statusCode : null;
      return { ok: false, statusCode: status };
    }
  }
}
