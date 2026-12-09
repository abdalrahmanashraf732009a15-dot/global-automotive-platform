import { Injectable, Logger } from '@nestjs/common';
import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { EmailTransport, OutgoingEmail } from './email.types';

/**
 * Development and test transport: appends each message as one JSON line to
 * <dir>/outbox.jsonl and logs the recipient and subject. It opens no socket, so the tests
 * and a laptop with no mail provider both work, and the reset link is readable in the file.
 *
 * The log line carries no body and no token: a link in a log is a leaked link. It is the
 * file that holds the message, and the file stays on the machine that wrote it.
 */
@Injectable()
export class OutboxEmailTransport implements EmailTransport {
  readonly kind = 'outbox' as const;
  private readonly log = new Logger('EmailOutbox');

  constructor(private readonly dir: string) {}

  async send(email: OutgoingEmail): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const line = JSON.stringify({ sentAt: new Date().toISOString(), ...email });
    await appendFile(join(this.dir, 'outbox.jsonl'), `${line}\n`, 'utf8');
    this.log.log(`outbox: "${email.subject}" -> ${email.to}`);
  }
}
